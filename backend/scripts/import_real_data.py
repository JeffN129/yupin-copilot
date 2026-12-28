import argparse
import sys
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(BACKEND_DIR))

from app.database import get_connection, init_db, load_csv_into_db  # noqa: E402


def main() -> int:
    parser = argparse.ArgumentParser(
        description="将公开采集的京东重庆特产 SKU CSV 导入 SQLite RAG 数据库"
    )
    parser.add_argument("csv_path", help="CSV 文件路径（需包含 chongqing_skus_seed.csv 的全部列）")
    args = parser.parse_args()

    csv_file = Path(args.csv_path)
    if not csv_file.exists():
        print(f"文件不存在：{csv_file}", file=sys.stderr)
        return 1

    init_db()
    with get_connection() as conn:
        count = load_csv_into_db(conn, str(csv_file))
        conn.commit()
        rows = conn.execute(
            "SELECT category, COUNT(*) AS cnt FROM competitor_skus GROUP BY category"
        ).fetchall()

    print(f"成功导入/更新 {count} 条 SKU 记录。当前数据库品类分布：")
    for r in rows:
        print(f"  - {r['category']}: {r['cnt']} 条")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
