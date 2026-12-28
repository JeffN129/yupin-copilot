from typing import List, Optional
from pydantic import BaseModel, Field


class RagPriceRequest(BaseModel):
    product_name: str
    category: str = ""
    origin: str = ""
    spec: str = ""
    unit_cost: float = Field(gt=0)
    shipping_cost: float = Field(ge=0)
    selling_points: str = ""


class SandboxRequest(BaseModel):
    product_name: str
    category: str = ""
    origin: str = ""
    spec: str = ""
    title: str
    retail_price: float = Field(gt=0)
    unit_cost: float = Field(default=15.0, ge=0)
    shipping_cost: float = Field(default=5.0, ge=0)
    selling_points: str = ""


class GeoRequest(BaseModel):
    product_name: str
    origin: str
    spec: str
    retail_price: float = Field(gt=0)
    selling_points: str
    after_sales_policy: str = "签收24小时破损拍照即赔"


class RuntimeLlmUpdateRequest(BaseModel):
    base_url: str
    api_key: str = ""
    model: str = "deepseek-chat"
    clear_key: Optional[bool] = False
