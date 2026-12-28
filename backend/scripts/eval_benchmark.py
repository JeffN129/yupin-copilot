import json
import sys
import time
from pathlib import Path
from typing import Dict, List, Tuple

BACKEND_DIR = Path(__file__).resolve().parent.parent
EVAL_PATH = BACKEND_DIR / "data" / "eval_reviews_seed.jsonl"
REPORT_PATH = BACKEND_DIR / "data" / "benchmark_report.md"

LABELS = [
    "物流破损与包装渗漏",
    "规格克重与品相预期差",
    "风味辣度与食用引导缺失",
    "客服响应与礼品包装场景",
]

# 简单基线：仅看最浅层4个通用词，无重庆农特产领域词典
BASELINE_RULES: Dict[str, List[str]] = {
    "物流破损与包装渗漏": ["破", "漏", "快递"],
    "规格克重与品相预期差": ["小", "少", "肥"],
    "风味辣度与食用引导缺失": ["辣", "咸", "说明"],
    "客服响应与礼品包装场景": ["客服", "送人", "礼盒"],
}

# 渝品智卖加权领域词典（融合重庆农特产/腊味/火锅底料/小面专有痛点表达）
YUPIN_WEIGHTED_RULES: Dict[str, List[Tuple[str, float]]] = {
    "物流破损与包装渗漏": [
        ("压扁", 2.0), ("挤破", 2.0), ("碎成渣", 2.0), ("碎了", 1.8), ("漏油", 2.2),
        ("漏气", 2.2), ("鼓包", 2.0), ("发软", 1.8), ("烂芯", 2.0), ("网套", 1.5),
        ("防震", 1.6), ("断裂", 1.8), ("碎渣", 1.8), ("封口", 1.6), ("抗压", 1.6),
        ("出水", 1.8), ("漏", 1.0), ("破", 1.0),
    ],
    "规格克重与品相预期差": [
        ("风疤", 2.4), ("黑斑", 2.2), ("发霉", 2.2), ("黑乎乎", 2.2), ("烟灰", 2.0),
        ("肥肉", 2.2), ("肥膘", 2.2), ("瘦肉", 1.8), ("中小果", 2.0), ("连箱称", 2.0),
        ("缩水", 2.0), ("净重", 1.8), ("份量", 1.6), ("品相", 1.8), ("克重", 1.8),
        ("小得可怜", 1.8), ("斤", 0.9), ("少", 0.9),
    ],
    "风味辣度与食用引导缺失": [
        ("太辣", 2.2), ("辣度", 2.2), ("太麻", 2.0), ("太咸", 2.2), ("偏咸", 2.0),
        ("去咸", 2.0), ("焯水", 2.2), ("难撕", 2.4), ("剪刀", 2.0), ("溅一手", 2.0),
        ("油碟配方", 2.4), ("说明书", 2.0), ("字小", 1.8), ("吃法", 1.8), ("提示", 1.4),
        ("先放调料", 2.0), ("咽不下", 1.8), ("不会", 1.2),
    ],
    "客服响应与礼品包装场景": [
        ("机器人", 2.2), ("敷衍", 2.0), ("半天才回", 2.2), ("回复慢", 2.2), ("推诿", 2.2),
        ("答不上来", 2.2), ("塑料袋", 2.0), ("朴素", 2.0), ("拿不出手", 2.2), ("送领导", 2.2),
        ("手提礼袋", 2.2), ("礼盒", 1.8), ("伴手礼", 2.0), ("开票", 1.8), ("客服", 1.5),
        ("售后", 1.3),
    ],
}


def predict_baseline(text: str) -> str:
    scores = {label: 0 for label in LABELS}
    for label, kws in BASELINE_RULES.items():
        scores[label] = sum(1 for kw in kws if kw in text)
    return max(LABELS, key=lambda lb: scores[lb])


def predict_yupin(text: str) -> str:
    scores = {label: 0.0 for label in LABELS}
    for label, weighted_kws in YUPIN_WEIGHTED_RULES.items():
        scores[label] = sum(weight for kw, weight in weighted_kws if kw in text)
    return max(LABELS, key=lambda lb: scores[lb])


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


def main() -> int:
    if not EVAL_PATH.exists():
        print(f"Eval dataset not found: {EVAL_PATH}", file=sys.stderr)
        return 1

    samples = []
    with open(EVAL_PATH, "r", encoding="utf-8") as f:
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

    report = "\n".join(
        [
            "# 渝品智卖（YuPin Copilot）离线差评归因评测报告",
            "",
            f"- **评测集**：`{EVAL_PATH.name}`（共 **{len(samples)}** 条覆盖 4 类重庆农特产核心差评样本）",
            "- **对比基线**：通用浅层关键词规则（Baseline） vs 渝品智卖重庆农特产加权领域词典（YuPin Domain Engine）",
            "",
            "| 方法 | Accuracy (%) | Macro-F1 (%) | 单条平均推理延迟 (ms) |",
            "| :--- | ---: | ---: | ---: |",
            f"| Baseline 浅层规则 | {base_metrics['accuracy_pct']}% | {base_metrics['macro_f1_pct']}% | {base_ms:.4f} ms |",
            f"| **渝品智卖加权领域引擎** | **{yupin_metrics['accuracy_pct']}%** | **{yupin_metrics['macro_f1_pct']}%** | **{yupin_ms:.4f} ms** |",
            "",
            f"- **Accuracy 绝对提升**：**+{yupin_metrics['accuracy_pct'] - base_metrics['accuracy_pct']:.2f}%**",
            f"- **Macro-F1 绝对提升**：**+{yupin_metrics['macro_f1_pct'] - base_metrics['macro_f1_pct']:.2f}%**",
            "",
            "## 错例审计",
            *(errors if errors else ["- 本次评测集全部分类命中，无错例。"]),
            "",
        ]
    )

    REPORT_PATH.write_text(report, encoding="utf-8")
    print(report)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
