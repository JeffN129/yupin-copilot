import asyncio
import json
import re
import time
from typing import Any, Dict, List, Optional
import httpx

from .config import runtime_llm_config, validate_llm_base_url
from .database import save_sandbox_run
from .rag_engine import retrieve_comparable_skus
from .schemas import SandboxRequest

BUYER_PERSONAS = [
    {
        "id": "homemaker",
        "name": "精打细算家庭主妇",
        "tag": "价格/克重敏感",
        "budget_factor": 1.05,
        "key_concerns": ["克重", "斤", "g", "实惠", "家庭", "直发", "不打蜡"],
        "trust_triggers": ["足斤", "包赔", "净重", "现摘"],
    },
    {
        "id": "foodie",
        "name": "挑剔川渝老饕",
        "tag": "正宗产区/配料控",
        "budget_factor": 1.25,
        "key_concerns": ["奉节", "城口", "南岸", "非遗", "古法", "纯牛油", "0添加", "地理标志"],
        "trust_triggers": ["地理标志", "非遗", "老匠人", "核心产区", "青冈木"],
    },
    {
        "id": "gifter",
        "name": "异地送礼白领",
        "tag": "礼盒体面/物流破损敏感",
        "budget_factor": 1.45,
        "key_concerns": ["礼盒", "伴手礼", "手提", "破损包赔", "顺丰", "防震", "体面"],
        "trust_triggers": ["礼盒", "包赔", "加厚", "顺丰", "24小时"],
    },
    {
        "id": "student",
        "name": "怕踩坑外地大学生",
        "tag": "便捷吃法/怕太辣踩雷",
        "budget_factor": 0.95,
        "key_concerns": ["指南", "说明", "微辣", "易撕", "5分钟", "教程", "试吃", "包邮"],
        "trust_triggers": ["食用指南", "新手", "易撕", "退换", "配料卡"],
    },
    {
        "id": "b2b_buyer",
        "name": "企业福利采购员",
        "tag": "品控稳定/开票团购",
        "budget_factor": 1.35,
        "key_concerns": ["发票", "企业", "团购", "溯源", "质检", "分装", "礼盒"],
        "trust_triggers": ["发票", "溯源", "质检", "直供", "企业采购"],
    },
]


def _build_chat_endpoint(base_url: str) -> str:
    safe_base = validate_llm_base_url(base_url)
    return (
        safe_base
        if safe_base.endswith("/chat/completions")
        else f"{safe_base}/chat/completions"
    )


async def _call_persona_llm(
    client: httpx.AsyncClient,
    endpoint: str,
    api_key: str,
    model: str,
    persona: Dict[str, Any],
    title: str,
    retail_price: float,
    selling_points: str,
    median_price: float,
) -> Optional[Dict[str, Any]]:
    prompt = (
        f"请扮演电商消费者角色：{persona['name']}（偏好：{persona['tag']}）。\n"
        f"当前看到一个京东重庆农特产商品：\n"
        f"- 标题：{title}\n"
        f"- 售价：{retail_price} 元（同品类检索参考中位价 {median_price} 元）\n"
        f"- 卖点与保障：{selling_points}\n"
        "请只输出一个JSON对象，字段：will_click(bool), will_buy(bool), "
        "willingness_to_pay(float), score(0-100 int), objection(string<=28字), quote(string<=40字)。"
    )
    try:
        resp = await client.post(
            endpoint,
            headers={
                "Content-Type": "application/json",
                "Authorization": f"Bearer {api_key}",
            },
            json={
                "model": model,
                "temperature": 0.35,
                "messages": [
                    {
                        "role": "system",
                        "content": "你是电商沙盒仿真消费者Agent，只输出合法JSON，不要Markdown标记。",
                    },
                    {"role": "user", "content": prompt},
                ],
            },
        )
        resp.raise_for_status()
        content = resp.json()["choices"][0]["message"]["content"]
        m = re.search(r"\{[\s\S]*\}", content)
        if not m:
            return None
        parsed = json.loads(m.group(0))
        return {
            "persona_id": persona["id"],
            "persona_name": persona["name"],
            "persona_tag": persona["tag"],
            "will_click": bool(parsed.get("will_click", False)),
            "will_buy": bool(parsed.get("will_buy", False)),
            "willingness_to_pay": round(float(parsed.get("willingness_to_pay", retail_price)), 1),
            "score": int(max(10, min(98, int(parsed.get("score", 65))))),
            "objection": str(parsed.get("objection", "信息透明度待提升"))[:40],
            "quote": str(parsed.get("quote", ""))[:80],
        }
    except Exception:
        return None


