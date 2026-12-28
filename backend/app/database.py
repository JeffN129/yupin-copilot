import csv
import json
import sqlite3
from datetime import datetime
from typing import Any, Dict, List
from .config import DB_PATH, SEED_CSV_PATH


def get_connection() -> sqlite3.Connection:
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(str(DB_PATH))
    conn.row_factory = sqlite3.Row
    return conn


def init_db() -> None:
    with get_connection() as conn:
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS competitor_skus (
                sku_id TEXT PRIMARY KEY,
                product_name TEXT NOT NULL,
                category TEXT NOT NULL,
                origin TEXT NOT NULL,
                spec TEXT NOT NULL,
                weight_jin REAL NOT NULL,
                retail_price REAL NOT NULL,
                price_per_jin REAL NOT NULL,
                channel_type TEXT NOT NULL,
                core_selling_points TEXT NOT NULL,
                top_negative_issue TEXT NOT NULL,
                data_source TEXT NOT NULL
            )
            """
        )
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS sandbox_runs (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                product_name TEXT NOT NULL,
                initial_title TEXT NOT NULL,
                optimized_title TEXT NOT NULL,
                retail_price REAL NOT NULL,
                execution_mode TEXT NOT NULL,
                r1_click_rate REAL NOT NULL,
                r2_click_rate REAL NOT NULL,
                r1_conv_rate REAL NOT NULL,
                r2_conv_rate REAL NOT NULL,
                r1_avg_score REAL NOT NULL,
                r2_avg_score REAL NOT NULL,
                total_latency_ms INTEGER NOT NULL,
                payload_json TEXT NOT NULL,
                created_at TEXT NOT NULL
            )
            """
        )
        count = conn.execute("SELECT COUNT(*) FROM competitor_skus").fetchone()[0]
        if count == 0 and SEED_CSV_PATH.exists():
            load_csv_into_db(conn, str(SEED_CSV_PATH))
        conn.commit()


def load_csv_into_db(conn: sqlite3.Connection, csv_path: str) -> int:
    inserted = 0
    with open(csv_path, "r", encoding="utf-8-sig") as f:
        reader = csv.DictReader(f)
        for row in reader:
            conn.execute(
                """
                INSERT INTO competitor_skus (
                    sku_id, product_name, category, origin, spec, weight_jin,
                    retail_price, price_per_jin, channel_type, core_selling_points,
                    top_negative_issue, data_source
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(sku_id) DO UPDATE SET
                    product_name=excluded.product_name,
                    category=excluded.category,
                    origin=excluded.origin,
                    spec=excluded.spec,
                    weight_jin=excluded.weight_jin,
                    retail_price=excluded.retail_price,
                    price_per_jin=excluded.price_per_jin,
                    channel_type=excluded.channel_type,
                    core_selling_points=excluded.core_selling_points,
                    top_negative_issue=excluded.top_negative_issue,
                    data_source=excluded.data_source
                """,
                (
                    row["sku_id"].strip(),
                    row["product_name"].strip(),
                    row["category"].strip(),
                    row["origin"].strip(),
                    row["spec"].strip(),
                    float(row["weight_jin"]),
                    float(row["retail_price"]),
                    float(row["price_per_jin"]),
                    row["channel_type"].strip(),
                    row["core_selling_points"].strip(),
                    row["top_negative_issue"].strip(),
                    row["data_source"].strip(),
                ),
            )
            inserted += 1
    return inserted


def get_all_skus() -> List[Dict[str, Any]]:
    with get_connection() as conn:
        rows = conn.execute("SELECT * FROM competitor_skus ORDER BY sku_id").fetchall()
        return [dict(r) for r in rows]


def save_sandbox_run(record: Dict[str, Any]) -> int:
    with get_connection() as conn:
        cur = conn.execute(
            """
            INSERT INTO sandbox_runs (
                product_name, initial_title, optimized_title, retail_price,
                execution_mode, r1_click_rate, r2_click_rate, r1_conv_rate,
                r2_conv_rate, r1_avg_score, r2_avg_score, total_latency_ms,
                payload_json, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                record["product_name"],
                record["initial_title"],
                record["optimized_title"],
                record["retail_price"],
                record["execution_mode"],
                record["r1_click_rate"],
                record["r2_click_rate"],
                record["r1_conv_rate"],
                record["r2_conv_rate"],
                record["r1_avg_score"],
                record["r2_avg_score"],
                record["total_latency_ms"],
                json.dumps(record["payload"], ensure_ascii=False),
                datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
            ),
        )
        conn.commit()
        return int(cur.lastrowid or 0)


def get_recent_sandbox_runs(limit: int = 10) -> List[Dict[str, Any]]:
    with get_connection() as conn:
        rows = conn.execute(
            """
            SELECT id, product_name, initial_title, optimized_title, retail_price,
                   execution_mode, r1_click_rate, r2_click_rate, r1_conv_rate,
                   r2_conv_rate, r1_avg_score, r2_avg_score, total_latency_ms, created_at
            FROM sandbox_runs
            ORDER BY id DESC
            LIMIT ?
            """,
            (limit,),
        ).fetchall()
        return [dict(r) for r in rows]


def get_db_stats() -> Dict[str, int]:
    with get_connection() as conn:
        sku_count = conn.execute("SELECT COUNT(*) FROM competitor_skus").fetchone()[0]
        run_count = conn.execute("SELECT COUNT(*) FROM sandbox_runs").fetchone()[0]
        return {"sku_count": int(sku_count), "sandbox_run_count": int(run_count)}
