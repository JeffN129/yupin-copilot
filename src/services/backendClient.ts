import {
  ApiConfig,
  BackendHealth,
  CatalogSku,
  GeoAnalyzeResponse,
  ProductInput,
  RagDiagnoseResponse,
  ReviewAnalysisResult,
  SandboxHistoryItem,
  SandboxRunResponse,
} from '../types';
import { getPlatformFeeRate, getSpoilageRate } from '../utils/pricing';
import { runDiagnosisMock, runReviewAnalysisMock } from './mockEngine';

export async function fetchBackendHealth(): Promise<BackendHealth> {
  try {
    const resp = await fetch('/api/health');
    if (!resp.ok) throw new Error('health check failed');
    const data = await resp.json();
    return {
      connected: true,
      sku_count: data.sku_count ?? 0,
      sandbox_run_count: data.sandbox_run_count ?? 0,
      llm_mode: data.llm_mode ?? 'local_multi_agent',
      llm_model: data.llm_model ?? 'deepseek-chat',
      has_server_key: Boolean(data.has_server_key),
      runtime_mode: data.runtime_mode ?? 'auto',
    };
  } catch {
    return {
      connected: false,
      sku_count: 0,
      sandbox_run_count: 0,
      llm_mode: 'frontend_offline',
      llm_model: 'local',
      has_server_key: false,
      runtime_mode: 'demo',
    };
  }
}

export async function syncBackendLlmConfig(
  config: ApiConfig
): Promise<{ ok: boolean; error?: string }> {
  try {
    const resp = await fetch('/api/config/llm', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        mode: config.mode,
        base_url: config.baseUrl,
        api_key: config.mode === 'live' ? config.apiKey : '',
        model: config.model,
        clear_key: false,
      }),
    });
    if (!resp.ok) {
      const err = await resp.json().catch(() => ({}));
      return { ok: false, error: err.detail || `HTTP ${resp.status}` };
    }
    return { ok: true };
  } catch {
    return { ok: false, error: '后端未启动' };
  }
}

export async function requestBackendLlmTest(
  config: ApiConfig
): Promise<{ ok: boolean; message: string } | null> {
  try {
    const resp = await fetch('/api/llm/test', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        base_url: config.baseUrl,
        api_key: config.apiKey,
        model: config.model,
      }),
    });
    if (resp.status === 400) {
      const err = await resp.json().catch(() => ({}));
      return { ok: false, message: `端点校验未通过：${err.detail || '地址非法'}` };
    }
    if (!resp.ok) return null;
    const data = await resp.json();
    return { ok: Boolean(data.ok), message: String(data.message || '') };
  } catch {
    return null;
  }
}

export async function requestBackendLlmComplete<T>(
  systemPrompt: string,
  userPrompt: string,
  temperature = 0.4
): Promise<{ ok: true; data: T } | { ok: false; unavailable: boolean; error: string }> {
  try {
    const resp = await fetch('/api/llm/complete', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        system_prompt: systemPrompt,
        user_prompt: userPrompt,
        temperature,
      }),
    });
    if (resp.ok) {
      const json = (await resp.json()) as { data: T };
      return { ok: true, data: json.data };
    }
    const err = await resp.json().catch(() => ({}));
    return {
      ok: false,
      unavailable: resp.status === 503 || resp.status === 404,
      error: err.detail || `HTTP ${resp.status}`,
    };
  } catch {
    return { ok: false, unavailable: true, error: '后端服务未连接' };
  }
}

export async function requestRagDiagnose(
  product: ProductInput
): Promise<RagDiagnoseResponse> {
  const platformFeeRate = getPlatformFeeRate(product);
  const spoilageRate = getSpoilageRate(product);
  try {
    const resp = await fetch('/api/rag/diagnose', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        product_name: product.name,
        category: product.category,
        origin: product.origin,
        spec: product.spec,
        unit_cost: product.unitCost,
        shipping_cost: product.shippingCost,
        selling_points: product.sellingPoints,
        platform_fee_rate: platformFeeRate,
        spoilage_rate: spoilageRate,
      }),
    });
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    const data = await resp.json();
    return { ...data, source: 'backend' };
  } catch {
    const diag = runDiagnosisMock(product);
    const prices = diag.pricingTiers.map((t) => t.price);
    return {
      comparable_skus: [],
      price_band: {
        min_price: Math.min(...prices),
        median_price: prices[1] ?? prices[0],
        max_price: Math.max(...prices),
        avg_price_per_jin: 0,
      },
      common_negative_warnings: ['后端服务未连接，当前展示本地估算价格带（已含当前平台费率与损耗率）。'],
      cost_params: {
        platform_fee_rate: platformFeeRate,
        spoilage_rate: spoilageRate,
        gift_box_extra_cost: 4.5,
      },
      rag_pricing_tiers: diag.pricingTiers,
      source: 'local_fallback',
    };
  }
}