def _evaluate_persona_deterministic(
    persona: Dict[str, Any],
    title: str,
    retail_price: float,
    selling_points: str,
    median_price: float,
    round_num: int,
) -> Dict[str, Any]:
    corpus = f"{title} {selling_points}"
    concern_hits = sum(1 for kw in persona["key_concerns"] if kw in corpus)
    trust_hits = sum(1 for kw in persona["trust_triggers"] if kw in corpus)

    ref_price = median_price if median_price > 0 else retail_price
    price_ratio = retail_price / max(1.0, ref_price * persona["budget_factor"])

    base_score = 48 + concern_hits * 9 + trust_hits * 8
    if price_ratio <= 0.92:
        base_score += 12
    elif price_ratio <= 1.08:
        base_score += 5
    elif price_ratio > 1.28:
        base_score -= 14

    if round_num == 2 and ("包赔" in corpus or "指南" in corpus or "净重" in corpus):
        base_score += 6

    score = max(28, min(96, int(base_score)))
    will_click = score >= 60 or len(title) >= 18
    will_buy = score >= 74 and price_ratio <= 1.22
    wtp = round(max(12.0, ref_price * persona["budget_factor"] * (0.88 + score / 450.0)), 1)

    if persona["id"] == "homemaker":
        objection = (
            "缺少明确净重兜底与性价比对比" if "净重" not in corpus and "足斤" not in corpus else "价格与克重匹配度较好"
        )
        quote = (
            f"标价¥{retail_price:.1f}能接受，但要是没写清净重和坏损包赔，怕收到货缩水。"
            if not will_buy
            else "写明了规格和坏损兜底，折算单斤比超市划算，愿意试一单！"
        )
    elif persona["id"] == "foodie":
        objection = (
            "未突出核心产区地理标志与原料工艺" if concern_hits < 2 else "正宗产地背书较充分"
        )
        quote = (
            "网上挂重庆名头的贴牌货太多，标题里没看到具体产区和工艺标准不敢买。"
            if not will_buy
            else "看到了具体产区和传统工艺描述，像地道山城货，准备下单尝鲜。"
        )
    elif persona["id"] == "gifter":
        objection = (
            "无礼盒选项且缺乏长途破损赔付承诺" if "礼盒" not in corpus or "包赔" not in corpus else "礼赠与售后保障到位"
        )
        quote = (
            "买来送外地朋友最怕盒子压瘪或坏果丢面子，当前包装与售后承诺不够明显。"
            if not will_buy
            else "有山城礼盒装+24小时破损包赔，送人体面又省心，直接下单。"
        )
    elif persona["id"] == "student":
        objection = (
            "担心太辣或不会处理/缺食用指南" if "指南" not in corpus and "说明" not in corpus else "新手引导友好"
        )
        quote = (
            "怕买回去不会做、太辣吃不了浪费钱，希望能给个傻瓜版食用说明书。"
            if not will_buy
            else "附带吃法指南卡且支持破损售后，宿舍党踩雷成本低，冲了！"
        )
    else:
        objection = (
            "缺乏企业开票/溯源质检标准信息" if "发票" not in corpus and "溯源" not in corpus else "具备B端采购信任基础"
        )
        quote = (
            "公司采购必须看质检溯源和能否开票，当前文案偏零售口吻。"
            if not will_buy
            else "产区溯源清晰、支持企业团购开票与分装，适合纳入员工福利备选。"
        )

    return {
        "persona_id": persona["id"],
        "persona_name": persona["name"],
        "persona_tag": persona["tag"],
        "will_click": will_click,
        "will_buy": will_buy,
        "willingness_to_pay": wtp,
        "score": score,
        "objection": objection,
        "quote": quote,
    }


