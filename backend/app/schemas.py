from typing import Optional
from pydantic import BaseModel, Field


class RagPriceRequest(BaseModel):
    product_name: str = Field(min_length=1, max_length=120)
    category: str = Field(default="", max_length=120)
    origin: str = Field(default="", max_length=120)
    spec: str = Field(default="", max_length=120)
    unit_cost: float = Field(gt=0, le=50000)
    shipping_cost: float = Field(ge=0, le=10000)
    selling_points: str = Field(default="", max_length=2000)
    spoilage_rate: float = Field(default=0.03, ge=0.0, le=0.5)
    platform_fee_rate: float = Field(default=0.08, ge=0.0, le=0.3)
    gift_box_extra_cost: float = Field(default=4.5, ge=0.0, le=500.0)


class SandboxRequest(BaseModel):
    product_name: str = Field(min_length=1, max_length=120)
    category: str = Field(default="", max_length=120)
    origin: str = Field(default="", max_length=120)
    spec: str = Field(default="", max_length=120)
    title: str = Field(min_length=1, max_length=200)
    retail_price: float = Field(gt=0, le=100000)
    unit_cost: float = Field(default=15.0, ge=0, le=50000)
    shipping_cost: float = Field(default=5.0, ge=0, le=10000)
    selling_points: str = Field(default="", max_length=2000)


class GeoRequest(BaseModel):
    product_name: str = Field(min_length=1, max_length=120)
    origin: str = Field(default="", max_length=120)
    spec: str = Field(default="", max_length=120)
    retail_price: float = Field(gt=0, le=100000)
    selling_points: str = Field(default="", max_length=2000)
    after_sales_policy: str = Field(default="签收24小时破损拍照即赔", max_length=300)


class ReviewAnalyzeRequest(BaseModel):
    product_name: str = Field(default="重庆农特产", min_length=1, max_length=120)
    reviews_text: str = Field(min_length=1, max_length=15000)


class RuntimeLlmUpdateRequest(BaseModel):
    mode: str = Field(default="auto", pattern="^(auto|demo|live)$")
    base_url: str = Field(default="https://api.deepseek.com/v1", max_length=300)
    api_key: str = Field(default="", max_length=300)
    model: str = Field(default="deepseek-chat", max_length=100)
    clear_key: Optional[bool] = False


class LlmTestRequest(BaseModel):
    base_url: str = Field(default="", max_length=300)
    api_key: str = Field(default="", max_length=300)
    model: str = Field(default="deepseek-chat", max_length=100)


class LlmCompleteRequest(BaseModel):
    system_prompt: str = Field(min_length=1, max_length=2000)
    user_prompt: str = Field(min_length=1, max_length=8000)
    temperature: float = Field(default=0.4, ge=0.0, le=1.5)
