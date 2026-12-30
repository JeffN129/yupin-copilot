import math
import re
from collections import Counter
from statistics import median
from typing import Any, Dict, List
from .database import get_all_skus

_ZH_STOP_CHARS = frozenset({"的", "了", "与", "和", "及", "装", "款", "份"})


def tokenize_zh(text: str) -> List[str]:
    """保留英文+数字整词（如 500g / 80mm），并对中文生成去停用字 Unigram 与完整 Bi-gram。"""
    segments = re.findall(r"[a-z0-9]+(?:\.[0-9]+)?|[\u4e00-\u9fff]+", (text or "").lower())
    tokens: List[str] = []
    for seg in segments:
        if re.match(r"^[a-z0-9]+(?:\.[0-9]+)?$", seg):
            tokens.append(seg)
            # 同时提取纯单位或纯数字以支持近似匹配（如 500g -> 500 / g）
            m = re.match(r"^(\d+(?:\.\d+)?)([a-z]+)$", seg)
            if m:
                tokens.append(m.group(1))
                tokens.append(m.group(2))
        else:
            chars = list(seg)
            for ch in chars:
                if ch not in _ZH_STOP_CHARS:
                    tokens.append(ch)
            for i in range(len(chars) - 1):
                tokens.append(chars[i] + chars[i + 1])
    return tokens


def retrieve_comparable_skus(
    product_name: str,
    category: str,
    origin: str,
    selling_points: str,
    top_k: int = 5,
) -> Dict[str, Any]:
    skus = get_all_skus()
    if not skus:
        return {
            "comparable_skus": [],
            "price_band": {
                "min_price": 0.0,
                "median_price": 0.0,
                "max_price": 0.0,
                "avg_price_per_jin": 0.0,
            },
            "common_negative_warnings": [],
        }

    query_text = f"{product_name} {category} {origin} {selling_points}"
    query_tokens = tokenize_zh(query_text)

    docs_tokens: List[List[str]] = []
    doc_freqs: Counter[str] = Counter()
    for sku in skus:
        doc_str = (
            f"{sku['product_name']} {sku['category']} {sku['origin']} "
            f"{sku['core_selling_points']} {sku['spec']}"
        )
        tks = tokenize_zh(doc_str)
        docs_tokens.append(tks)
        for unique_tk in set(tks):
            doc_freqs[unique_tk] += 1

    n_docs = len(skus)
    avg_dl = sum(len(d) for d in docs_tokens) / max(1, n_docs)
    k1 = 1.5
    b = 0.75
    cat_head = category.split("/")[0].strip()

    scored: List[Dict[str, Any]] = []
    for idx, sku in enumerate(skus):
        d_tokens = docs_tokens[idx]
        tf_counter = Counter(d_tokens)
        dl = len(d_tokens)
        bm25 = 0.0
        for q_tk in query_tokens:
            if q_tk not in tf_counter:
                continue
            df = doc_freqs[q_tk]
            idf = math.log((n_docs - df + 0.5) / (df + 0.5) + 1.0)
            tf = tf_counter[q_tk]
            denom = tf + k1 * (1.0 - b + b * (dl / max(1.0, avg_dl)))
            bm25 += idf * ((tf * (k1 + 1.0)) / max(1e-9, denom))

        # 同类目加权确保检索相关性
        if cat_head and cat_head in sku["category"] and bm25 > 0:
            bm25 *= 1.25

        scored.append({"sku": sku, "raw_score": bm25})

    positive = [item for item in scored if item["raw_score"] > 0]
    fallback_note: str | None = None

    if positive:
        positive.sort(key=lambda x: x["raw_score"], reverse=True)
        max_raw = positive[0]["raw_score"] or 1.0
        chosen = positive[:top_k]
        top_items: List[Dict[str, Any]] = []
        for item in chosen:
            raw = item["raw_score"]
            # 绝对分饱和度 + 相对比例融合，避免单字微弱命中虚标 95%
            abs_factor = raw / (raw + 6.0)
            rel_factor = raw / max_raw
            sku_copy = dict(item["sku"])
            sku_copy["similarity_score"] = round(min(98.0, (0.65 * abs_factor + 0.35 * rel_factor) * 100.0), 1)
            top_items.append(sku_copy)
    else:
        same_cat = [x for x in scored if cat_head and cat_head in x["sku"]["category"]]
        fallback_pool = same_cat if same_cat else scored
        top_items = []
        for item in fallback_pool[:top_k]:
            sku_copy = dict(item["sku"])
            sku_copy["similarity_score"] = 15.0
            top_items.append(sku_copy)
        fallback_note = "未命中精确词根，以下展示同类目或全库默认参考 SKU（低置信度兜底）。"

    prices = [x["retail_price"] for x in top_items]
    per_jin = [x["price_per_jin"] for x in top_items]
    warnings = list(dict.fromkeys(x["top_negative_issue"] for x in top_items if x["top_negative_issue"]))
    if fallback_note:
        warnings.insert(0, fallback_note)

    return {
        "comparable_skus": top_items,
        "price_band": {
            "min_price": round(min(prices), 1),
            "median_price": round(float(median(prices)), 1),
            "max_price": round(max(prices), 1),
            "avg_price_per_jin": round(sum(per_jin) / max(1, len(per_jin)), 2),
        },
        "common_negative_warnings": warnings[:4],
    }