async def _evaluate_all_personas(
    title: str,
    retail_price: float,
    selling_points: str,
    median_price: float,
    round_num: int,
) -> tuple[List[Dict[str, Any]], str]:
    base_url, api_key, model = runtime_llm_config.get_active_credentials()
    if api_key and base_url:
        try:
            endpoint = _build_chat_endpoint(base_url)
            async with httpx.AsyncClient(timeout=22.0, follow_redirects=False) as client:
                tasks = [
                    _call_persona_llm(
                        client,
                        endpoint,
                        api_key,
                        model,
                        p,
                        title,
                        retail_price,
                        selling_points,
                        median_price,
                    )
                    for p in BUYER_PERSONAS
                ]
                llm_results = await asyncio.gather(*tasks)

            merged: List[Dict[str, Any]] = []
            live_hits = 0
            for persona, llm_res in zip(BUYER_PERSONAS, llm_results):
                if llm_res is not None:
                    merged.append(llm_res)
                    live_hits += 1
                else:
                    merged.append(
                        _evaluate_persona_deterministic(
                            persona, title, retail_price, selling_points, median_price, round_num
                        )
                    )

            if live_hits == len(BUYER_PERSONAS):
                return merged, "live_llm"
            if live_hits > 0:
                return merged, "hybrid_llm"
            return merged, "local_multi_agent"
        except Exception:
            pass

    await asyncio.sleep(0.05)
    fallback_results = [
        _evaluate_persona_deterministic(
            p, title, retail_price, selling_points, median_price, round_num
        )
        for p in BUYER_PERSONAS
    ]
    return fallback_results, "local_multi_agent"


def _summarize_round(evaluations: List[Dict[str, Any]]) -> Dict[str, Any]:
    total = max(1, len(evaluations))
    click_rate = round(sum(1 for e in evaluations if e["will_click"]) / total * 100, 1)
    conv_rate = round(sum(1 for e in evaluations if e["will_buy"]) / total * 100, 1)
    avg_score = round(sum(e["score"] for e in evaluations) / total, 1)
    avg_wtp = round(sum(e["willingness_to_pay"] for e in evaluations) / total, 1)
    top_objections = [
        f"{e['persona_name']}：{e['objection']}"
        for e in sorted(evaluations, key=lambda x: x["score"])[:3]
        if not e["will_buy"]
    ]
    return {
        "click_rate_pct": click_rate,
        "conversion_rate_pct": conv_rate,
        "avg_score": avg_score,
        "avg_wtp": avg_wtp,
        "top_objections": top_objections,
        "evaluations": evaluations,
    }


