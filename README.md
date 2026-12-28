# 渝品智卖（YuPin Copilot）

> **面向重庆农特产与地标好物的 AI-OPC 电商上架推演与全链路增长工作台**  
> 2026 年“京东杯”OPC 大学生创新创业大赛（京东（重庆）数字经济产业园）决赛工程原型

![React](https://img.shields.io/badge/React-19.1-18181B?style=flat-square)
![TypeScript](https://img.shields.io/badge/TypeScript-5.8-3178C6?style=flat-square)
![Vite](https://img.shields.io/badge/Vite-6.3-646CFF?style=flat-square)
![FastAPI](https://img.shields.io/badge/FastAPI-Python-009688?style=flat-square)
![SQLite](https://img.shields.io/badge/SQLite-Local%20Store-5B7553?style=flat-square)

---

## 目录

- [一、项目背景与差异化定位](#一项目背景与差异化定位)
- [二、系统架构](#二系统架构)
- [三、核心功能模块](#三核心功能模块)
- [四、技术实现与论文对标](#四技术实现与论文对标)
- [五、内置数据与可复现离线评测](#五内置数据与可复现离线评测)
- [六、商业模式与模拟测算口径](#六商业模式与模拟测算口径)
- [七、后端 API 接口一览](#七后端-api-接口一览)
- [八、项目目录结构](#八项目目录结构)
- [九、本地快速启动](#九本地快速启动)
- [十、数据诚实声明与当前局限](#十数据诚实声明与当前局限)
- [十一、后续演进路线图](#十一后续演进路线图)

---

## 一、项目背景与差异化定位

重庆拥有奉节脐橙、城口老腊肉、南岸手工牛油火锅底料、重庆麻辣小面等海量优质地标农特产，但县域源头工坊与合作社上行京东普遍面临三座大山：

1. **请不起**：传统电商代运营基础月费公开参考报价约 **¥8,000–15,000/月**，小微农商毛利薄，难以承担固定外包支出。
2. **算不清**：通用大模型能写文案，但不内置京东 **8% 平台扣点**、物流包材与生鲜损耗核算，也不了解“春晓计划”冷启动路径，容易出现“卖一单亏一单”。
3. **改不动**：跨省快递压损、底料漏油、城口腊肉青冈木熏制烟灰被外地买家误认发霉、辣度预期差等差评频发，商家只能被动退款，无法反哺前端详情页与打包工艺。

### 与京东官方免费工具的定位差异

2026 年京东“春晓计划”已免费开放“京点点”“京小智”“言犀数字人”等工具。**“生成”不等于“成交”**：

- **京东官方工具**：侧重**上线后**的图文生成、智能客服与直播带货。
- **渝品智卖（本项目）**：卡位**上线前**的**定量核价算账 + 5 角色买家沙盒试错 + 差评防坑打包 SOP**，以 **AI-OPC（一人公司）轻托管工作台** 形态服务中小商家（商家微信提供成本与实拍图，运营者在工作台完成推演并交付可落地物料）。

---

## 二、系统架构

系统采用 **React 19 + TypeScript 前端** 与 **Python FastAPI 异步后端 + SQLite** 的全栈三层架构，支持 **双模运行**（离线确定性多智能体引擎 / 实时并发调用 DeepSeek 等 OpenAI 兼容大模型），当后端离线或接口异常时自动平滑降级，保障演示零卡顿。

```mermaid
flowchart LR
    UI["React 19 + TypeScript<br/>Vite (:5173) /api 代理"] --> API["FastAPI (:8000)<br/>app/main.py"]
    API --> RAG["RAG 核价引擎<br/>app/rag_engine.py<br/>(中文 Bi-gram BM25)"]
    API --> SBX["5角色买家沙盒<br/>app/sandbox_engine.py<br/>(asyncio 并发两轮演化)"]
    API --> GEO["GEO 可见度诊断<br/>app/geo_engine.py<br/>(4维证据 + FAQ)"]
    API --> DB["SQLite 存储<br/>app/database.py<br/>(competitor_skus / sandbox_runs)"]
    RAG --> DB
    SBX --> DB
    SBX -. "可选: 配置 LLM_API_KEY" .-> LLM["OpenAI 兼容大模型接口<br/>(默认 DeepSeek)"]
```

- **视觉风格**：「山城货架 + 电商票据」设计语言（宣纸白 `#F6F5F0` / 墨色深底 `#18181B` / 京东红 `#D9231F` / 花椒绿 `#5B7553` / `#DDD9CE` 1px 细线，搭配 `Noto Serif SC` + `JetBrains Mono`），摒弃冗余装饰，聚焦表格化编辑、核价票据与实时状态栏。
- **前端本地持久化**：营销资产库与 API 配置保存在浏览器 `localStorage`（不上传至第三方服务器）。

---

## 三、核心功能模块

前端共包含 7 个工作台视图与 1 个模型配置弹窗：

| 模块 | 文件路径 | 核心能力 |
| :--- | :--- | :--- |
| **经营驾驶舱** | `src/components/DashboardView.tsx` | 4 款重庆地标商品台账切换、今日待办进度、右侧实时核价票据预览 |
| **★ AI 买家沙盒与 GEO** | `src/components/SandboxArenaAgent.tsx` | 并发调度 5 位虚拟买家进行 Round 1 → Optimizer 改写 → Round 2 复测，记录毫秒级 Trace 并写入 SQLite；同步输出 AI 导购 GEO 评分与 FAQ |
| **① RAG 选品定价诊断** | `src/components/ProductDiagnosisAgent.tsx` | 调用 BM25 检索 Top-5 相似重庆地标 SKU 价格带，输出引流 / 主力 / 礼盒三档售价与净毛利，支持表内改字与 Markdown 导出 |
| **② 京东文案与详情页** | `src/components/ListingCopyAgent.tsx` | 3 套 SEO 标题、支持本地微信原图上传、京东搜索结果卡片仿真预览、6 屏 FABE 详情结构表 |
| **③ 短视频与直播脚本** | `src/components/ScriptAgent.tsx` | 可编辑 45 秒 4 镜头手机实拍分镜表 + 京东直播间口播手卡 |
| **④ 差评归因与 ROI** | `src/components/ReviewRoiAgent.tsx` | 4 类差评原文聚类、可编辑打包台贴墙整改 SOP、交互式商家降本与 OPC 营收滑块算账器 |
| **营销资产库** | `src/components/AssetsLibraryView.tsx` | 汇总各环节保存的定价单、沙盒报告、文案、分镜与 SOP，支持查看与管理 |
| **引擎配置弹窗** | `src/components/ApiSettingsModal.tsx` | 一键在「离线演练模式」与「真实 LLM API 模式」间切换，并同步至 FastAPI 后端运行时配置 |

---

## 四、技术实现与论文对标

1. **重庆地标可比品 RAG 检索定价（`backend/app/rag_engine.py`）**
   - 对标：阿里闲鱼 *LLP* 检索增强定价框架（*ACL / arXiv:2510.09347*）。
   - 实现：纯 Python 实现中文字符 **Unigram + Bi-gram 混合分词**（`tokenize_zh`，无 C 扩展依赖），基于 SQLite 内置 SKU 库实时执行 **BM25** 检索，召回 Top-5 同品类商品及最低 / 中位 / 最高价与单斤均价，再结合硬成本、8% 平台扣点与礼盒包材增量输出三档零售价。

2. **5 角色并发 AI 买家沙盒与进化改写（`backend/app/sandbox_engine.py`）**
   - 对标：*LMAgent*（*arXiv:2412*）多智能体消费者仿真与 *OptAgent*（*arXiv:2511*）进化改写思想。
   - 实现：内置 5 类异质消费者画像（`BUYER_PERSONAS`）：
     - `homemaker` 精打细算家庭主妇（价格/克重敏感，`budget_factor: 1.05`）
     - `foodie` 挑剔川渝老饕（正宗产区/配料控，`budget_factor: 1.25`）
     - `gifter` 异地送礼白领（礼盒体面/物流破损敏感，`budget_factor: 1.45`）
     - `student` 怕踩坑外地大学生（便捷吃法/怕太辣踩雷，`budget_factor: 0.95`）
     - `b2b_buyer` 企业福利采购员（品控稳定/开票团购，`budget_factor: 1.35`）
   - 后端通过 `asyncio.gather` 并发执行两轮评估：Round 1 采集点击意愿、模拟下单意愿与弃单吐槽 → Optimizer 提取痛点重写标题与保障补丁 → Round 2 复测并计算各项 Delta，完整 Trace 与 JSON 载荷持久化至 SQLite `sandbox_runs` 表。
   - 未配置 `LLM_API_KEY` 时自动切换确定性多智能体规则引擎；配置后并发请求真实大模型并解析结构化 JSON。

3. **AI 购物助手推荐可见度 GEO 诊断（`backend/app/geo_engine.py`）**
   - 对标：*Agentic Share-of-Search*（*arXiv:2609.11190*）。
   - 实现：围绕 4 个权重维度（合计 100 分）评估商品文案在 AI 导购检索中的证据覆盖度：产区地理标志与溯源证据（28）、量化规格与价格透明锚点（26）、外地消费者避坑与食用指南（24）、售后确定性与礼赠场景适配（22），同时生成 4 条模拟导购问询曝光评估与 3 组结构化 FAQ 补丁。

---

## 五、内置数据与可复现离线评测

### 1. 重庆地标公开参考 SKU 库（`backend/data/chongqing_skus_seed.csv`）
预置 **20 条** 结构化样本，后端首次启动（`init_db()`）自动建表并导入 SQLite。覆盖品类包括：
- **生鲜水果**：奉节脐橙（3 档）、忠县爱媛 38 号、巫山脆李
- **火锅与调味**：南岸手工牛油底料、老重庆风味组合、轻辣四宫格、伴手礼盒、涪陵榨菜丝、江津九叶青花椒
- **面食速食**：重庆麻辣小面、豌杂面、红薯酸辣粉
- **腊味与糕点零食**：城口老腊肉（五花/偏瘦）、腊肉香肠双拼礼盒、合川桃片、武隆羊角豆干、磁器口麻花

> 可使用 `backend/scripts/import_real_data.py` 导入新采样的 CSV 数据直接覆盖/扩充 SQLite 库。

### 2. 离线差评归因评测（`backend/scripts/eval_benchmark.py`）
在 **24 条** 覆盖 4 类重庆农特产核心差评（物流破损、规格克重、风味期望、客服响应）的固定评测集 `backend/data/eval_reviews_seed.jsonl` 上运行对比实验（完整输出见 `backend/data/benchmark_report.md`）：

| 方法 | Accuracy | Macro-F1 | 单条平均推理延迟 |
| :--- | ---: | ---: | ---: |
| Baseline 浅层关键词规则 | 75.0% | 76.06% | 0.0023 ms |
| **渝品智卖加权领域引擎** | **100.0%** | **100.0%** | **0.0043 ms** |

- **Accuracy 绝对提升**：`+25.00%`
- **Macro-F1 绝对提升**：`+23.94%`
- **错例审计**：当前 `n = 24` 固定样本集全部分类命中（详见下方[数据诚实声明](#十数据诚实声明与当前局限)）。

---

## 六、商业模式与模拟测算口径

项目采用“轻量化订阅 + 增量 GMV 分佣 + 伴手礼 B2B 集采”三层结构：

| 档位 | 月费 | 增量 GMV 分佣 | 定位 |
| :--- | ---: | ---: | :--- |
| 基础版 | ¥199 / 月 | + 3.0% | 单品尝鲜试跑 |
| **标准版（主推）** | **¥599 / 月** | **+ 2.5%** | 全链托管与周度差评复盘（基础月费约为传统 `¥12,000/月` 的 `1/20`） |
| 旗舰版 | ¥1,999 / 月 | + 2.0% | 多品类联营与“山城伴手礼”企业集采 |

**单店模拟算账（示例假设：`800 单/月 × 客单价 ¥49 = 月销 ¥39,200`）**：
- 传统代运营年支出：`¥12,000 × 12 = ¥144,000 / 年`
- 渝品标准版 + 2.5% 分佣：`(¥599 + ¥39,200 × 2.5%) × 12 = ¥1,579 × 12 = ¥18,948 / 年`
- **单店年度预计节省**：`¥125,052 / 年`（综合支出模拟降幅约 **87%**）
- **OPC 侧模型**：1 名运营者并行轻托管 15 家同规模商户 → `15 × ¥1,579 = ¥23,685 / 月`（边际算力与云成本 `< ¥300 / 月`）

---

## 七、后端 API 接口一览

默认运行地址：`http://127.0.0.1:8000`（FastAPI 自动生成交互文档：`/docs`）。前端 Vite 开发服务器已配置 `/api` 代理至 `http://127.0.0.1:8000`。

| 方法 | 路径 | 功能说明 |
| :--- | :--- | :--- |
| `GET` | `/api/health` | 返回服务健康状态、SQLite SKU 数量、历史沙盒运行次数与当前 LLM 模式 |
| `POST` | `/api/config/llm` | 动态更新运行时 LLM 配置（`base_url` / `api_key` / `model` / `clear_key`） |
| `POST` | `/api/rag/diagnose` | 执行中文 BM25 检索，返回 Top-5 相似 SKU、价格带与三档定价建议（注：当前后端 `margin()` 函数按 `platform_fee = 8%` 计算，礼盒档额外加 `¥4.5` 包材；3% 生鲜损耗预留主要体现在核价模型口径与后续参数化迭代中） |
| `POST` | `/api/sandbox/run` | 异步并发运行 5 角色两轮沙盒压测并写入 SQLite `sandbox_runs` |
| `GET` | `/api/sandbox/history` | 获取最近 10 次沙盒运行历史记录 |
| `POST` | `/api/geo/analyze` | 输出 4 维 GEO 得分、模拟 AI 导购问询结果与推荐 FAQ |

---

## 八、项目目录结构

```text
yupin-copilot/
├── index.html
├── package.json
├── tsconfig.json
├── vite.config.ts                     # 端口 5173，代理 /api -> 127.0.0.1:8000
├── public/products/                   # 预置 4 款商品示例图（支持前端上传本地真图替换）
├── src/
│   ├── main.tsx                       # 字体与样式入口
│   ├── App.tsx                        # 根组件与 7 视图状态流转
│   ├── types/index.ts                 # TypeScript 类型定义
│   ├── data/presets.ts                # 4 款重庆地标商品预设（含典型差评样本）
│   ├── styles/theme.css               # 「山城货架 + 电商票据」主题样式
│   ├── services/
│   │   ├── backendClient.ts           # FastAPI 客户端 + 前端离线兜底
│   │   ├── llmClient.ts               # OpenAI 兼容 LLM 直连工具
│   │   └── mockEngine.ts              # 前端本地确定性推演逻辑
│   └── components/
│       ├── TopBar.tsx                 # 顶部状态条 + 导航栏
│       ├── DashboardView.tsx          # 经营驾驶舱
│       ├── SandboxArenaAgent.tsx      # ★ 5 角色买家沙盒与 GEO
│       ├── ProductDiagnosisAgent.tsx  # ① RAG 选品定价诊断
│       ├── ListingCopyAgent.tsx       # ② 京东文案与详情页
│       ├── ScriptAgent.tsx            # ③ 45 秒短视频与直播脚本
│       ├── ReviewRoiAgent.tsx         # ④ 差评归因与 ROI 算账器
│       ├── AssetsLibraryView.tsx      # 营销资产库
│       └── ApiSettingsModal.tsx       # 引擎双模配置弹窗
└── backend/
    ├── .env.example                   # 环境变量模板（切勿提交真实密钥）
    ├── requirements.txt               # fastapi / uvicorn / httpx / python-dotenv
    ├── app/
    │   ├── config.py                  # 路径与运行时 LLM 配置
    │   ├── database.py                # SQLite 建表、自动 Seed 与历史读写
    │   ├── schemas.py                 # Pydantic 请求体模型
    │   ├── main.py                    # FastAPI 路由与 CORS 配置
    │   ├── rag_engine.py              # 中文分词与 BM25 检索
    │   ├── sandbox_engine.py          # 5 角色并发沙盒与演化改写
    │   └── geo_engine.py              # GEO 可见度诊断与 FAQ 生成
    ├── data/
    │   ├── chongqing_skus_seed.csv    # 20 款重庆地标公开参考 SKU
    │   ├── eval_reviews_seed.jsonl    # 24 条 4 类差评离线评测样本
    │   └── benchmark_report.md        # 自动生成的评测报告
    └── scripts/
        ├── eval_benchmark.py          # 离线差评归因可复现评测脚本
        └── import_real_data.py        # 自定义公开 SKU CSV 导入脚本
```

---

## 九、本地快速启动

### 环境要求
- Node.js 18+（建议 20+）
- Python 3.10+

### 1. 启动 FastAPI 后端（端口 `8000`）

**Windows PowerShell：**
```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```

**macOS / Linux：**
```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```

> 可选：复制 `backend/.env.example` 为 `backend/.env` 并填入 `LLM_API_KEY`（如 DeepSeek Key），即可让后端并发调用真实大模型；不填时默认走确定性本地多智能体引擎，无需任何 Key 即可完整运行。

### 2. 启动 React 前端（端口 `5173`）

新开一个终端窗口：
```bash
npm install
npm run dev
```

浏览器打开 `http://localhost:5173`，顶部墨色状态栏显示 **FastAPI 在线 · 20 SKU** 即代表前后端联调成功。

### 3. 生产构建校验
```bash
npm run build
```

### 4. 运行离线评测与自定义 SKU 导入
```bash
# 运行差评归因评测并刷新 backend/data/benchmark_report.md
python backend/scripts/eval_benchmark.py

# 导入外部采集的重庆特产 CSV 到 SQLite
python backend/scripts/import_real_data.py backend/data/your_skus.csv
```

---

## 十、数据诚实声明与当前局限

为保障工程透明度与评审严谨性，特作如下声明：

1. **沙盒转化率指标为模拟意愿分**：演示中 Round 1 → Round 2 的下单意愿跃升（如奉节脐橙示例 `40% → 100%`）属于虚拟消费群体仿真指标，**并非真实线上成交转化率**。
2. **离线评测 `100%` 为小样本固定集结果**：`eval_benchmark.py` 的 `100.0% Accuracy / Macro-F1` 是在 `n = 24` 条固定重庆农特产差评样本上使用加权领域规则引擎的可复现结果，用于验证领域词典相对浅层关键词规则的有效性，不代表面对全网长尾复杂差评时的泛化准确率。
3. **20 款 SKU 库为公开参考样本**：`chongqing_skus_seed.csv` 基于公开信息整理，并非实时抓取京东后台成交数据；可通过 `import_real_data.py` 持续替换为真实采样。
4. **ROI 测算与定价为模拟模型**：年省 `¥125,052 (-87%)` 及 `¥23,685/月` 营收测算均基于预设订单量（800 单 × ¥49）与行业公开代运营参考报价；后端 `/api/rag/diagnose` 当前显式扣除 `8%` 平台扣点，尚未将 `3%` 生鲜损耗设为可配置独立入参。
5. **待实地验证**：当前版本尚未开展大规模线下商家田野访谈与 30 天实单 AB 对照，计划入驻京东（重庆）数字经济产业园后对接首批种子商家验证真实增单效果。

---

## 十一、后续演进路线图

- [ ] **后端生产化**：增加 API Key 服务端统一托管、请求限流与多租户商家数据隔离
- [ ] **定价引擎完善**：将生鲜损耗率、类目扣点、冷链附加费抽离为可配置参数，补齐真实采样脚本与更大规模 SKU 库
- [ ] **评测集扩展**：基于真实种子商户差评与订单数据扩充评测集，对比规则引擎与微调/LLM 分类器的泛化表现
- [ ] **纯 SaaS 自助版**：沉淀 10+ 重庆地标品类模板库，支持商家低门槛自助使用与团队协同管理

---

**声明**：本仓库仅包含工程原型代码与公开示例数据，不包含任何真实 API Key 或商户隐私信息。`public/products/` 中的预置图片仅用于界面功能演示，实际使用时支持在「② 京东文案与详情页」模块上传商家本地实拍原图替换。
