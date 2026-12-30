import ipaddress
import os
import socket
from dataclasses import dataclass
from pathlib import Path
from typing import Tuple
from urllib.parse import urlparse
from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent
DATA_DIR = BASE_DIR / "data"
DB_PATH = DATA_DIR / "yupin.db"
SEED_CSV_PATH = DATA_DIR / "chongqing_skus_seed.csv"
EVAL_JSONL_PATH = DATA_DIR / "eval_reviews_seed.jsonl"
EVAL_EXTENDED_JSONL_PATH = DATA_DIR / "eval_reviews_extended.jsonl"
DEFAULT_LLM_BASE_URL = "https://api.deepseek.com/v1"

load_dotenv(BASE_DIR / ".env")


def _allow_local_llm_http() -> bool:
    return os.getenv("ALLOW_LOCAL_LLM_HTTP", "0").strip() == "1"


def _is_forbidden_ip(ip_obj: ipaddress.IPv4Address | ipaddress.IPv6Address, allow_loopback: bool) -> bool:
    # 始终拦截云元数据 / 链路本地 / 多播 / 保留 / 未指定地址
    if (
        ip_obj.is_link_local
        or ip_obj.is_multicast
        or ip_obj.is_reserved
        or ip_obj.is_unspecified
    ):
        return True
    if ip_obj.is_loopback:
        return not allow_loopback
    if ip_obj.is_private:
        return True
    return False


def validate_llm_base_url(raw_url: str) -> str:
    """校验 LLM Base URL，防止 SSRF 与云元数据探测。"""
    url = (raw_url or "").strip()
    if not url:
        raise ValueError("API Base URL 不能为空")

    parsed = urlparse(url)
    if parsed.scheme not in ("http", "https"):
        raise ValueError("API Base URL 仅支持 https:// 协议（本地调试需显式设置 ALLOW_LOCAL_LLM_HTTP=1）")
    if parsed.username or parsed.password:
        raise ValueError("API Base URL 不允许内嵌用户名或密码")

    hostname = (parsed.hostname or "").strip().lower()
    if not hostname:
        raise ValueError("API Base URL 缺少有效主机名")

    allow_local = _allow_local_llm_http()
    is_allowed_local_host = allow_local and hostname in ("localhost", "127.0.0.1")

    if parsed.scheme != "https" and not is_allowed_local_host:
        raise ValueError("出于安全考虑，API Base URL 必须使用 https:// 协议")

    if hostname == "0.0.0.0" or hostname == "metadata.google.internal":
        raise ValueError(f"禁止访问内部或元数据主机：{hostname}")
    if hostname.endswith(".local") or hostname.endswith(".internal"):
        raise ValueError(f"禁止访问局域网保留域名：{hostname}")
    if hostname == "localhost" and not is_allowed_local_host:
        raise ValueError("默认禁止访问 localhost，本地模型调试请设置 ALLOW_LOCAL_LLM_HTTP=1")

    # 检查字面量 IP
    literal_ip = None
    try:
        literal_ip = ipaddress.ip_address(hostname)
    except ValueError:
        literal_ip = None

    if literal_ip is not None:
        if _is_forbidden_ip(literal_ip, allow_loopback=is_allowed_local_host):
            raise ValueError(f"禁止访问私有、链路本地或保留 IP 地址：{hostname}")
    else:
        # 域名解析校验（离线环境忽略 gaierror，避免误伤合法公网域名）
        port = parsed.port or (443 if parsed.scheme == "https" else 80)
        try:
            infos = socket.getaddrinfo(hostname, port, type=socket.SOCK_STREAM)
            for info in infos:
                addr_str = info[4][0]
                try:
                    resolved_ip = ipaddress.ip_address(addr_str)
                except ValueError:
                    continue
                if _is_forbidden_ip(resolved_ip, allow_loopback=is_allowed_local_host):
                    raise ValueError(f"目标域名解析到了受限内网或元数据地址：{addr_str}")
        except socket.gaierror:
            pass

    return url.rstrip("/")


@dataclass
class LlmRuntimeConfig:
    env_base_url: str
    env_api_key: str
    env_model: str
    mode: str = "auto"  # "auto" | "demo" | "live"
    override_base_url: str = ""
    override_api_key: str = ""
    override_model: str = ""

    def get_active_credentials(self) -> Tuple[str, str, str]:
        """
        安全凭据解析规则（防止未授权改写 base_url 窃取服务端 env_api_key）：
        1. demo 模式：强制禁用真实 LLM，绝不清空 env_api_key；
        2. 会话 override_api_key 非空：使用 override_base_url（或 env_base_url）+ override_api_key；
        3. 仅 env_api_key 非空：强制绑定不可被 HTTP 修改的 env_base_url；
        4. 均为空：返回空凭据，由调用方走本地确定性引擎。
        """
        active_model = self.override_model.strip() or self.env_model or "deepseek-chat"
        if self.mode == "demo":
            return ("", "", active_model)
        if self.override_api_key.strip():
            target_base = self.override_base_url.strip() or self.env_base_url
            return (target_base, self.override_api_key.strip(), active_model)
        if self.env_api_key.strip():
            return (self.env_base_url, self.env_api_key.strip(), active_model)
        return ("", "", active_model)

    @property
    def is_live_enabled(self) -> bool:
        _, api_key, _ = self.get_active_credentials()
        return bool(api_key)

    @property
    def active_model(self) -> str:
        _, _, model = self.get_active_credentials()
        return model

    @property
    def model(self) -> str:
        return self.active_model


def _load_safe_env_base_url() -> str:
    raw = os.getenv("LLM_BASE_URL", DEFAULT_LLM_BASE_URL).strip() or DEFAULT_LLM_BASE_URL
    try:
        return validate_llm_base_url(raw)
    except ValueError:
        return DEFAULT_LLM_BASE_URL


runtime_llm_config = LlmRuntimeConfig(
    env_base_url=_load_safe_env_base_url(),
    env_api_key=os.getenv("LLM_API_KEY", "").strip(),
    env_model=os.getenv("LLM_MODEL", "deepseek-chat").strip() or "deepseek-chat",
)