async def _optimize_listing(
    req: SandboxRequest,
    round1_summary: Dict[str, Any],
    rag_context: Dict[str, Any],
) -> Dict[str, Any]:
    origin_short = req.origin.split("·")[0] or "重庆"
    clean_name = req.product_name.split("（")[0].strip()
    spec_text = req.spec or "精品装"

    base_url, api_key, model = runtime_llm_config.get_active_credentials()
    if api_key and base_url:
        try:
            endpoint = _build_chat_endpoint(base_url)
            prompt = (
                f"原商品标题：{req.title}\n原卖点：{req.selling_points}\n售价：{req.retail_price}元\n"
                f"可比竞品中位价：{rag_context['price_band']['median_price']}元\n"
                f"Round 1 虚拟买家TOP3弃单原因：{'; '.join(round1_summary['top_objections'])}\n"
                "请作为电商优化Agent改写，只输出JSON：optimized_title(<=45字), "
                "optimized_selling_points(顿号分隔，补足净重/产区/吃法指南/礼盒/破损包赔/开票等缺失信任要素), "
                "mutation_notes(字符串数组3条，说明改了什么)。"
            )
            async with httpx.AsyncClient(timeout=22.0, follow_redirects=False) as client:
                resp = await client.post(
                    endpoint,
                    headers={
                        "Content-Type": "application/json",
                        "Authorization": f"Bearer {api_key}",
                    },
                    json={
                        "model": model,
                        "temperature": 0.3,
                        "messages": [
                            {"role": "system", "content": "只输出合法JSON。"},
                            {"role": "user", "content": prompt},
                        ],
                    },
                )
                resp.raise_for_status()
                content = resp.json()["choices"][0]["message"]["content"]
                m = re.search(r"\{[\s\S]*\}", content)
                if m:
                    parsed = json.loads(m.group(0))
                    if parsed.get("optimized_title") and parsed.get("optimized_selling_points"):
                        return parsed
        except Exception:
            pass

    existing_corpus = f"{req.title} {req.selling_points}"
    spec_short = (spec_text.split("（")[0] or spec_text).strip()

    # 避免对已优化标题二次压测时重复拼接，并防止在 48 字边界处截断承诺词
    if req.title.startswith("【") and ("包赔" in req.title or "赔" in req.title) and "礼盒" in req.title:
        optimized_title = req.title[:48]
    else:
        optimized_title = (
            f"【{origin_short}地标直发】正宗{clean_name} {spec_short} "
            f"足斤净重 礼盒可选 24h坏损包赔"
        )
        if len(optimized_title) > 48:
            optimized_title = (
                f"【{origin_short}直发】{clean_name} {spec_short[:10]} "
                f"净重 礼盒 坏损包赔"
            )[:48]

    candidate_patches = [
        ("地理标志溯源", f"{origin_short}核心产区地理标志溯源"),
        ("净重", "出库足斤净重实测+5%冗余防损耗"),
        ("拍照即赔", "加厚防震防漏包装·签收24小时破损拍照即赔"),
        ("食用指南", "随箱附赠新手大字版3步食用指南卡"),
        ("开票", "可选山城手绘礼盒装·支持企业团购开票"),
    ]
    new_clauses = [
        clause
        for key_token, clause in candidate_patches
        if key_token not in existing_corpus
    ]

    if new_clauses:
        base_points = req.selling_points.strip().rstrip("、，,")
        optimized_selling_points = f"{base_points}、{'、'.join(new_clauses)}" if base_points else "、".join(new_clauses)
        mutation_notes = [
            "标题前置产区地理标志与净重规格，命中价格敏感型与老饕型消费者核心词根。",
            f"按缺口去重补入 {len(new_clauses)} 项信任要素：{'；'.join(new_clauses[:3])}。",
            "同时覆盖异地送礼破损顾虑、外地新手食用指南及 B 端团购开票场景。",
        ]
    else:
        optimized_selling_points = req.selling_points.strip()
        mutation_notes = [
            "当前标题与卖点已完整覆盖产区溯源、净重、坏损包赔、新手食用指南与企业开票五大核心信任要素，未重复拼接补丁。",
        ]

    return {
        "optimized_title": optimized_title,
        "optimized_selling_points": optimized_selling_points,
        "mutation_notes": mutation_notes,
    }


