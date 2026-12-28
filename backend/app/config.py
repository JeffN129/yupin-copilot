import os
from dataclasses import dataclass
from pathlib import Path
from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent
DATA_DIR = BASE_DIR / "data"
DB_PATH = DATA_DIR / "yupin.db"
SEED_CSV_PATH = DATA_DIR / "chongqing_skus_seed.csv"
EVAL_JSONL_PATH = DATA_DIR / "eval_reviews_seed.jsonl"

load_dotenv(BASE_DIR / ".env")


@dataclass
class LlmRuntimeConfig:
    base_url: str
    api_key: str
    model: str

    @property
    def is_live_enabled(self) -> bool:
        return bool(self.base_url.strip() and self.api_key.strip())


runtime_llm_config = LlmRuntimeConfig(
    base_url=os.getenv("LLM_BASE_URL", "https://api.deepseek.com/v1"),
    api_key=os.getenv("LLM_API_KEY", ""),
    model=os.getenv("LLM_MODEL", "deepseek-chat"),
)
