import math
import re
from collections import Counter
from statistics import median
from typing import Any, Dict, List
from .database import get_all_skus


def tokenize_zh(text: str) -> List[str]:
    """中文字符 Unigram/Bi-gram + 英文词混合分词，不依赖外部 C 扩展。"""
    cleaned = re.sub(r"[^\u4e00-\u9fa5a-zA-Z0-9]+", " ", text.lower()).strip()
    tokens: List[str] = []
    for seg in cleaned.split():
        if re.match(r"^[a-z0-9]+$", seg):
            tokens.append(seg)
        else:
            chars = list(seg)
            tokens.extend(chars)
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

        # 同类目小幅加权确保检索相关性
        cat_head = category.split("/")[0].strip()
        if cat_head and cat_head in sku["category"]:
            bm25 *= 1.25

        scored.append({"sku": sku, "raw_score": bm25})

    scored.sort(key=lambda x: x["raw_score"], reverse=True)
    max_raw = max((item["raw_score"] for item in scored), default=1.0) or 1.0

    top_items: List[Dict[str, Any]] = []
    for item in scored[:top_k]:
        sku_copy = dict(item["sku"])
        sku_copy["similarity_score"] = round(min(99.0, (item["raw_score"] / max_raw) * 95.0), 1)
        top_items.append(sku_copy)

    prices = [x["retail_price"] for x in top_items]
    per_jin = [x["price_per_jin"] for x in top_items]
    warnings = list(dict.fromkeys(x["top_negative_issue"] for x in top_items if x["top_negative_issue"]))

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
