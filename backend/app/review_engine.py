from typing import Any, Dict, List, Tuple

LABELS = [
    "物流破损与包装渗漏",
    "规格克重与品相预期差",
    "风味辣度与食用引导缺失",
    "客服响应与礼品包装场景",
]

# 简单基线：仅看最浅层通用词，无重庆农特产领域词典
BASELINE_RULES: Dict[str, List[str]] = {
    "物流破损与包装渗漏": ["破", "漏", "快递"],
    "规格克重与品相预期差": ["小", "少", "肥"],
    "风味辣度与食用引导缺失": ["辣", "咸", "说明"],
    "客服响应与礼品包装场景": ["客服", "送人", "礼盒"],
}

# 渝品智卖加权领域词典（离线评测脚本与线上 /api/review/analyze 单一事实源）
YUPIN_WEIGHTED_RULES: Dict[str, List[Tuple[str, float]]] = {
    "物流破损与包装渗漏": [
        ("压扁", 2.0), ("挤破", 2.0), ("碎成渣", 2.0), ("碎了", 1.8), ("碎掉", 1.8),
        ("漏油", 2.2), ("漏气", 2.2), ("漏液", 2.1), ("渗油", 2.2), ("鼓包", 2.0),
        ("胀气", 2.0), ("发软", 1.8), ("烂芯", 2.0), ("烂果", 2.0), ("网套", 1.5),
        ("防震", 1.6), ("缓冲", 1.5), ("断裂", 1.8), ("断成", 1.8), ("碎渣", 1.8),
        ("封口", 1.6), ("气密性", 1.8), ("抗压", 1.6), ("出水", 1.8), ("濡湿", 2.0),
        ("受潮", 1.9), ("瘪了", 1.8), ("摔烂", 2.0), ("漏", 1.0), ("破", 1.0),
    ],
    "规格克重与品相预期差": [
        ("风疤", 2.4), ("黑斑", 2.2), ("发霉", 2.2), ("黑乎乎", 2.2), ("烟灰", 2.0),
        ("肥肉", 2.2), ("肥膘", 2.2), ("瘦肉", 1.8), ("中小果", 2.0), ("连箱称", 2.0),
        ("缩水", 2.0), ("短斤", 2.1), ("不够秤", 2.1), ("净重", 1.8), ("份量", 1.6),
        ("分量", 1.6), ("品相", 1.8), ("克重", 1.8), ("小得可怜", 1.8), ("青涩", 1.7),
        ("干瘪", 1.8), ("果径", 1.8), ("陈货", 1.8), ("差太远", 1.4), ("斤", 0.9), ("少", 0.9),
    ],
    "风味辣度与食用引导缺失": [
        ("太辣", 2.2), ("辣度", 2.2), ("呛喉", 2.0), ("太麻", 2.0), ("太咸", 2.2),
        ("偏咸", 2.0), ("咸得", 2.0), ("去咸", 2.0), ("焯水", 2.2), ("难撕", 2.4),
        ("撕不开", 2.2), ("剪刀", 2.0), ("溅一手", 2.0), ("油碟配方", 2.4), ("蘸料", 1.8),
        ("说明书", 2.0), ("字小", 1.8), ("吃法", 1.8), ("提示", 1.4), ("教程", 1.8),
        ("先放调料", 2.0), ("咽不下", 1.8), ("发苦", 1.7), ("放多了", 1.8), ("不会做", 1.9),
        ("不会煮", 1.9), ("煮坨", 1.8), ("不会", 1.2),
    ],
    "客服响应与礼品包装场景": [
        ("机器人", 2.2), ("敷衍", 2.0), ("半天才回", 2.2), ("回复慢", 2.2), ("推诿", 2.2),
        ("扯皮", 2.0), ("答不上来", 2.2), ("不理", 1.8), ("塑料袋", 2.0), ("朴素", 2.0),
        ("廉价感", 2.0), ("拿不出手", 2.2), ("送领导", 2.2), ("送客户", 2.1), ("送同事", 2.0),
        ("手提礼袋", 2.2), ("礼袋", 2.0), ("礼盒", 1.8), ("伴手礼", 2.0), ("开票", 1.8),
        ("发票", 1.8), ("客服", 1.5), ("售后", 1.3),
    ],
}