export async function fetchAllSkus(): Promise<CatalogSku[]> {
  try {
    const resp = await fetch('/api/skus');
    if (!resp.ok) return [];
    const data = await resp.json();
    return Array.isArray(data.skus) ? (data.skus as CatalogSku[]) : [];
  } catch {
    return [];
  }
}

export async function requestReviewAnalyze(
  productName: string,
  reviewsText: string
): Promise<{ data: ReviewAnalysisResult; source: 'backend' | 'local_fallback' }> {
  try {
    const resp = await fetch('/api/review/analyze', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        product_name: productName,
        reviews_text: reviewsText,
      }),
    });
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    const data = (await resp.json()) as ReviewAnalysisResult;
    return { data, source: 'backend' };
  } catch {
    return { data: runReviewAnalysisMock(reviewsText, productName), source: 'local_fallback' };
  }
}

export async function requestSandboxRun(params: {
  product: ProductInput;
  title: string;
  retailPrice: number;
}): Promise<SandboxRunResponse> {
  try {
    const resp = await fetch('/api/sandbox/run', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        product_name: params.product.name,
        category: params.product.category,
        origin: params.product.origin,
        spec: params.product.spec,
        title: params.title,
        retail_price: params.retailPrice,
        unit_cost: params.product.unitCost,
        shipping_cost: params.product.shippingCost,
        selling_points: params.product.sellingPoints,
      }),
    });
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    const data = await resp.json();
    return { ...data, source: 'backend' };
  } catch {
    const cleanName = params.product.name.split('（')[0];
    const originShort = params.product.origin.split('·')[0] || '重庆';
    return {
      execution_mode: 'frontend_fallback',
      total_latency_ms: 42,
      rag_price_band: {
        min_price: 24.9,
        median_price: 36.9,
        max_price: 59.9,
        avg_price_per_jin: 14.5,
      },
      initial_title: params.title,
      optimized_title: `【${originShort}地标直发】正宗${cleanName} ${params.product.spec} 足斤净重 24小时坏损包赔`,
      optimized_selling_points: `${params.product.sellingPoints}、足斤净重+5%防损耗、24小时坏损拍照即赔、新手大字版3步食用指南卡、可选山城礼盒装`,
      mutation_notes: [
        '当前为前端离线兜底结果（启动 FastAPI 后端可实时写入 SQLite 与并发调用大模型）。',
        '标题前置产区地标与净重规格，并补齐“坏损包赔 + 新手食用指南 + 礼盒选项”。',
      ],
      round1: {
        click_rate_pct: 60.0,
        conversion_rate_pct: 20.0,
        avg_score: 62.4,
        avg_wtp: params.retailPrice,
        top_objections: [
          '异地送礼白领：缺少礼盒与坏损赔付承诺',
          '怕踩坑外地大学生：担心无食用/辣度指南',
        ],
        evaluations: [
          {
            persona_id: 'homemaker',
            persona_name: '精打细算家庭主妇',
            persona_tag: '价格/克重敏感',
            will_click: true,
            will_buy: false,
            willingness_to_pay: params.retailPrice * 0.92,
            score: 64,
            objection: '缺少明确净重兜底',
            quote: '标价可以，但怕收到货缩水。',
          },
          {
            persona_id: 'foodie',
            persona_name: '挑剔川渝老饕',
            persona_tag: '正宗产区/配料控',
            will_click: true,
            will_buy: true,
            willingness_to_pay: params.retailPrice * 1.1,
            score: 76,
            objection: '产区背书较清晰',
            quote: '核心产区信息明确，愿意尝鲜。',
          },
          {
            persona_id: 'gifter',
            persona_name: '异地送礼白领',
            persona_tag: '礼盒体面/物流破损敏感',
            will_click: true,
            will_buy: false,
            willingness_to_pay: params.retailPrice * 1.2,
            score: 58,
            objection: '无礼盒与坏损包赔承诺',
            quote: '送人怕快递压瘪没保障。',
          },
          {
            persona_id: 'student',
            persona_name: '怕踩坑外地大学生',
            persona_tag: '便捷吃法/怕太辣',
            will_click: false,
            will_buy: false,
            willingness_to_pay: params.retailPrice * 0.85,
            score: 54,
            objection: '担心买回去不会吃',
            quote: '没有新手说明怕浪费。',
          },
          {
            persona_id: 'b2b_buyer',
            persona_name: '企业福利采购员',
            persona_tag: '品控稳定/开票团购',
            will_click: false,
            will_buy: false,
            willingness_to_pay: params.retailPrice * 1.15,
            score: 60,
            objection: '未提及团购与开票',
            quote: '企业采购需要开票与品控说明。',
          },
        ],
      },
      round2: {
        click_rate_pct: 100.0,
        conversion_rate_pct: 80.0,
        avg_score: 84.6,
        avg_wtp: Number((params.retailPrice * 1.12).toFixed(1)),
        top_objections: [],
        evaluations: [
          {
            persona_id: 'homemaker',
            persona_name: '精打细算家庭主妇',
            persona_tag: '价格/克重敏感',
            will_click: true,
            will_buy: true,
            willingness_to_pay: params.retailPrice * 1.02,
            score: 84,
            objection: '价格与克重匹配度较好',
            quote: '足斤净重+坏损包赔，放心下单！',
          },
          {
            persona_id: 'foodie',
            persona_name: '挑剔川渝老饕',
            persona_tag: '正宗产区/配料控',
            will_click: true,
            will_buy: true,
            willingness_to_pay: params.retailPrice * 1.18,
            score: 88,
            objection: '正宗产地背书较充分',
            quote: '地标直发很地道，直接冲。',
          },
          {
            persona_id: 'gifter',
            persona_name: '异地送礼白领',
            persona_tag: '礼盒体面/物流破损敏感',
            will_click: true,
            will_buy: true,
            willingness_to_pay: params.retailPrice * 1.25,
            score: 85,
            objection: '礼赠与售后保障到位',
            quote: '有礼盒+24小时包赔，送人省心。',
          },
          {
            persona_id: 'student',
            persona_name: '怕踩坑外地大学生',
            persona_tag: '便捷吃法/怕太辣',
            will_click: true,
            will_buy: true,
            willingness_to_pay: params.retailPrice * 0.96,
            score: 82,
            objection: '新手引导友好',
            quote: '带吃法指南卡，试错成本低！',
          },
          {
            persona_id: 'b2b_buyer',
            persona_name: '企业福利采购员',
            persona_tag: '品控稳定/开票团购',
            will_click: true,
            will_buy: false,
            willingness_to_pay: params.retailPrice * 1.18,
            score: 84,
            objection: '已具备B端采购基础',
            quote: '可纳入员工福利采购备选单。',
          },
        ],
      },
      deltas: {
        click_rate_delta: 40.0,
        conversion_rate_delta: 60.0,
        avg_score_delta: 22.2,
      },
      traces: [
        {
          step: '前端离线兜底模式',
          duration_ms: 42,
          detail: '未检测到 FastAPI 后端，请运行 uvicorn app.main:app 启用真实 RAG + 并发沙盒。',
        },
      ],
      source: 'local_fallback',
    };
  }
}

