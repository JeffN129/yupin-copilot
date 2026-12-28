from contextlib import asynccontextmanager
from typing import Any, Dict
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .config import runtime_llm_config
from .database import get_db_stats, get_recent_sandbox_runs, init_db
from .geo_engine import analyze_geo_visibility
from .rag_engine import retrieve_comparable_skus
from .sandbox_engine import run_sandbox_evolution
from .schemas import (
    GeoRequest,
    RagPriceRequest,
    RuntimeLlmUpdateRequest,
    SandboxRequest,
)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    init_db()
    yield


app = FastAPI(
    title="渝品智卖 YuPin Copilot Backend API",
    version="2.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/api/health")
def health() -> Dict[str, Any]:
    stats = get_db_stats()
    return {
        "status": "ok",
        "sku_count": stats["sku_count"],
        "sandbox_run_count": stats["sandbox_run_count"],
        "llm_mode": "live_llm" if runtime_llm_config.is_live_enabled else "local_multi_agent",
        "llm_model": runtime_llm_config.model,
    }


@app.post("/api/config/llm")
def update_llm_config(req: RuntimeLlmUpdateRequest) -> Dict[str, Any]:
    runtime_llm_config.base_url = req.base_url.strip()
    runtime_llm_config.model = req.model.strip() or "deepseek-chat"
    if req.clear_key:
        runtime_llm_config.api_key = ""
    elif req.api_key.strip():
        runtime_llm_config.api_key = req.api_key.strip()

    return {
        "status": "updated",
        "llm_mode": "live_llm" if runtime_llm_config.is_live_enabled else "local_multi_agent",
        "llm_model": runtime_llm_config.model,
    }


@app.post("/api/rag/diagnose")
def rag_diagnose(req: RagPriceRequest) -> Dict[str, Any]:
    rag = retrieve_comparable_skus(
        req.product_name, req.category, req.origin, req.selling_points, top_k=5
    )
    total_hard_cost = max(1.0, req.unit_cost + req.shipping_cost)
    platform_fee = 0.08
    median_p = rag["price_band"]["median_price"] or round(total_hard_cost * 1.65, 1)

    entry_price = round(max(total_hard_cost * 1.28, min(median_p * 0.85, total_hard_cost / (1 - platform_fee - 0.14))), 1)
    core_price = round(max(total_hard_cost * 1.48, median_p), 1)
    gift_price = round(max(core_price + 12.0, rag["price_band"]["max_price"]), 1)

    def margin(price: float, extra_pkg: float = 0.0) -> float:
        net = price * (1 - platform_fee) - (total_hard_cost + extra_pkg)
        return round((net / max(1.0, price)) * 100, 1)

    return {
        "comparable_skus": rag["comparable_skus"],
        "price_band": rag["price_band"],
        "common_negative_warnings": rag["common_negative_warnings"],
        "rag_pricing_tiers": [
            {
                "tierName": "引流尝鲜装（对标价格带下沿）",
                "price": entry_price,
                "estimatedMarginPct": margin(entry_price),
                "positioning": f"锚定可比竞品最低价 ¥{rag['price_band']['min_price']}，用于春晓计划冷启动冲量",
                "conversionTip": "主图突出“产地直发尝鲜价”，配合新客关注立减 3 元破零。",
            },
            {
                "tierName": "主力利润装（对标可比品中位价）",
                "price": core_price,
                "estimatedMarginPct": margin(core_price),
                "positioning": f"对齐相似重庆地标中位价 ¥{median_p}，兼顾搜索点击率与推广利润垫",
                "conversionTip": "捆绑“买 2 件减 5 元”拉高客单价并摊薄单件出川快递费。",
            },
            {
                "tierName": "山城礼盒尊享装（对标价格带上沿）",
                "price": gift_price,
                "estimatedMarginPct": margin(gift_price, 4.5),
                "positioning": f"参考同品类高溢价带 ¥{rag['price_band']['max_price']}，增加手绘礼盒+食用卡（+¥4.5成本）",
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