CATEGORY_META: Dict[str, Dict[str, str]] = {
    "物流破损与包装渗漏": {
        "severity": "高",
        "rootCause": "出川长途物流暴力分拣，原有纸箱抗压与内衬缓冲/热封口气密性不足。",
        "action": "升级5层加厚BC瓦楞箱+定制珍珠棉/EPE网套内托，出库前增加10秒封口气密性抽检；箱内放“24小时破损拍照秒赔卡”。",
        "reply": "非常抱歉让您收货体验受损！长途运输磕碰是我们必须承担的责任，请您拍一张破损/漏液照片发给在线客服，我们承诺24小时内为您按比例极速退款或免费补发新件！",
    },
    "规格克重与品相预期差": {
        "severity": "中",
        "rootCause": "农特产天然存在非标个体差异，详情页未提前做品相科普（如天然果疤/柏枝烟灰）与大小果分级说明。",
        "action": "详情页首屏增加“天然果疤/熏制烟灰科普图”，严格执行电子秤净重+5%防损耗冗余发货，并按果径/肥瘦比例分SKU上架。",
        "reply": "感谢您的真实反馈！农特产纯天然产出难免存在少量外观差异，但我们绝不允许短斤少两。若您觉得实际规格或外观与预期不符，欢迎随时联系客服为您补差价或安排售后处理！",
    },
    "风味辣度与食用引导缺失": {
        "severity": "中",
        "rootCause": "外地消费者不熟悉重庆重口菜品/腊味焯水前置处理流程，调料包易撕口细节体验不佳。",
        "action": "包装内附大字版《3步上手食用卡》（含焯水去咸/减辣技巧与油碟配方），调料包升级激光易撕口并显眼标注辣度等级。",
        "reply": "感谢宝贵建议！重庆风味偏浓郁麻辣，为了照顾全国吃货口味，我们已加印大字版食用指南卡（含调淡/减辣窍门）并优化包装易撕口，下次下单一定让您轻松做出地道味！",
    },
    "客服响应与礼品包装场景": {
        "severity": "低",
        "rootCause": "中小商家高峰期兼顾打包与客服导致首响偏慢，日常简装未区隔礼赠与企业开票场景。",
        "action": "配置京东京麦自动应答话术库缩短首响至30秒内；上线“加6元升级山城手绘礼盒+手提袋”SKU并明示企业团购开票入口。",
        "reply": "让您久等实在抱歉！我们已优化客服排班与快捷响应模板，同时也新上架了精致山城伴手礼盒装与手提袋选项（支持企业开票），后续无论是自吃还是送礼都能安排妥妥的！",
    },
}


def predict_baseline(text: str) -> str:
    scores = {label: 0 for label in LABELS}
    for label, kws in BASELINE_RULES.items():
        scores[label] = sum(1 for kw in kws if kw in text)
    return max(LABELS, key=lambda lb: scores[lb])


def predict_yupin_detail(text: str) -> Tuple[str, float, List[str]]:
    best_label = LABELS[1]
    best_score = -1.0
    best_hits: List[str] = []

    for label in LABELS:
        hits: List[str] = []
        score = 0.0
        for kw, weight in YUPIN_WEIGHTED_RULES[label]:
            if kw in text:
                hits.append(kw)
                score += weight
        if score > best_score:
            best_score = score
            best_label = label
            best_hits = hits

    if best_score <= 0.0:
        if any(k in text for k in ("盒", "送", "客", "回", "票")):
            return LABELS[3], 0.5, []
        if any(k in text for k in ("辣", "咸", "淡", "煮", "撕", "吃", "味")):
            return LABELS[2], 0.5, []
        if any(k in text for k in ("箱", "压", "漏", "碎", "软", "快递", "物流")):
            return LABELS[0], 0.5, []
        return LABELS[1], 0.5, []

    return best_label, round(best_score, 2), best_hits


def predict_yupin(text: str) -> str:
    return predict_yupin_detail(text)[0]


def analyze_reviews(reviews_text: str, product_name: str = "重庆农特产") -> Dict[str, Any]:
    """
    每条评论仅归入加权得分最高的唯一主类别，确保 sum(count) == totalParsed 且百分比和精确为 100%。
    """
    lines = [
        line.strip()
        for line in reviews_text.splitlines()
        if line.strip()
    ][:200]

    if not lines:
        return {
            "totalParsed": 0,
            "overallSentimentScore": 75,
            "categories": [],
            "replyTemplates": [],
            "supplyChainActions": [],
        }

    buckets: Dict[str, List[str]] = {label: [] for label in LABELS}
    for line in lines:
        label, _score, _hits = predict_yupin_detail(line)
        buckets[label].append(line)

    total_parsed = len(lines)
    active = [
        (label, buckets[label])
        for label in LABELS
        if buckets[label]
    ]
    active.sort(key=lambda item: (-len(item[1]), LABELS.index(item[0])))

    # 计算精确总和为 100 的整数百分比
    raw_pcts = [round((len(items) / total_parsed) * 100) for _lb, items in active]
    diff = 100 - sum(raw_pcts)
    if raw_pcts:
        raw_pcts[-1] = max(0, raw_pcts[-1] + diff)

    categories: List[Dict[str, Any]] = []
    reply_templates: List[Dict[str, str]] = []
    supply_chain_actions: List[str] = []

    for (label, items), pct in zip(active, raw_pcts):
        meta = CATEGORY_META[label]
        categories.append(
            {
                "category": label,
                "count": len(items),
                "percentage": pct,
                "severity": meta["severity"],
                "rootCause": meta["rootCause"],
            }
        )
        reply_templates.append(
            {
                "issue": label,
                "sampleQuote": items[0] if items else f"{product_name}买家反馈存在{label}问题。",
                "replyText": meta["reply"],
            }
        )
        supply_chain_actions.append(meta["action"])

    sentiment_score = max(42, min(88, 84 - len(active) * 5 - min(20, total_parsed * 2)))

    return {
        "totalParsed": total_parsed,
        "overallSentimentScore": sentiment_score,
        "categories": categories,
        "replyTemplates": reply_templates,
        "supplyChainActions": supply_chain_actions,
    }