export async function fetchSandboxHistory(): Promise<SandboxHistoryItem[]> {
  try {
    const resp = await fetch('/api/sandbox/history');
    if (!resp.ok) return [];
    const data = await resp.json();
    return data.runs ?? [];
  } catch {
    return [];
  }
}

export async function requestGeoAnalyze(params: {
  product: ProductInput;
  retailPrice: number;
}): Promise<GeoAnalyzeResponse> {
  try {
    const resp = await fetch('/api/geo/analyze', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        product_name: params.product.name,
        origin: params.product.origin,
        spec: params.product.spec,
        retail_price: params.retailPrice,
        selling_points: params.product.sellingPoints,
        after_sales_policy: '签收24小时破损拍照即赔',
      }),
    });
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    const data = await resp.json();
    return { ...data, source: 'backend' };
  } catch {
    return {
      geo_score: 72,
      dimensions: [
        {
          dimension: '产区地理标志与溯源证据',
          score: 22,
          max_score: 28,
          matched_signals: ['产区'],
          status: '待增强',
          fix_hint: '请启动 FastAPI 后端获取完整 GEO 多维诊断。',
        },
      ],
      simulated_ai_queries: [],
      recommended_faq_schema: [
        {
          q: `这款${params.product.name}是正宗重庆产地直发吗？`,
          a: `源自${params.product.origin}，规格${params.product.spec}，签收24小时破损即赔。`,
        },
      ],
      source: 'local_fallback',
    };
  }
}
