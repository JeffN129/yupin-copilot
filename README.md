# 渝品智卖（YuPin Copilot）

> **面向重庆农特产与地标好物的 AI-OPC 电商上架推演与全链路增长工作台**  
> 2026 年“京东杯”OPC 大学生创新创业大赛（京东（重庆）数字经济产业园）决赛工程原型

[![CI](https://github.com/JeffN129/yupin-copilot/actions/workflows/ci.yml/badge.svg)](https://github.com/JeffN129/yupin-copilot/actions/workflows/ci.yml)
![React](https://img.shields.io/badge/React-19.1-18181B?style=flat-square)
![TypeScript](https://img.shields.io/badge/TypeScript-5.8-3178C6?style=flat-square)
![Vite](https://img.shields.io/badge/Vite-6.4-646CFF?style=flat-square)
![FastAPI](https://img.shields.io/badge/FastAPI-Python-009688?style=flat-square)
![SQLite](https://img.shields.io/badge/SQLite-WAL%20Store-5B7553?style=flat-square)

---

## 目录

- [一、项目背景与差异化定位](#一项目背景与差异化定位)
- [二、系统架构](#二系统架构)
- [三、核心功能模块](#三核心功能模块)
- [四、技术实现与学术论文对标](#四技术实现与学术论文对标)
- [五、安全架构与防护机制](#五安全架构与防护机制)
- [六、数据来源、资费口径与可复现评测](#六数据来源资费口径与可复现评测)
- [七、商业模式与模拟测算口径](#七商业模式与模拟测算口径)
- [八、后端 API 接口一览](#八后端-api-接口一览)
- [九、项目目录结构](#九项目目录结构)
- [十、本地快速启动与测试](#十本地快速启动与测试)
- [十一、数据诚实声明与当前局限](#十一数据诚实声明与当前局限)
- [十二、后续演进路线图](#十二后续演进路线图)

---

## 一、项目背景与差异化定位

重庆拥有奉节脐橙、城口老腊肉、南岸手工牛油火锅底料、重庆麻辣小面等海量优质地标农特产，但县域源头工坊与合作社上行京东普遍面临三座大山：

1. **请不起**：传统电商代运营基础月费公开参考报价约 **¥8,000–15,000/月**，小微农商毛利薄，难以承担固定外包支出。
2. **算不清**：通用大模型能写文案，但不内置京东类目服务费、2026「春晓计划」阶梯返佣、物流包材与生鲜损耗核算，容易出现“卖一单亏一单”。
3. **改不动**：跨省快递压损、底料漏油、城口腊肉青冈木熏制烟灰被外地买家误认发霉、辣度预期差等差评频发，商家只能被动退款，无法反哺前端详情页与打包工艺。

### 与京东官方免费工具的定位差异

2026 年京东“春晓计划”已免费开放“京点点”“京小智”“言犀数字人”等工具。**“生成”不等于“成交”**：

- **京东官方工具**：侧重**上线后**的图文生成、智能客服与直播带货。
- **渝品智卖（本项目）**：卡位**上线前**的**定量核价算账 + 5 角色买家沙盒试错 + 差评防坑打包 SOP**，以 **AI-OPC（一人公司）轻托管工作台** 形态服务中小商家（商家微信提供成本与实拍图，运营者在工作台完成推演并交付可落地物料）。

---

## 二、系统架构

系统采用 **React 19 + TypeScript 前端** 与 **Python FastAPI 异步后端 + SQLite (WAL)** 的全栈三层架构，支持 **双模运行**（确定性多智能体引擎 / 经由服务端代理并发调用 DeepSeek 等 OpenAI 兼容大模型），当后端离线或接口异常时自动平滑降级。

```mermaid
flowchart LR
    UI["React 19 + TypeScript<br/>Vite (:5173) /api 代理"] --> API["FastAPI (:8000)<br/>app/main.py"]
    API --> RAG["RAG 核价引擎<br/>app/rag_engine.py<br/>(混排分词 + BM25)"]
    API --> SBX["5角色买家沙盒<br/>app/sandbox_engine.py<br/>(asyncio 并发 + 逐角色降级)"]
    API --> GEO["GEO 可见度诊断<br/>app/geo_engine.py<br/>(4维证据 + FAQ)"]
    API --> REV["差评归因引擎<br/>app/review_engine.py<br/>(加权领域词典·单一事实源)"]
    API --> DB["SQLite WAL 存储<br/>app/database.py<br/>(competitor_skus / sandbox_runs)"]
    RAG --> DB
    SBX --> DB
    API -. "SSRF校验 + 域名绑定代理" .-> LLM["OpenAI 兼容大模型接口<br/>(默认 DeepSeek)"]
    SBX -. "共享 AsyncClient" .-> LLM
```

- **视觉风格**：「山城货架 + 电商票据」设计语言（宣纸白 `#F6F5F0` / 墨色深底 `#18181B` / 京东红 `#D9231F` / 花椒绿 `#5B7553` / `#DDD9CE` 1px 细线，搭配 `Noto Serif SC` + `JetBrains Mono`），零圆角卡片、零冗余装饰。
- **前端轻量持久化**：商品列表与交付档案保存在 `localStorage`；可选的浏览器会话级 API Key 仅存当前标签页 `sessionStorage`（关闭标签页即销毁）。

---

## 三、核心功能模块

前端共包含 7 个工作台视图与 1 个双模引擎配置弹窗：

| 模块 | 文件路径 | 核心能力 |
| :--- | :--- | :--- |
| **经营驾驶舱** | `src/components/DashboardView.tsx` | 4 款重庆地标商品台账切换、支持 **`+ 新建商品`** / 单条删除自建商品 / 重置样本、今日待办进度、右侧实时核价票据 |
| **★ AI 买家沙盒与 GEO** | `src/components/SandboxArenaAgent.tsx` | 并发调度 5 位虚拟买家执行 Round 1 → 去重 Optimizer → Round 2 复测；展示**四步耗时 Trace** 与 **SQLite 最近试测历史**；支持一键**采纳修订标题与卖点流转至详情页**；同步输出 GEO 评分与 FAQ |
| **① RAG 选品定价诊断** | `src/components/ProductDiagnosisAgent.tsx` | BM25 检索 Top-5 相似 SKU，支持**平台综合费率 4 档京东预设**（`0.6% / 3.6% / 5.6% / 8.0%`）与损耗率实时重算；礼盒档自动计入 `+¥4.5` 包材；支持**展开查看全部 20 款地标库与来源** |
| **② 京东文案与详情页** | `src/components/ListingCopyAgent.tsx` | 自动置顶沙盒采纳标题、3 套 SEO 标题、公开 CC 实拍示例图与**本地微信原图上传（类型与 ≤8MB 校验）**、京东搜索卡仿真预览、6 屏 FABE 详情表 |
| **③ 短视频与直播脚本** | `src/components/ScriptAgent.tsx` | 可编辑 45 秒 4 镜头手机实拍分镜表 + 京东直播间口播手卡 |
| **④ 差评归因与 ROI** | `src/components/ReviewRoiAgent.tsx` | 离线模式直连后端 `/api/review/analyze` 同源加权领域引擎（每条评论唯一主类归因，百分比和精确为 100%），含打包台贴墙整改 SOP 与交互式 ROI 算账器 |
| **营销资产库** | `src/components/AssetsLibraryView.tsx` | 汇总保存的定价单、沙盒报告、文案、分镜与 SOP，支持预览、单份导出、**一键合并导出全套交付包 (`.md`)** 及清空档案 |
| **引擎配置弹窗** | `src/components/ApiSettingsModal.tsx` | 离线演练 / 实时 API 双模切换、每次打开自动重置脏状态、`Escape` 关闭、支持留空 Key 直接复用服务端 `.env` 密钥 |

---

## 四、技术实现与学术论文对标

1. **重庆地标可比品 RAG 检索定价（`backend/app/rag_engine.py`）**
   - 对标：Hairu Wang et al., *LLP: LLM-Based Product Pricing in E-commerce* (ACL / EMNLP Industry Track, Alibaba Xianyu, [arXiv:2510.09347](https://arxiv.org/abs/2510.09347))。
   - 实现：保留 `500g` / `80mm` 等英文数字整词并对中文做去停用字 Unigram + Bi-gram 混合分词，执行 BM25 检索；采用“绝对分饱和度 + 相对比例”校准相似度，零命中时显式降级至同类目参考并附低置信度警告。

2. **5 角色并发 AI 买家沙盒与进化改写（`backend/app/sandbox_engine.py`）**
   - 对标：*LMAgent: A Large-scale Multimodal Agents Society for Multi-user Simulation* ([arXiv:2412.09237](https://arxiv.org/abs/2412.09237)) 与 Divij Handa et al., *OptAgent: Optimizing Query Rewriting for E-commerce via Multi-Agent Simulation* (ASU & Etsy, [arXiv:2510.03771](https://arxiv.org/abs/2510.03771))。
   - 实现：内置 5 类异质买家画像（主妇 / 老饕 / 送礼白领 / 大学生 / 企业采购员，`budget_factor: 0.95–1.45`）。并发调用大模型时共享单一 `httpx.AsyncClient(follow_redirects=False)`，支持**逐角色降级**（`live_llm` / `hybrid_llm` / `local_multi_agent`）；本地进化改写采用去重按需补丁注入，防止二次压测重复堆砌。

3. **AI 购物助手推荐可见度 GEO 诊断（`backend/app/geo_engine.py`）**
   - 对标：Spandan Ghose Chowdhury, *Agentic Share-of-Search* ([arXiv:2609.11190](https://arxiv.org/abs/2609.11190)) 与 Yuan et al., *AgenticGEO* ([arXiv:2603.20213](https://arxiv.org/abs/2603.20213))。
   - 实现：围绕 4 个权重维度（`28 / 26 / 24 / 22`，满分 100）评估商品信息在 AI 导购检索中的证据覆盖度，输出 4 条模拟导购问询与 3 组结构化 FAQ 补丁。

4. **同源加权差评归因引擎（`backend/app/review_engine.py`）**
   - 线下评测脚本 `eval_benchmark.py` 与线上 `POST /api/review/analyze` 共享同一套加权领域词典，彻底消除“评测与线上脱节”及“多类重复计数”问题。

---

## 五、安全架构与防护机制

- **SSRF 防护（`validate_llm_base_url`）**：强制校验 `https://` 协议、拒绝内嵌用户名密码，拦截 `169.254.0.0/16` 云元数据、私有/回环/保留 IP 及 `.local`/`.internal` 域名（本地调试需显式设置环境变量 `ALLOW_LOCAL_LLM_HTTP=1`）；所有代理请求禁用重定向（`follow_redirects=False`）。
- **服务端 `.env` 密钥域名强绑定**：前端启动时绝不发送 `clear_key`，切入 `demo` 模式不会抹除服务端 `env_api_key`；未提供新会话 Key 时，服务端 `env_api_key` 强制绑定不可被 HTTP 修改的 `env_base_url`，防止任意改写地址窃取密钥。
- **前端密钥隔离**：`localStorage` 仅存非敏感元数据，`apiKey` 仅存入 `sessionStorage`；大模型请求优先经由 `/api/llm/complete` 与 `/api/llm/test` 服务端代理，减少跨域与密钥暴露。
- **CORS、令牌与输入边界**：默认收紧 CORS 至本地开发/预览端口并关闭 `allow_credentials`；支持通过环境变量 `ADMIN_TOKEN`（请求头 `X-Admin-Token`）保护配置接口；所有 Pydantic 请求模型均有严格字符串长度与数值上下界校验。
- **SQLite 并发安全**：通过 `@contextmanager` 保证每次查询/写入结束必执行 `conn.close()`，启用 `WAL` 日志模式与 `busy_timeout=5000`。

---

## 六、数据来源、资费口径与可复现评测

完整溯源说明请参阅 **[backend/data/DATA_SOURCES.md](backend/data/DATA_SOURCES.md)**（含地标标准号、京东资费政策、Wikimedia CC 实拍图说明与 5 篇论文链接）。

### 1. 20 款重庆地标参考 SKU 库（`chongqing_skus_seed.csv`）
基于「巴味渝珍」名录、国家地理标志（如奉节脐橙 `DB50/T 770`、江津花椒 `DB50/T 1072—2020`、涪陵榨菜 `GB/T 20110`）及重庆地方标准整理的公开价格带构造样本。`load_csv_into_db` 已内置必填列校验、正数价格/克重校验与单斤均价自动补全。

### 2. 双评测集可复现差评归因评测（`backend/scripts/eval_benchmark.py`）
所有评测样本均显式标记 `"source": "synthetic_fault_pattern_v1"`（脱敏合成样本，不含任何真实买家隐私）：

| 评测集 | 方法 | Accuracy | Macro-F1 | 单条平均延迟 |
| :--- | :--- | ---: | ---: | ---: |
| 核心回归种子集 (`eval_reviews_seed.jsonl`, n=24) | Baseline 浅层规则 | 75.0% | 76.06% | 0.0023 ms |
| 核心回归种子集 (`eval_reviews_seed.jsonl`, n=24) | **渝品加权领域引擎** | **100.0%** (`+25.00%`) | **100.0%** (`+23.94%`) | 0.0050 ms |
| 复杂口语泛化集 (`eval_reviews_extended.jsonl`, n=40) | Baseline 浅层规则 | 60.0% | 58.83% | 0.0017 ms |
| 复杂口语泛化集 (`eval_reviews_extended.jsonl`, n=40) | **渝品加权领域引擎** | **97.5%** (`+37.50%`) | **97.49%** (`+38.66%`) | 0.0044 ms |

- 扩展集错例审计（1/40）：`[E14]` *“果子青得咬不动，而且酸得倒牙，吃了一颗就不想碰了。”* 被判为「风味辣度与食用引导缺失」（真实标签为「规格克重与品相预期差」），如实反映了纯词典模型在成熟度/口感语义交叉句上的边界。

---

## 七、商业模式与模拟测算口径

| 档位 | 月费 | 增量 GMV 分佣 | 定位 |
| :--- | ---: | ---: | :--- |
| 基础版 | ¥199 / 月 | + 3.0% | 单品尝鲜试跑 |
| **标准版（主推）** | **¥599 / 月** | **+ 2.5%** | 全链托管与周度差评复盘（基础月费约为传统 `¥12,000/月` 的 `1/20`） |
| 旗舰版 | ¥1,999 / 月 | + 2.0% | 多品类联营与“山城伴手礼”企业集采 |

- **单店模拟算账（示例假设：`800 单/月 × 客单价 ¥49 = 月销 ¥39,200`）**：
  - 传统代运营年支出：`¥12,000 × 12 = ¥144,000 / 年`
  - 渝品标准版 + 2.5% 分佣：`(¥599 + ¥39,200 × 2.5%) × 12 = ¥18,948 / 年`
  - **单店年度预计节省**：`¥125,052 / 年`（综合支出模拟降幅约 **87%**）
  - **OPC 侧模型**：1 名运营者并行轻托管 15 家同规模商户 → `15 × ¥1,579 = ¥23,685 / 月`（边际算力与云成本 `< ¥300 / 月`）

---

## 八、后端 API 接口一览

默认运行地址：`http://127.0.0.1:8000`（交互式 OpenAPI 文档：`/docs`）。

| 方法 | 路径 | 功能说明 |
| :--- | :--- | :--- |
| `GET` | `/api/health` | 返回服务状态、SKU 数量、历史沙盒运行数、LLM 模式与 `has_server_key` |
| `GET` | `/api/skus` | 查询全量或按 `category` 筛选的重庆地标参考 SKU 及来源说明 |
| `POST` | `/api/config/llm` | 更新运行时模式/会话密钥（含 SSRF 校验与可选 `X-Admin-Token` 鉴权） |
| `POST` | `/api/llm/test` | 经由服务端安全代理校验大模型端点连通性 |
| `POST` | `/api/llm/complete` | 经由服务端安全代理转发结构化 JSON 大模型补全请求 |
| `POST` | `/api/rag/diagnose` | BM25 检索 Top-5 SKU 并按可配置 `platform_fee_rate`、`spoilage_rate`、`gift_box_extra_cost` 计算三档售价与净毛利 |
| `POST` | `/api/sandbox/run` | 异步并发运行 5 角色两轮沙盒压测并写入 SQLite `sandbox_runs` |
| `GET` | `/api/sandbox/history` | 返回最近 10 条沙盒持久化运行记录 |
| `POST` | `/api/geo/analyze` | 输出 4 维 GEO 得分、模拟 AI 导购问询结果与结构化 FAQ |
| `POST` | `/api/review/analyze` | 使用 `review_engine.py` 对多行差评进行唯一主类加权归因并产出 SOP |

---

## 九、项目目录结构

```text
yupin-copilot/
├── .github/workflows/ci.yml           # GitHub Actions CI（后端单测/评测 + 前端构建）
├── index.html
├── package.json                       # 已清理未使用依赖
├── vite.config.ts                     # 端口 5173，代理 /api -> 127.0.0.1:8000
├── public/products/                   # 4 张 Wikimedia Commons 实拍示例图（918 KB）
├── src/
│   ├── main.tsx                       # 字体与样式入口
│   ├── App.tsx                        # 根组件、商品持久化与 sessionStorage 密钥隔离
│   ├── types/index.ts                 # TypeScript 类型定义
│   ├── data/presets.ts                # 4 款重庆地标预设商品
│   ├── utils/
│   │   ├── pricing.ts                 # 统一核价公式与 4 档京东费率预设
│   │   └── exportHelpers.ts           # 安全剪贴板复制与 Markdown 导出工具
│   ├── services/                      # backendClient / llmClient / mockEngine
│   └── components/                    # 7 个工作台视图 + ApiSettingsModal
└── backend/
    ├── .env.example
    ├── requirements.txt
    ├── app/
    │   ├── config.py                  # SSRF 校验与密钥域名绑定凭据解析
    │   ├── database.py                # SQLite WAL 上下文管理与 CSV 强校验导入
    │   ├── schemas.py                 # Pydantic 边界校验模型
    │   ├── main.py                    # FastAPI 路由与安全代理
    │   ├── rag_engine.py              # 混排分词、BM25 与饱和度校准
    │   ├── sandbox_engine.py          # 5 角色并发、逐角色降级与去重补丁
    │   ├── geo_engine.py              # GEO 诊断与 FAQ 生成
    │   └── review_engine.py           # 加权差评归因单一事实源
    ├── data/
    │   ├── DATA_SOURCES.md            # 数据来源、资费口径与论文清单
    │   ├── chongqing_skus_seed.csv    # 20 款带标准依据的地标构造样本
    │   ├── eval_reviews_seed.jsonl    # n=24 核心回归集
    │   ├── eval_reviews_extended.jsonl# n=40 复杂口语泛化集
    │   └── benchmark_report.md        # 自动生成的双集评测报告
    ├── scripts/
    │   ├── eval_benchmark.py          # 离线差评归因可复现评测脚本
    │   └── import_real_data.py        # 自定义 SKU CSV 校验导入脚本
    └── tests/
        └── test_api_and_engines.py    # 8 项单元/集成与安全测试
```

---

## 十、本地快速启动与测试

### 1. 启动 FastAPI 后端（端口 `8000`）

```powershell
# Windows PowerShell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```

### 2. 启动 React 前端（端口 `5173`）

```bash
npm install
npm run dev
```

### 3. 运行测试、评测与生产构建

```bash
# 后端单元测试（含 SSRF/密钥隔离/CSV 校验/定价/沙盒去重/差评归因）
cd backend && python -m unittest discover -s tests -v

# 刷新双评测集离线报告
cd backend && python scripts/eval_benchmark.py

# 前端类型检查与生产构建
npm run build
```

---

## 十一、数据诚实声明与当前局限

1. **沙盒转化率指标为模拟意愿分**：演示中 Round 1 → Round 2 的下单意愿跃升（如奉节脐橙 `40% → 100%`）属于虚拟消费群体仿真指标，**并非真实线上成交转化率**。
2. **评测集为脱敏合成样本**：`n = 24` 与 `n = 40` 差评集均标记为 `synthetic_fault_pattern_v1`，用于验证规则引擎有效性，不代表面对全网长尾复杂评论时的泛化上限。
3. **20 款 SKU 库为公开构造样本**：并非实时爬取京东后台数据；可通过 `import_real_data.py` 替换为合法授权采样。
4. **资费与 ROI 均为可调模型**：默认 `8.0%` 费率为保守综合预留上限，用户可在前端直接切换春晓满返 `0.6%` / 生鲜 `3.6%` / 食品 `5.6%`；ROI 测算基于假设单量，不代表承诺收益。
5. **待实地验证**：当前尚未开展大规模线下商家田野访谈与 30 天实单 AB 对照，计划入驻园区后联合首批种子商家完成验证。

---

## 十二、后续演进路线图

- [ ] **多租户生产部署**：接入用户登录鉴权、数据库隔离与接口速率限制
- [ ] **真实试点数据回流**：以授权脱敏的真实订单与售后反馈扩充 SKU 库及评测集，对比规则引擎与微调/LLM 分类器表现
- [ ] **类目资费自动对齐**：支持按京东末级类目与达标返佣周期细化毛利模型
- [ ] **团队协同与纯 SaaS 自助版**：沉淀 10+ 重庆地标品类模板库，支持商家自助操作

---

**声明**：本仓库仅包含工程原型代码、开源 CC 示例图片与公开脱敏构造样本，不包含任何真实 API Key、商户经营数据或个人隐私信息。
