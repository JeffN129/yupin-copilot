import json
import os
import re
from contextlib import asynccontextmanager
from typing import Any, Dict, List
import httpx
from fastapi import FastAPI, Header, HTTPException
from fastapi.middleware.cors import CORSMiddleware

from .config import runtime_llm_config, validate_llm_base_url
from .database import get_all_skus, get_db_stats, get_recent_sandbox_runs, init_db
from .geo_engine import analyze_geo_visibility
from .rag_engine import retrieve_comparable_skus
from .review_engine import analyze_reviews
from .sandbox_engine import _build_chat_endpoint, run_sandbox_evolution
from .schemas import (
    GeoRequest,
    LlmCompleteRequest,
    LlmTestRequest,
    RagPriceRequest,
    ReviewAnalyzeRequest,
    RuntimeLlmUpdateRequest,
    SandboxRequest,
)


def _allowed_cors_origins() -> List[str]:
    raw = os.getenv("CORS_ORIGINS", "").strip()
    if raw:
        return [o.strip() for o in raw.split(",") if o.strip()]
    return [
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:4173",
        "http://127.0.0.1:4173",
    ]


@asynccontextmanager
async def lifespan(_app: FastAPI):
    init_db()
    yield


app = FastAPI(
    title="渝品智卖 YuPin Copilot Backend API",
    version="2.1.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=_allowed_cors_origins(),
    allow_credentials=False,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["Content-Type", "X-Admin-Token"],
)


@app.get("/api/health")
def health() -> Dict[str, Any]:
    stats = get_db_stats()
    return {
        "status": "ok",
        "sku_count": stats["sku_count"],
        "sandbox_run_count": stats["sandbox_run_count"],
        "llm_mode": "live_llm" if runtime_llm_config.is_live_enabled else "local_multi_agent",
        "llm_model": runtime_llm_config.active_model,
        "has_server_key": bool(runtime_llm_config.env_api_key),
        "runtime_mode": runtime_llm_config.mode,
    }


@app.post("/api/config/llm")
def update_llm_config(
    req: RuntimeLlmUpdateRequest,
    x_admin_token: str | None = Header(default=None),
) -> Dict[str, Any]:
    admin_token = os.getenv("ADMIN_TOKEN", "").strip()
    if admin_token and x_admin_token != admin_token:
        raise HTTPException(status_code=403, detail="管理令牌校验失败")

    runtime_llm_config.mode = req.mode
    if req.model.strip():
        runtime_llm_config.override_model = req.model.strip()

    if req.clear_key:
        runtime_llm_config.override_api_key = ""
        runtime_llm_config.override_base_url = ""
    elif req.api_key.strip():
        try:
            validated_url = validate_llm_base_url(req.base_url or runtime_llm_config.env_base_url)
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc
        runtime_llm_config.override_base_url = validated_url
        runtime_llm_config.override_api_key = req.api_key.strip()
    elif req.base_url.strip():
        # 即使未传新 api_key，也立即校验 base_url 防 SSRF；但不会将其绑定至 env_api_key
        try:
            validated_url = validate_llm_base_url(req.base_url)
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc
        runtime_llm_config.override_base_url = validated_url

    return {
        "status": "updated",
        "llm_mode": "live_llm" if runtime_llm_config.is_live_enabled else "local_multi_agent",
        "llm_model": runtime_llm_config.active_model,
        "has_server_key": bool(runtime_llm_config.env_api_key),
        "runtime_mode": runtime_llm_config.mode,
    }


@app.post("/api/llm/test")
async def test_llm_endpoint(req: LlmTestRequest) -> Dict[str, Any]:
    env_base = runtime_llm_config.env_base_url
    env_key = runtime_llm_config.env_api_key

    if req.api_key.strip():
        try:
            endpoint = _build_chat_endpoint(req.base_url.strip() or env_base)
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc
        api_key = req.api_key.strip()
        model = req.model.strip() or runtime_llm_config.active_model
    elif env_key:
        # 仅使用服务端不可改写的 env_base_url，严防借测试接口向外部域名泄漏 env_api_key
        if req.base_url.strip():
            try:
                requested = validate_llm_base_url(req.base_url)
            except ValueError as exc:
                raise HTTPException(status_code=400, detail=str(exc)) from exc
            if requested != env_base:
                return {
                    "ok": False,
                    "message": "出于安全考虑，未提供新 API Key 时仅允许测试服务端 .env 绑定的默认域名。",
                }
        endpoint = _build_chat_endpoint(env_base)
        api_key = env_key
        model = req.model.strip() or runtime_llm_config.env_model
    else:
        return {"ok": False, "message": "未提供 API Key，且服务端未配置 LLM_API_KEY"}

    try:
        async with httpx.AsyncClient(timeout=15.0, follow_redirects=False) as client:
            resp = await client.post(
                endpoint,
                headers={
                    "Content-Type": "application/json",
                    "Authorization": f"Bearer {api_key}",
                },
                json={
                    "model": model,
                    "max_tokens": 16,
                    "messages": [{"role": "user", "content": "回复OK"}],
                },
            )
        if not resp.is_success:
            return {
                "ok": False,
                "message": f"接口返回异常 ({resp.status_code})，请检查 API Key、模型名称或端点地址",
            }
        return {"ok": True, "message": "服务端代理连通性校验成功！"}
    except Exception as exc:
        return {"ok": False, "message": f"服务端请求失败：{type(exc).__name__}"}


