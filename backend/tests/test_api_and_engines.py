import os
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

BACKEND_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(BACKEND_DIR))

from fastapi.testclient import TestClient  # noqa: E402

import app.config as cfg  # noqa: E402
from app.database import get_connection, load_csv_into_db  # noqa: E402
from app.main import app  # noqa: E402
from app.rag_engine import tokenize_zh  # noqa: E402
from app.review_engine import LABELS, analyze_reviews  # noqa: E402


class YuPinBackendTests(unittest.TestCase):
    def setUp(self) -> None:
        self._tmpdir = tempfile.TemporaryDirectory()
        self._orig_db_path = cfg.DB_PATH
        cfg.DB_PATH = Path(self._tmpdir.name) / "test_yupin.db"

        # 保存运行时 LLM 状态，防止测试相互污染
        self._orig_env_key = cfg.runtime_llm_config.env_api_key
        self._orig_env_base = cfg.runtime_llm_config.env_base_url
        self._orig_mode = cfg.runtime_llm_config.mode
        self._orig_override_key = cfg.runtime_llm_config.override_api_key
        self._orig_override_base = cfg.runtime_llm_config.override_base_url
        self._orig_override_model = cfg.runtime_llm_config.override_model

        cfg.runtime_llm_config.env_api_key = ""
        cfg.runtime_llm_config.env_base_url = cfg.DEFAULT_LLM_BASE_URL
        cfg.runtime_llm_config.mode = "auto"
        cfg.runtime_llm_config.override_api_key = ""
        cfg.runtime_llm_config.override_base_url = ""
        cfg.runtime_llm_config.override_model = ""

        self.client_ctx = TestClient(app)
        self.client = self.client_ctx.__enter__()

    def tearDown(self) -> None:
        self.client_ctx.__exit__(None, None, None)
        cfg.DB_PATH = self._orig_db_path
        cfg.runtime_llm_config.env_api_key = self._orig_env_key
        cfg.runtime_llm_config.env_base_url = self._orig_env_base
        cfg.runtime_llm_config.mode = self._orig_mode
        cfg.runtime_llm_config.override_api_key = self._orig_override_key
        cfg.runtime_llm_config.override_base_url = self._orig_override_base
        cfg.runtime_llm_config.override_model = self._orig_override_model
        self._tmpdir.cleanup()

    def test_01_health_and_seed_skus(self) -> None:
        resp = self.client.get("/api/health")
        self.assertEqual(resp.status_code, 200)
        data = resp.json()
        self.assertEqual(data["status"], "ok")
        self.assertEqual(data["sku_count"], 20)
        self.assertEqual(data["sandbox_run_count"], 0)
        self.assertFalse(data["has_server_key"])

    def test_02_rag_tokenize_pricing_and_zero_hit_fallback(self) -> None:
        tokens = tokenize_zh("500g独立装 80mm大果")
        self.assertIn("500g", tokens)
        self.assertIn("80mm", tokens)
        self.assertIn("独立", tokens)

        resp = self.client.post(
            "/api/rag/diagnose",
            json={
                "product_name": "奉节脐橙（三峡产地直发）",
                "category": "生鲜水果 / 地理标志农特产",
                "origin": "重庆奉节·北纬30°三峡河谷",
                "spec": "5斤装精品中大果（75-85mm）",
                "unit_cost": 16.5,
                "shipping_cost": 6.0,
                "selling_points": "国家地理标志保护产品、树上自然完熟不打蜡",
                "spoilage_rate": 0.03,
                "platform_fee_rate": 0.08,
                "gift_box_extra_cost": 4.5,
            },
        )
        self.assertEqual(resp.status_code, 200)
        body = resp.json()
        self.assertEqual(body["price_band"]["min_price"], 34.9)
        self.assertEqual(body["price_band"]["median_price"], 45.8)
        self.assertEqual(body["price_band"]["max_price"], 59.9)
        self.assertEqual(len(body["rag_pricing_tiers"]), 3)

        # 验证毛利公式严格包含 8% 扣点 + 3% 损耗 + 礼盒 ¥4.5 包材
        core_tier = body["rag_pricing_tiers"][1]
        gift_tier = body["rag_pricing_tiers"][2]
        expected_core_margin = round(((45.8 * (1 - 0.08 - 0.03) - 22.5) / 45.8) * 100, 1)
        expected_gift_margin = round(((59.9 * (1 - 0.08 - 0.03) - 27.0) / 59.9) * 100, 1)
        self.assertEqual(core_tier["estimatedMarginPct"], expected_core_margin)
        self.assertEqual(gift_tier["estimatedMarginPct"], expected_gift_margin)
        self.assertEqual(gift_tier["extraPkgCost"], 4.5)

        # 零命中兜底应返回低置信度 15.0 与警告说明
        zero_resp = self.client.post(
            "/api/rag/diagnose",
            json={
                "product_name": "XYZQQQ",
                "category": "未知类目",
                "origin": "ZZZ",
                "unit_cost": 10.0,
                "shipping_cost": 5.0,
            },
        )
        self.assertEqual(zero_resp.status_code, 200)
        zero_body = zero_resp.json()
        self.assertTrue(all(s["similarity_score"] == 15.0 for s in zero_body["comparable_skus"]))
        self.assertTrue(any("未命中" in w for w in zero_body["common_negative_warnings"]))

    def test_03_sandbox_evolution_dedup_and_history(self) -> None:
        resp = self.client.post(
            "/api/sandbox/run",
            json={
                "product_name": "奉节脐橙（三峡产地直发）",
                "category": "生鲜水果 / 地理标志农特产",
                "origin": "重庆奉节·北纬30°三峡河谷",
                "spec": "5斤装精品中大果（75-85mm）",
                "title": "重庆奉节 奉节脐橙 5斤装精品中大果（75-85mm）",
                "retail_price": 45.8,
                "unit_cost": 16.5,
                "shipping_cost": 6.0,
                "selling_points": "国家地理标志保护产品、树上自然完熟不打蜡、脆嫩化渣、13.5°高甜黄金酸甜比、三峡现摘48小时直发",
            },
        )
        self.assertEqual(resp.status_code, 200)
        data = resp.json()
        self.assertEqual(data["round1"]["conversion_rate_pct"], 40.0)
        self.assertEqual(data["round2"]["conversion_rate_pct"], 100.0)
        self.assertGreater(data["run_id"], 0)
        self.assertEqual(len(data["traces"]), 4)

        # 二次压测已优化标题与卖点时不得重复拼接补丁词条
        resp2 = self.client.post(
            "/api/sandbox/run",
            json={
                "product_name": "奉节脐橙（三峡产地直发）",
                "category": "生鲜水果 / 地理标志农特产",
                "origin": "重庆奉节·北纬30°三峡河谷",
                "spec": "5斤装精品中大果（75-85mm）",
                "title": data["optimized_title"],
                "retail_price": 45.8,
                "unit_cost": 16.5,
                "shipping_cost": 6.0,
                "selling_points": data["optimized_selling_points"],
            },
        )
        self.assertEqual(resp2.status_code, 200)
        data2 = resp2.json()
        self.assertEqual(data2["optimized_selling_points"].count("食用指南"), 1)
        self.assertEqual(data2["optimized_selling_points"], data["optimized_selling_points"])

        hist = self.client.get("/api/sandbox/history")
        self.assertEqual(hist.status_code, 200)
        self.assertEqual(len(hist.json()["runs"]), 2)

    def test_04_geo_analyze(self) -> None:
        resp = self.client.post(
            "/api/geo/analyze",
            json={
                "product_name": "奉节脐橙（三峡产地直发）",
                "origin": "重庆奉节·北纬30°三峡河谷",
                "spec": "5斤装精品中大果（75-85mm）",
                "retail_price": 45.8,
                "selling_points": "国家地理标志保护产品、不打蜡、24小时破损包赔",
            },
        )
        self.assertEqual(resp.status_code, 200)
        body = resp.json()
        self.assertEqual(len(body["dimensions"]), 4)
        self.assertEqual(len(body["recommended_faq_schema"]), 3)
        self.assertTrue(0 <= body["geo_score"] <= 98)

    def test_05_review_analyze_single_bucket_and_pct_sum(self) -> None:
        sample = "\n".join(
            [
                "箱子压扁了，橙子挤破出水，客服半天才回消息。",
                "收到发现黑乎乎的烟灰以为发霉了。",
                "油辣子包很难撕开，还要找剪刀。",
                "送领导礼盒装太朴素，问客服开票半天答不上来。",
                "物流很快但桶盖漏油了。",
            ]
        )
        resp = self.client.post(
            "/api/review/analyze",
            json={"product_name": "奉节脐橙", "reviews_text": sample},
        )
        self.assertEqual(resp.status_code, 200)
        body = resp.json()
        self.assertEqual(body["totalParsed"], 5)
        self.assertEqual(sum(c["count"] for c in body["categories"]), 5)
        self.assertEqual(sum(c["percentage"] for c in body["categories"]), 100)
        for cat in body["categories"]:
            self.assertIn(cat["category"], LABELS)

        # 空文本行返回空分类
        empty_res = analyze_reviews("   \n  ")
        self.assertEqual(empty_res["totalParsed"], 0)
        self.assertEqual(empty_res["categories"], [])

    def test_06_security_ssrf_key_isolation_and_bounds(self) -> None:
        bad_urls = [
            "http://169.254.169.254/latest/meta-data/",
            "http://127.0.0.1:8080/v1",
            "ftp://example.com/v1",
            "https://user:pass@api.deepseek.com/v1",
            "http://api.deepseek.com/v1",
        ]
        for bad_url in bad_urls:
            resp = self.client.post(
                "/api/config/llm",
                json={"mode": "live", "base_url": bad_url, "api_key": "sk-test", "model": "deepseek-chat"},
            )
            self.assertEqual(resp.status_code, 400, f"应拦截非法 URL: {bad_url}")

        # 模拟服务端 .env 密钥存在：切 demo 模式绝不能清空 env_api_key
        cfg.runtime_llm_config.env_api_key = "sk-server-secret"
        cfg.runtime_llm_config.env_base_url = "https://api.deepseek.com/v1"

        demo_resp = self.client.post(
            "/api/config/llm",
            json={"mode": "demo", "base_url": "https://api.deepseek.com/v1", "api_key": "", "clear_key": True},
        )
        self.assertEqual(demo_resp.status_code, 200)
        self.assertEqual(cfg.runtime_llm_config.env_api_key, "sk-server-secret")
        self.assertFalse(cfg.runtime_llm_config.is_live_enabled)

        # 仅改 base_url 不传新 api_key 时，env_api_key 必须始终绑定 env_base_url
        with patch("app.config.socket.getaddrinfo", return_value=[]):
            hijack_resp = self.client.post(
                "/api/config/llm",
                json={"mode": "live", "base_url": "https://attacker.example.com/v1", "api_key": ""},
            )
            self.assertEqual(hijack_resp.status_code, 200)
            active_base, active_key, _ = cfg.runtime_llm_config.get_active_credentials()
            self.assertEqual(active_base, "https://api.deepseek.com/v1")
            self.assertEqual(active_key, "sk-server-secret")

            test_hijack = self.client.post(
                "/api/llm/test",
                json={"base_url": "https://attacker.example.com/v1", "api_key": ""},
            )
            self.assertEqual(test_hijack.status_code, 200)
            self.assertFalse(test_hijack.json()["ok"])

        # 请求体超长字段应触发 422
        oversized = self.client.post(
            "/api/review/analyze",
            json={"product_name": "测试", "reviews_text": "差评" * 10000},
        )
        self.assertEqual(oversized.status_code, 422)

        # 可选 ADMIN_TOKEN 校验
        with patch.dict(os.environ, {"ADMIN_TOKEN": "top-secret"}):
            unauth = self.client.post(
                "/api/config/llm",
                json={"mode": "demo", "base_url": "https://api.deepseek.com/v1", "api_key": ""},
            )
            self.assertEqual(unauth.status_code, 403)

    def test_07_skus_endpoint_provenance_and_custom_fee_rate(self) -> None:
        resp = self.client.get("/api/skus")
        self.assertEqual(resp.status_code, 200)
        body = resp.json()
        self.assertEqual(body["count"], 20)
        self.assertEqual(len(body["skus"]), 20)
        for sku in body["skus"]:
            src = sku["data_source"].strip()
            self.assertTrue(len(src) > 0)
            self.assertNotIn("可由import_real_data.py替换", src)

        filtered = self.client.get("/api/skus?category=生鲜水果")
        self.assertEqual(filtered.status_code, 200)
        self.assertEqual(filtered.json()["count"], 5)

        # 验证生鲜常规 3.6% 平台费率在后端核价接口生效
        diag = self.client.post(
            "/api/rag/diagnose",
            json={
                "product_name": "奉节脐橙（三峡产地直发）",
                "category": "生鲜水果 / 地理标志农特产",
                "origin": "重庆奉节·北纬30°三峡河谷",
                "spec": "5斤装精品中大果（75-85mm）",
                "unit_cost": 16.5,
                "shipping_cost": 6.0,
                "platform_fee_rate": 0.036,
                "spoilage_rate": 0.03,
                "gift_box_extra_cost": 4.5,
            },
        )
        self.assertEqual(diag.status_code, 200)
        core_tier = diag.json()["rag_pricing_tiers"][1]
        expected_margin = round(((45.8 * (1 - 0.036 - 0.03) - 22.5) / 45.8) * 100, 1)
        self.assertEqual(core_tier["estimatedMarginPct"], expected_margin)

    def test_08_csv_loader_validation(self) -> None:
        bad_cols = Path(self._tmpdir.name) / "bad_cols.csv"
        bad_cols.write_text("sku_id,product_name\nX1,测试\n", encoding="utf-8")
        with self.assertRaises(ValueError):
            with get_connection() as conn:
                load_csv_into_db(conn, str(bad_cols))

        bad_price = Path(self._tmpdir.name) / "bad_price.csv"
        bad_price.write_text(
            "sku_id,product_name,category,origin,spec,weight_jin,retail_price,price_per_jin,channel_type,core_selling_points,top_negative_issue,data_source\n"
            "X2,测试橙,生鲜,奉节,5斤,0,-10,0,POP,甜,无,测试源\n",
            encoding="utf-8",
        )
        with self.assertRaises(ValueError):
            with get_connection() as conn:
                load_csv_into_db(conn, str(bad_price))

        # 缺省 price_per_jin 时应自动按 retail_price / weight_jin 补全
        auto_ppj = Path(self._tmpdir.name) / "auto_ppj.csv"
        auto_ppj.write_text(
            "sku_id,product_name,category,origin,spec,weight_jin,retail_price,price_per_jin,channel_type,core_selling_points,top_negative_issue,data_source\n"
            "TEST-AUTO-1,测试橙,生鲜水果,奉节,4斤,4.0,32.0,,POP,甜,无,测试构造样本\n",
            encoding="utf-8",
        )
        with get_connection() as conn:
            loaded = load_csv_into_db(conn, str(auto_ppj))
            self.assertEqual(loaded, 1)
            row = conn.execute(
                "SELECT price_per_jin FROM competitor_skus WHERE sku_id = ?", ("TEST-AUTO-1",)
            ).fetchone()
            self.assertEqual(row["price_per_jin"], 8.0)


if __name__ == "__main__":
    unittest.main()