async def run_sandbox_evolution(req: SandboxRequest) -> Dict[str, Any]:
    start_all = time.perf_counter()
    traces: List[Dict[str, Any]] = []

    # Step 1: RAG Retrieve
    t0 = time.perf_counter()
    rag_ctx = retrieve_comparable_skus(
        req.product_name, req.category, req.origin, req.selling_points, top_k=5
    )
    median_price = rag_ctx["price_band"]["median_price"] or req.retail_price
    traces.append(
        {
            "step": "1. RAG 检索重庆可比品价格带",
            "duration_ms": int((time.perf_counter() - t0) * 1000),
            "detail": f"召回 {len(rag_ctx['comparable_skus'])} 个对标 SKU，参考中位价 ¥{median_price}",
        }
    )

    # Step 2: Round 1 Concurrent Simulation
    t1 = time.perf_counter()
    r1_evals, r1_mode = await _evaluate_all_personas(
        req.title, req.retail_price, req.selling_points, median_price, round_num=1
    )
    r1_summary = _summarize_round(r1_evals)
    traces.append(
        {
            "step": "2. Round 1 五角色并发买家压测",
            "duration_ms": int((time.perf_counter() - t1) * 1000),
            "detail": f"执行模式={r1_mode}，模拟意愿转化 {r1_summary['conversion_rate_pct']}%，均分 {r1_summary['avg_score']}",
        }
    )

    # Step 3: Optimizer Mutation
    t2 = time.perf_counter()
    opt = await _optimize_listing(req, r1_summary, rag_ctx)
    traces.append(
        {
            "step": "3. Optimizer Agent 进化改写",
            "duration_ms": int((time.perf_counter() - t2) * 1000),
            "detail": f"针对 {len(r1_summary['top_objections'])} 项主要弃单顾虑完成标题与信任背书重构",
        }
    )

    # Step 4: Round 2 Re-evaluation
    t3 = time.perf_counter()
    r2_evals, r2_mode = await _evaluate_all_personas(
        opt["optimized_title"],
        req.retail_price,
        opt["optimized_selling_points"],
        median_price,
        round_num=2,
    )
    r2_summary = _summarize_round(r2_evals)
    traces.append(
        {
            "step": "4. Round 2 复测验证进化增益",
            "duration_ms": int((time.perf_counter() - t3) * 1000),
            "detail": f"执行模式={r2_mode}，模拟意愿转化 {r1_summary['conversion_rate_pct']}% → {r2_summary['conversion_rate_pct']}%",
        }
    )

    total_ms = int((time.perf_counter() - start_all) * 1000)
    if r1_mode == "live_llm" and r2_mode == "live_llm":
        final_mode = "live_llm"
    elif r1_mode != "local_multi_agent" or r2_mode != "local_multi_agent":
        final_mode = "hybrid_llm"
    else:
        final_mode = "local_multi_agent"

    payload = {
        "execution_mode": final_mode,
        "total_latency_ms": total_ms,
        "rag_price_band": rag_ctx["price_band"],
        "initial_title": req.title,
        "optimized_title": opt["optimized_title"],
        "optimized_selling_points": opt["optimized_selling_points"],
        "mutation_notes": opt.get("mutation_notes", []),
        "round1": r1_summary,
        "round2": r2_summary,
        "deltas": {
            "click_rate_delta": round(r2_summary["click_rate_pct"] - r1_summary["click_rate_pct"], 1),
            "conversion_rate_delta": round(
                r2_summary["conversion_rate_pct"] - r1_summary["conversion_rate_pct"], 1
            ),
            "avg_score_delta": round(r2_summary["avg_score"] - r1_summary["avg_score"], 1),
        },
        "traces": traces,
    }

    run_id = save_sandbox_run(
        {
            "product_name": req.product_name,
            "initial_title": req.title,
            "optimized_title": opt["optimized_title"],
            "retail_price": req.retail_price,
            "execution_mode": final_mode,
            "r1_click_rate": r1_summary["click_rate_pct"],
            "r2_click_rate": r2_summary["click_rate_pct"],
            "r1_conv_rate": r1_summary["conversion_rate_pct"],
            "r2_conv_rate": r2_summary["conversion_rate_pct"],
            "r1_avg_score": r1_summary["avg_score"],
            "r2_avg_score": r2_summary["avg_score"],
            "total_latency_ms": total_ms,
            "payload": payload,
        }
    )
    payload["run_id"] = run_id
    return payload