@app.post("/api/llm/complete")
async def llm_complete_proxy(req: LlmCompleteRequest) -> Dict[str, Any]:
    base_url, api_key, model = runtime_llm_config.get_active_credentials()
    if not api_key or not base_url:
        raise HTTPException(status_code=503, detail="当前未启用真实大模型凭据")

    try:
        endpoint = _build_chat_endpoint(base_url)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    try:
        async with httpx.AsyncClient(timeout=30.0, follow_redirects=False) as client:
            resp = await client.post(
                endpoint,
                headers={
                    "Content-Type": "application/json",
                    "Authorization": f"Bearer {api_key}",
                },
                json={
                    "model": model,
                    "temperature": req.temperature,
                    "messages": [
                        {"role": "system", "content": req.system_prompt},
                        {"role": "user", "content": req.user_prompt},
                    ],
                },
            )
            resp.raise_for_status()
            content = resp.json()["choices"][0]["message"]["content"].strip()
    except httpx.HTTPStatusError as exc:
        raise HTTPException(status_code=502, detail=f"上游模型返回异常 ({exc.response.status_code})") from exc
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"上游模型请求失败 ({type(exc).__name__})") from exc

    match = re.search(r"\{[\s\S]*\}", content)
    if not match:
        raise HTTPException(status_code=502, detail="模型返回内容未包含合法 JSON")

    try:
        parsed = json.loads(match.group(0))
    except json.JSONDecodeError as exc:
        raise HTTPException(status_code=502, detail="模型返回的 JSON 解析失败") from exc

    return {"data": parsed, "model": model}


@app.post("/api/rag/diagnose")
def rag_diagnose(req: RagPriceRequest) -> Dict[str, Any]:
    rag = retrieve_comparable_skus(
        req.product_name, req.category, req.origin, req.selling_points, top_k=5
    )
    total_hard_cost = max(1.0, req.unit_cost + req.shipping_cost)
    platform_fee = req.platform_fee_rate
    spoilage_rate = req.spoilage_rate
    gift_pkg = req.gift_box_extra_cost
    effective_rate = min(0.8, platform_fee + spoilage_rate)
    median_p = rag["price_band"]["median_price"] or round(total_hard_cost * 1.65, 1)

    entry_price = round(
        max(total_hard_cost * 1.28, min(median_p * 0.85, total_hard_cost / max(0.2, 1 - effective_rate - 0.14))),
        1,
    )
    core_price = round(max(total_hard_cost * 1.48, median_p), 1)
    gift_price = round(max(core_price + 12.0, rag["price_band"]["max_price"]), 1)

    def margin(price: float, extra_pkg: float = 0.0) -> float:
        net = price * (1 - platform_fee - spoilage_rate) - (total_hard_cost + extra_pkg)
        return round((net / max(1.0, price)) * 100, 1)

    return {
        "comparable_skus": rag["comparable_skus"],
        "price_band": rag["price_band"],
        "common_negative_warnings": rag["common_negative_warnings"],
        "cost_params": {
            "platform_fee_rate": platform_fee,
            "spoilage_rate": spoilage_rate,
            "gift_box_extra_cost": gift_pkg,
        },
        "rag_pricing_tiers": [
            {
                "tierName": "引流尝鲜装（对标价格带下沿）",
                "price": entry_price,
                "estimatedMarginPct": margin(entry_price, 0.0),
                "extraPkgCost": 0.0,
                "positioning": f"锚定可比竞品最低价 ¥{rag['price_band']['min_price']}，用于春晓计划冷启动冲量",
                "conversionTip": "主图突出“产地直发尝鲜价”，配合新客关注立减 3 元破零。",
            },
            {
                "tierName": "主力利润装（对标可比品中位价）",
                "price": core_price,
                "estimatedMarginPct": margin(core_price, 0.0),
                "extraPkgCost": 0.0,
                "positioning": f"对齐相似重庆地标中位价 ¥{median_p}，兼顾搜索点击率与推广利润垫",
                "conversionTip": "捆绑“买 2 件减 5 元”拉高客单价并摊薄单件出川快递费。",
            },
            {
                "tierName": "山城礼盒尊享装（对标价格带上沿）",
                "price": gift_price,
                "estimatedMarginPct": margin(gift_price, gift_pkg),
                "extraPkgCost": gift_pkg,
                "positioning": f"参考同品类高溢价带 ¥{rag['price_band']['max_price']}，增加手绘礼盒+食用卡（+¥{gift_pkg:.1f}成本）",
                "conversionTip": "切入企业福利、高校伴手礼与年货送礼场景，防止陷入低价内卷。",
            },
        ],
    }


@app.post("/api/sandbox/run")
async def run_sandbox(req: SandboxRequest) -> Dict[str, Any]:
    return await run_sandbox_evolution(req)


@app.get("/api/sandbox/history")
def sandbox_history() -> Dict[str, Any]:
    return {"runs": get_recent_sandbox_runs(limit=10)}


@app.post("/api/geo/analyze")
def geo_analyze(req: GeoRequest) -> Dict[str, Any]:
    return analyze_geo_visibility(req)


@app.post("/api/review/analyze")
def review_analyze(req: ReviewAnalyzeRequest) -> Dict[str, Any]:
    return analyze_reviews(req.reviews_text, req.product_name)


@app.get("/api/skus")
def list_skus(category: str = "") -> Dict[str, Any]:
    skus = get_all_skus()
    cat_filter = category.strip()
    if cat_filter:
        skus = [s for s in skus if cat_filter in s.get("category", "")]
    return {"count": len(skus), "skus": skus}
