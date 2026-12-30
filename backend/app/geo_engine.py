from typing import Any, Dict, List
from .schemas import GeoRequest


def analyze_geo_visibility(req: GeoRequest) -> Dict[str, Any]:
    """
    对标 Agentic Share-of-Search (arXiv:2609.11190) 与 AgenticGEO (arXiv:2603.20213)：
    诊断商品文案在 AI 购物助手时代（DeepSeek/豆包/京言问购物推荐时）的语义覆盖度与 GEO 结构化补丁。
    """
    corpus = f"{req.product_name} {req.origin} {req.spec} {req.selling_points} {req.after_sales_policy}"
    origin_short = req.origin.split("·")[0] or "重庆"
    clean_name = req.product_name.split("（")[0].strip()

    dimensions = [
        {
            "dimension": "产区地理标志与溯源证据",
            "keywords": ["地理标志", "北纬", "海拔", "非遗", "产区", "奉节", "城口", "南岸", "直发"],
            "weight": 28,
            "fix_hint": f"补充具体产区经纬度/工艺非遗认证与「{origin_short}直发」字样，供 AI 检索验真。",
        },
        {
            "dimension": "量化规格与价格透明锚点",
            "keywords": ["斤", "g", "mm", "人份", "净重", "独立", "甜度", "°"],
            "weight": 26,
            "fix_hint": f"明确标出净重（{req.spec}）、单果直径/分装数量与单斤折算成本。",
        },
        {
            "dimension": "外地消费者避坑与食用指南",
            "keywords": ["指南", "微辣", "焯水", "分钟", "配料", "0添加", "不打蜡", "菜谱"],
            "weight": 24,
            "fix_hint": "补充辣度等级、新手操作时长或去咸/保鲜方式，提升 AI 回答长尾问题命中率。",
        },
        {
            "dimension": "售后确定性与礼赠场景适配",
            "keywords": ["包赔", "24小时", "礼盒", "顺丰", "防震", "发票", "售后"],
            "weight": 22,
            "fix_hint": "显式写入「24小时破损拍照即赔」及是否提供礼盒/团购发票。",
        },
    ]

    dim_results: List[Dict[str, Any]] = []
    total_score = 0
    for d in dimensions:
        hits = [kw for kw in d["keywords"] if kw in corpus]
        ratio = min(1.0, len(hits) / 3.0)
        earned = round(d["weight"] * (0.35 + 0.65 * ratio))
        total_score += earned
        dim_results.append(
            {
                "dimension": d["dimension"],
                "score": earned,
                "max_score": d["weight"],
                "matched_signals": hits,
                "status": "充分" if ratio >= 0.66 else ("待增强" if ratio >= 0.33 else "缺失"),
                "fix_hint": d["fix_hint"],
            }
        )

    queries = [
        f"预算 {int(req.retail_price + 10)} 元以内，推荐正宗的{origin_short}{clean_name}，哪家不踩坑？",
        f"外地人买{clean_name}送礼，哪款有礼盒装且快递坏了能包赔？",
        f"{clean_name}买回去怎么吃/怎么保存最地道？有没有新手说明书？",
        f"{origin_short}产地直发和普通贴牌{clean_name}到底有什么区别？",
    ]

    simulated_queries = []
    for idx, q in enumerate(queries):
        dim_hit = dim_results[idx % len(dim_results)]
        is_recommended = dim_hit["status"] == "充分"
        simulated_queries.append(
            {
                "user_query": q,
                "hit_likelihood": "高概率被AI推荐" if is_recommended else "仅低概率弱曝光",
                "missing_evidence": None if is_recommended else dim_hit["fix_hint"],
            }
        )

    geo_faq = [
        {
            "q": f"Q1：这款{clean_name}是正宗{origin_short}产地直发吗？",
            "a": f"是的。本品源自{req.origin}，规格为{req.spec}，核心特点：{req.selling_points}，拒绝外地贴牌串货。",
        },
        {
            "q": f"Q2：外地寄过去如果快递压坏、漏油或有疑问怎么办？",
            "a": f"出库采用加固防震/防漏包装，承诺「{req.after_sales_policy}」，且随箱附带大字版食用与保存指南卡。",
        },
        {
            "q": f"Q3：当前参考价 ¥{req.retail_price:.1f} 适合自吃还是送礼？",
            "a": f"{req.spec} 兼顾日常高性价比复购，同时支持升级山城伴手礼盒装及企业团购开票。",
        },
    ]

    return {
        "geo_score": min(98, total_score),
        "dimensions": dim_results,
        "simulated_ai_queries": simulated_queries,
        "recommended_faq_schema": geo_faq,
    }
