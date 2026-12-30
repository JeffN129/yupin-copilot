import json
import sys
import time
from pathlib import Path
from typing import Dict, List, Tuple

BACKEND_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(BACKEND_DIR))

from app.review_engine import LABELS, predict_baseline, predict_yupin  # noqa: E402

SEED_PATH = BACKEND_DIR / "data" / "eval_reviews_seed.jsonl"
EXTENDED_PATH = BACKEND_DIR / "data" / "eval_reviews_extended.jsonl"
REPORT_PATH = BACKEND_DIR / "data" / "benchmark_report.md"


def compute_metrics(y_true: List[str], y_pred: List[str]) -> Dict[str, float]:
    n = len(y_true)
    acc = sum(1 for t, p in zip(y_true, y_pred) if t == p) / max(1, n)
    f1s: List[float] = []
    for lb in LABELS:
        tp = sum(1 for t, p in zip(y_true, y_pred) if t == lb and p == lb)
        fp = sum(1 for t, p in zip(y_true, y_pred) if t != lb and p == lb)
        fn = sum(1 for t, p in zip(y_true, y_pred) if t == lb and p != lb)
        prec = tp / (tp + fp) if (tp + fp) > 0 else 0.0
        rec = tp / (tp + fn) if (tp + fn) > 0 else 0.0
        f1 = (2 * prec * rec / (prec + rec)) if (prec + rec) > 0 else 0.0
        f1s.append(f1)
    macro_f1 = sum(f1s) / len(LABELS)
    return {"accuracy_pct": round(acc * 100, 2), "macro_f1_pct": round(macro_f1 * 100, 2)}


def evaluate_dataset(path: Path) -> Tuple[int, Dict[str, float], Dict[str, float], float, float, List[str]]:
    samples = []
    with open(path, "r", encoding="utf-8") as f:
        for line in f:
            line = line.strip()
            if line:
                samples.append(json.loads(line))

    y_true = [s["label"] for s in samples]

    t0 = time.perf_counter()
    base_preds = [predict_baseline(s["text"]) for s in samples]
    base_ms = ((time.perf_counter() - t0) * 1000) / max(1, len(samples))

    t1 = time.perf_counter()
    yupin_preds = [predict_yupin(s["text"]) for s in samples]
    yupin_ms = ((time.perf_counter() - t1) * 1000) / max(1, len(samples))

    base_metrics = compute_metrics(y_true, base_preds)
    yupin_metrics = compute_metrics(y_true, yupin_preds)

    errors = [
        f"- [{s['id']}] 真实=`{s['label']}` vs 预测=`{p}` | {s['text']}"
        for s, p in zip(samples, yupin_preds)
        if s["label"] != p
    ]
    return len(samples), base_metrics, yupin_metrics, base_ms, yupin_ms, errors


def main() -> int:
    if not SEED_PATH.exists():
        print(f"Eval dataset not found: {SEED_PATH}", file=sys.stderr)
        return 1

    lines: List[str] = [
        "# 渝品智卖（YuPin Copilot）离线差评归因评测报告",
        "",
        "- **评测引擎源**：`backend/app/review_engine.py`（与线上 `POST /api/review/analyze` 完全同源）",
        "- **对比基线**：通用浅层关键词规则（Baseline） vs 渝品智卖重庆农特产加权领域词典（YuPin Domain Engine）",
        "",
    ]

    datasets = [("一、核心回归种子集", SEED_PATH)]
    if EXTENDED_PATH.exists():
        datasets.append(("二、复杂口语与复合边界泛化集", EXTENDED_PATH))

    for title, ds_path in datasets:
        n, base_m, yupin_m, base_ms, yupin_ms, errors = evaluate_dataset(ds_path)
        lines.extend(
            [
                f"## {title}（`{ds_path.name}`, n={n}）",
                "",
                "| 方法 | Accuracy (%) | Macro-F1 (%) | 单条平均推理延迟 (ms) |",
                "| :--- | ---: | ---: | ---: |",
                f"| Baseline 浅层规则 | {base_m['accuracy_pct']}% | {base_m['macro_f1_pct']}% | {base_ms:.4f} ms |",
                f"| **渝品智卖加权领域引擎** | **{yupin_m['accuracy_pct']}%** | **{yupin_m['macro_f1_pct']}%** | **{yupin_ms:.4f} ms** |",
                "",
                f"- **Accuracy 绝对提升**：**{yupin_m['accuracy_pct'] - base_m['accuracy_pct']:+.2f}%**",
                f"- **Macro-F1 绝对提升**：**{yupin_m['macro_f1_pct'] - base_m['macro_f1_pct']:+.2f}%**",
                "",
                "### 错例审计",
                *(errors if errors else ["- 本数据集全部分类命中，无错例。"]),
                "",
            ]
        )

    report = "\n".join(lines)
    REPORT_PATH.write_text(report, encoding="utf-8")
    print(report)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
