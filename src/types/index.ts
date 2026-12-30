export type NavPage =
  | 'dashboard'
  | 'sandbox'
  | 'diagnosis'
  | 'listing'
  | 'script'
  | 'review'
  | 'assets';

export type AgentMode = 'demo' | 'live';

export interface ApiConfig {
  mode: AgentMode;
  baseUrl: string;
  apiKey: string;
  model: string;
}

export interface ProductInput {
  id: string;
  name: string;
  origin: string;
  category: string;
  spec: string;
  rawImage: string;
  unitCost: number;
  shippingCost: number;
  sellingPoints: string;
  sampleReviews: string;
  targetChannel: string;
  platformFeeRate?: number;
  spoilageRate?: number;
  recommendedPrice?: number;
  adoptedTitle?: string;
  isCustom?: boolean;
}

export interface PricingTier {
  tierName: string;
  price: number;
  estimatedMarginPct: number;
  extraPkgCost?: number;
  positioning: string;
  conversionTip: string;
}

export interface DiagnosisResult {
  coldStartScore: number;
  scoreBreakdown: {
    label: string;
    score: number;
    comment: string;
  }[];
  chunxiaoTips: string[];
  pricingTiers: PricingTier[];
  sellingMatrix: {
    dimension: string;
    hook: string;
    evidence: string;
  }[];
  riskWarnings: string[];
}

export interface CatalogSku {
  sku_id: string;
  product_name: string;
  category: string;
  origin: string;
  spec: string;
  weight_jin: number;
  retail_price: number;
  price_per_jin: number;
  channel_type: string;
  core_selling_points: string;
  top_negative_issue: string;
  data_source: string;
}

export interface ComparableSku extends CatalogSku {
  similarity_score: number;
}

export interface RagDiagnoseResponse {
  comparable_skus: ComparableSku[];
  price_band: {
    min_price: number;
    median_price: number;
    max_price: number;
    avg_price_per_jin: number;
  };
  common_negative_warnings: string[];
  cost_params?: {
    platform_fee_rate: number;
    spoilage_rate: number;
    gift_box_extra_cost: number;
  };
  rag_pricing_tiers: PricingTier[];
  source: 'backend' | 'local_fallback';
}

export interface PersonaEval {
  persona_id: string;
  persona_name: string;
  persona_tag: string;
  will_click: boolean;
  will_buy: boolean;
  willingness_to_pay: number;
  score: number;
  objection: string;
  quote: string;
}

export interface SandboxRoundSummary {
  click_rate_pct: number;
  conversion_rate_pct: number;
  avg_score: number;
  avg_wtp: number;
  top_objections: string[];
  evaluations: PersonaEval[];
}

export interface SandboxRunResponse {
  run_id?: number;
  execution_mode: string;
  total_latency_ms: number;
  rag_price_band: {
    min_price: number;
    median_price: number;
    max_price: number;
    avg_price_per_jin: number;
  };
  initial_title: string;
  optimized_title: string;
  optimized_selling_points: string;
  mutation_notes: string[];
  round1: SandboxRoundSummary;
  round2: SandboxRoundSummary;
  deltas: {
    click_rate_delta: number;
    conversion_rate_delta: number;
    avg_score_delta: number;
  };
  traces: {
    step: string;
    duration_ms: number;
    detail: string;
  }[];
  source: 'backend' | 'local_fallback';
}

export interface SandboxHistoryItem {
  id: number;
  product_name: string;
  initial_title: string;
  optimized_title: string;
  retail_price: number;
  execution_mode: string;
  r1_click_rate: number;
  r2_click_rate: number;
  r1_conv_rate: number;
  r2_conv_rate: number;
  r1_avg_score: number;
  r2_avg_score: number;
  total_latency_ms: number;
  created_at: string;
}

export interface GeoAnalyzeResponse {
  geo_score: number;
  dimensions: {
    dimension: string;
    score: number;
    max_score: number;
    matched_signals: string[];
    status: string;
    fix_hint: string;
  }[];
  simulated_ai_queries: {
    user_query: string;
    hit_likelihood: string;
    missing_evidence: string | null;
  }[];
  recommended_faq_schema: {
    q: string;
    a: string;
  }[];
  source: 'backend' | 'local_fallback';
}

export interface BackendHealth {
  connected: boolean;
  sku_count: number;
  sandbox_run_count: number;
  llm_mode: string;
  llm_model: string;
  has_server_key?: boolean;
  runtime_mode?: string;
}

export interface ListingResult {
  seoTitles: {
    angle: string;
    title: string;
    length: number;
  }[];
  mainImageCorners: {
    topLeft: string;
    topRight: string;
    bottomLeft: string;
    bottomRight: string;
  };
  fabeScreens: {
    screen: string;
    headline: string;
    copy: string;
    visualSuggestion: string;
  }[];
  searchTags: string[];
}

export interface ScriptScene {
  timeRange: string;
  phase: string;
  visual: string;
  voiceover: string;
  subtitleHook: string;
}

export interface ScriptResult {
  scriptType: string;
  durationLabel: string;
  bgmStyle: string;
  scenes: ScriptScene[];
  livePitchCard: {
    openingHook: string;
    painPointStrike: string;
    closingUrgency: string;
  };
}

export interface ReviewCategoryStat {
  category: string;
  count: number;
  percentage: number;
  severity: '高' | '中' | '低';
  rootCause: string;
}

export interface ReviewReplyTemplate {
  issue: string;
  sampleQuote: string;
  replyText: string;
}

export interface ReviewAnalysisResult {
  totalParsed: number;
  overallSentimentScore: number;
  categories: ReviewCategoryStat[];
  replyTemplates: ReviewReplyTemplate[];
  supplyChainActions: string[];
}

export interface SavedAsset {
  id: string;
  type: 'sandbox' | 'diagnosis' | 'listing' | 'script' | 'review';
  productName: string;
  title: string;
  summary: string;
  markdownContent: string;
  createdAt: string;
}
