# 数据来源、资费口径与学术引用清单（DATA SOURCES）

为保障工程透明度与评审严谨性，本文件统一归档 **渝品智卖（YuPin Copilot）** 仓库中全部数据、资费假设、图片资产与学术论文的真实来源及使用边界。

---

## 一、重庆地标参考 SKU 库（`backend/data/chongqing_skus_seed.csv`，n = 20）

- **数据性质**：基于重庆市区域公用品牌「巴味渝珍」公开名录、国家地理标志产品/证明商标及地方标准信息整理的 **公开价格带构造样本（非京东后台实时爬虫数据）**。
- **涉及主要标准与地标依据**：
  - 奉节脐橙：`DB50/T 770`《地理标志产品 奉节脐橙》、中欧地理标志协定第二批保护名录
  - 江津九叶青花椒：`DB50/T 1072—2020`《地理标志产品 江津花椒》、中欧地理标志协定第二批保护名录
  - 涪陵榨菜：`GB/T 20110`《地理标志产品 涪陵榨菜》、国家级非物质文化遗产
  - 城口老腊肉：国家地理标志证明商标、重庆市级非物质文化遗产
  - 巫山脆李：国家地理标志证明商标、「巴味渝珍」重点品类
  - 忠县爱媛果冻橙、合川桃片、武隆羊角豆干：国家地理标志 / 重庆市级非物质文化遗产
  - 重庆火锅底料、重庆小面：参考地方食品安全标准（`DBS50/022`、`DBS50/030`）及行业常见规格
- **可扩展性**：开发者可通过 `backend/scripts/import_real_data.py` 导入自行采集的合法公开 CSV 覆盖或扩充 SQLite 数据库（已内置必填列、正数价格/克重校验与单斤均价自动补全）。

---

## 二、差评离线评测集（`n = 24` 与 `n = 40`）

- 文件：`backend/data/eval_reviews_seed.jsonl`（核心回归种子集，24 条）与 `backend/data/eval_reviews_extended.jsonl`（复杂口语与复合边界泛化集，40 条）。
- **来源标记**：全部记录均显式标注 `"source": "synthetic_fault_pattern_v1"`。
- **构造方式**：基于生鲜农特产与重庆食品行业常见公开售后痛点（物流压损/漏油、克重品相/烟灰误判、辣度/食用引导、客服/礼赠开票）编写的 **脱敏合成样本**，**不包含任何真实买家账号、订单号或个人隐私评论**。
- **边界说明**：当前评测用于验证 `backend/app/review_engine.py` 加权领域词典相对浅层关键词基线的分类提升；正式试点后应使用授权脱敏的真实商户订单反馈持续迭代校准。

---

## 三、京东开放平台资费口径与 2026「春晓计划」

系统在 `src/utils/pricing.ts` 中提供了 **4 档可切换平台费率预设**，而非写死单一数字：

| 预设档位 | 费率 | 政策依据与说明 |
| :--- | ---: | :--- |
| **春晓满返期** | `0.6%` | 依据京东开放平台 POP 常规 `0.6%` 交易服务费；2026「春晓计划」大商超新商月销达 5千/1万/2万/3万元享 `30% / 50% / 70% / 100%` 阶梯佣金返还（达标期仅计交易服务费） |
| **生鲜常规** | `3.6%` | 京东 POP 生鲜/水果常规约 `3%` 运营支持服务费 + `0.6%` 交易服务费 |
| **食品常规** | `5.6%` | 京东 POP 食品/调味常规约 `5%` 运营支持服务费 + `0.6%` 交易服务费 |
| **综合预留（默认）** | `8.0%` | 在基础平台扣点与交易服务费之上，保守预留了基础促销优惠券/售后折让缓冲，避免新店算账过于乐观 |

> 实际精确扣点请以京东**京麦商家后台 → 店铺管理 → 类目管理**中的最新末级类目资费规则为准。

---

## 四、传统代运营报价与 ROI 测算假设

- **传统代运营区间**：`¥8,000–15,000 / 月`（测算取中值 `¥12,000 / 月`）为公开电商代运营基础套餐行业参考区间。
- **单店模拟算账**：示例假设 `800 单/月 × 客单价 ¥49 = 月销 ¥39,200`，仅用于展示商业模式弹性计算（前端交互式滑块支持任意重算），**不代表承诺成交额**。

---

## 五、示例图片资产（`public/products/`）

仓库已移除早期原型中未使用的 AI 生成影棚图（`*-studio.png` / `*-raw.png`），替换为 4 张真实摄影照片（总计 **918 KB**），均源自 **Wikimedia Commons** 开源共享图库（CC 许可），仅用于界面排版演示：

- `real_orange_orchard.jpg`（145.0 KB）：柑橘枝头果实实拍
- `real_hotpot.jpg`（384.2 KB）：川渝红汤火锅实拍
- `real_noodles.jpg`（176.9 KB）：重庆麻辣小面实拍
- `real_cured_meat.jpg`（212.0 KB）：传统烟熏腊肉实拍

实际商家上架时可在「主图与详情」页面点击 **「上传本地实拍真图」** 替换为自有产地照片（前端校验图片类型与 ≤ 8 MB）。

---

## 六、对标学术论文（已核实 arXiv 编号）

1. **LLP** — Hairu Wang, Sheng You, Qingheng Zhang et al., *LLP: LLM-Based Product Pricing in E-commerce* (ACL / EMNLP Industry Track, Alibaba Xianyu), [arXiv:2510.09347](https://arxiv.org/abs/2510.09347)
2. **LMAgent** — *LMAgent: A Large-scale Multimodal Agents Society for Multi-user Simulation*, [arXiv:2412.09237](https://arxiv.org/abs/2412.09237)
3. **OptAgent** — Divij Handa, David Blincoe, Orson Adams, Yinlin Fu, *OptAgent: Optimizing Query Rewriting for E-commerce via Multi-Agent Simulation* (ASU & Etsy), [arXiv:2510.03771](https://arxiv.org/abs/2510.03771) *(注：已修正早期草稿误标的 `2511`)*
4. **Agentic Share-of-Search** — Spandan Ghose Chowdhury, *Agentic Share-of-Search: A Multi-Agent AI System for Competitive Decision-Making in LLM-Mediated E-Commerce*, [arXiv:2609.11190](https://arxiv.org/abs/2609.11190)
5. **AgenticGEO** — Yuan et al., *AgenticGEO: A Self-Evolving Agentic System for Generative Engine Optimization*, [arXiv:2603.20213](https://arxiv.org/abs/2603.20213)
