import {
  ApiConfig,
  DiagnosisResult,
  ListingResult,
  ProductInput,
  ReviewAnalysisResult,
  ScriptResult,
} from '../types';
import {
  requestBackendLlmComplete,
  requestBackendLlmTest,
  requestReviewAnalyze,
} from './backendClient';
import {
  runDiagnosisMock,
  runListingMock,
  runScriptMock,
} from './mockEngine';

export interface AgentRunMeta {
  usedLiveApi: boolean;
  fallbackReason?: string;
}

export async function simulateTrace(
  steps: string[],
  onStep: (completedIndex: number) => void,
  delayMs = 0
): Promise<void> {
  if (delayMs > 0) {
    for (let i = 0; i < steps.length; i++) {
      onStep(i);
      await new Promise((r) => setTimeout(r, delayMs));
    }
  }
  onStep(steps.length);
}

async function callOpenAiJson<T>(
  config: ApiConfig,
  systemPrompt: string,
  userPrompt: string
): Promise<T> {
  // 优先经由 FastAPI 服务端代理，规避浏览器 CORS 并保护服务端 .env 密钥
  const proxyRes = await requestBackendLlmComplete<T>(systemPrompt, userPrompt, 0.4);
  if (proxyRes.ok) {
    return proxyRes.data;
  }
  if (!proxyRes.unavailable && !config.apiKey.trim()) {
    throw new Error(proxyRes.error);
  }

  // 后端离线或未同步密钥时，仅在前端显式持有会话 Key 时才直连
  if (!config.apiKey.trim()) {
    throw new Error(proxyRes.error || '未配置 API Key');
  }

  const cleanBase = config.baseUrl.replace(/\/+$/, '');
  const endpoint = cleanBase.endsWith('/chat/completions')
    ? cleanBase
    : `${cleanBase}/chat/completions`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 35000);

  try {
    const resp = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${config.apiKey.trim()}`,
      },
      body: JSON.stringify({
        model: config.model.trim() || 'deepseek-chat',
        temperature: 0.4,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
      }),
      signal: controller.signal,
    });

    if (!resp.ok) {
      const errText = await resp.text().catch(() => '');
      throw new Error(`HTTP ${resp.status}: ${errText.slice(0, 140) || resp.statusText}`);
    }

    const data = (await resp.json()) as {
      choices?: { message?: { content?: string } }[];
    };
    const raw = data.choices?.[0]?.message?.content?.trim() || '';
    const jsonMatch = raw.match(/\{[\s\S]*\}/);
    if (!jsonMatch) {
      throw new Error('模型返回内容未包含合法 JSON 结构');
    }
    return JSON.parse(jsonMatch[0]) as T;
  } finally {
    clearTimeout(timer);
  }
}

export async function testApiConnectivity(config: ApiConfig): Promise<{ ok: boolean; message: string }> {
  // 优先走服务端代理测试（支持留空 Key 测试服务端 .env 密钥）
  const backendResult = await requestBackendLlmTest(config);
  if (backendResult !== null) {
    return backendResult;
  }

  if (!config.apiKey.trim() || !config.baseUrl.trim()) {
    return { ok: false, message: '后端未启动，请填写完整的 API Base URL 和 API Key' };
  }
  try {
    const cleanBase = config.baseUrl.replace(/\/+$/, '');
    const endpoint = cleanBase.endsWith('/chat/completions')
      ? cleanBase
      : `${cleanBase}/chat/completions`;
    const resp = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${config.apiKey.trim()}`,
      },
      body: JSON.stringify({
        model: config.model.trim() || 'deepseek-chat',
        max_tokens: 16,
        messages: [{ role: 'user', content: '回复OK' }],
      }),
    });
    if (!resp.ok) {
      return { ok: false, message: `接口返回异常 (${resp.status})，请检查 Key 或跨域限制` };
    }
    return { ok: true, message: '连通性校验成功！已可切换为真实大模型模式。' };
  } catch (err) {
    return {
      ok: false,
      message: `网络请求失败：${err instanceof Error ? err.message : '未知错误'}（建议启动 FastAPI 后端走服务端代理）`,
    };
  }
}

export async function executeDiagnosisAgent(
  config: ApiConfig,
  input: ProductInput,
  onStep: (idx: number) => void
): Promise<{ data: DiagnosisResult; meta: AgentRunMeta }> {
  const steps = [
    '解析重庆产区地标属性与成本结构...',
    '对齐京东“春晓计划”流量冷启动规则...',
    '生成三档阶梯定价与利润测算表...',
  ];

  if (config.mode === 'live') {
    onStep(0);
    try {
      const prompt = `商品：${input.name}\n产地：${input.origin}\n类目：${input.category}\n规格：${input.spec}\n单件采购成本：${input.unitCost}元，物流成本：${input.shippingCost}元\n卖点：${input.sellingPoints}\n请严格只输出一个JSON对象，字段必须包含：coldStartScore(0-100数字), scoreBreakdown(数组4项，每项含label,score,comment), chunxiaoTips(字符串数组3条), pricingTiers(数组3项，含tierName,price,estimatedMarginPct,positioning,conversionTip), sellingMatrix(数组3项，含dimension,hook,evidence), riskWarnings(字符串数组2条)。`;
      onStep(1);
      const res = await callOpenAiJson<DiagnosisResult>(
        config,
        '你是重庆农特产与京东电商运营专家Agent，只输出合法JSON，不要Markdown代码块以外的多余解释。',
        prompt
      );
      onStep(3);
      if (typeof res.coldStartScore === 'number' && Array.isArray(res.pricingTiers)) {
        return { data: res, meta: { usedLiveApi: true } };
      }
      throw new Error('JSON 字段不完整');
    } catch (err) {
      await simulateTrace(steps.slice(1), (i) => onStep(i + 1), 160);
      return {
        data: runDiagnosisMock(input),
        meta: {
          usedLiveApi: false,
          fallbackReason: `真实接口调用失败（${err instanceof Error ? err.message : '请求异常'}），已自动无缝切回离线演练引擎。`,
        },
      };
    }
  }

  await simulateTrace(steps, onStep);
  return { data: runDiagnosisMock(input), meta: { usedLiveApi: false } };
}

export async function executeListingAgent(
  config: ApiConfig,
  input: ProductInput,
  scene: string,
  audience: string,
  onStep: (idx: number) => void
): Promise<{ data: ListingResult; meta: AgentRunMeta }> {
  const steps = [
    '抓取京东站内高频搜索词根与地标修饰词...',
    '合成3条30-45字高CTR商品标题与主图四角卖点...',
    '构建6屏FABE逻辑详情页文案与防差评模块...',
  ];

  if (config.mode === 'live') {
    onStep(0);
    try {
      const prompt = `商品：${input.name}\n产地：${input.origin}\n规格：${input.spec}\n卖点：${input.sellingPoints}\n${input.adoptedTitle ? `已通过沙盒验证的优选标题：${input.adoptedTitle}\n` : ''}推广场景：${scene}\n目标人群：${audience}\n请严格只输出一个JSON对象，字段包含：seoTitles(数组3项，含angle,title,length), mainImageCorners(含topLeft,topRight,bottomLeft,bottomRight), fabeScreens(数组6项，含screen,headline,copy,visualSuggestion), searchTags(字符串数组)。`;
      onStep(1);
      const res = await callOpenAiJson<ListingResult>(
        config,
        '你是京东爆款文案与详情页架构师Agent，只输出合法JSON。',
        prompt
      );
      onStep(3);
      if (Array.isArray(res.seoTitles) && Array.isArray(res.fabeScreens)) {
        return { data: res, meta: { usedLiveApi: true } };
      }
      throw new Error('JSON 字段不完整');
    } catch (err) {
      await simulateTrace(steps.slice(1), (i) => onStep(i + 1), 160);
      return {
        data: runListingMock(input, scene, audience),
        meta: {
          usedLiveApi: false,
          fallbackReason: `真实接口调用失败（${err instanceof Error ? err.message : '请求异常'}），已自动无缝切回离线演练引擎。`,
        },
      };
    }
  }

  await simulateTrace(steps, onStep);
  return { data: runListingMock(input, scene, audience), meta: { usedLiveApi: false } };
}

export async function executeScriptAgent(
  config: ApiConfig,
  input: ProductInput,
  scriptFormat: string,
  onStep: (idx: number) => void
): Promise<{ data: ScriptResult; meta: AgentRunMeta }> {
  const steps = [
    '匹配重庆产地实景视觉钩子与前3秒停滑话术...',
    '编排痛点对比、规格实拍与价格锚点分镜...',
    '生成京东直播间5分钟循环逼单手卡...',
  ];

  if (config.mode === 'live') {
    onStep(0);
    try {
      const prompt = `商品：${input.name}\n产地：${input.origin}\n规格：${input.spec}\n卖点：${input.sellingPoints}\n脚本形态：${scriptFormat}\n请严格只输出JSON：scriptType, durationLabel, bgmStyle, scenes(数组4项，含timeRange,phase,visual,voiceover,subtitleHook), livePitchCard(含openingHook,painPointStrike,closingUrgency)。`;
      onStep(1);
      const res = await callOpenAiJson<ScriptResult>(
        config,
        '你是农特产短视频导演与带货金牌主播Agent，只输出合法JSON。',
        prompt
      );
      onStep(3);
      if (Array.isArray(res.scenes) && res.livePitchCard) {
        return { data: res, meta: { usedLiveApi: true } };
      }
      throw new Error('JSON 字段不完整');
    } catch (err) {
      await simulateTrace(steps.slice(1), (i) => onStep(i + 1), 160);
      return {
        data: runScriptMock(input, scriptFormat),
        meta: {
          usedLiveApi: false,
          fallbackReason: `真实接口调用失败（${err instanceof Error ? err.message : '请求异常'}），已自动无缝切回离线演练引擎。`,
        },
      };
    }
  }

  await simulateTrace(steps, onStep);
  return { data: runScriptMock(input, scriptFormat), meta: { usedLiveApi: false } };
}

export async function executeReviewAgent(
  config: ApiConfig,
  reviewsText: string,
  productName: string,
  onStep: (idx: number) => void
): Promise<{ data: ReviewAnalysisResult; meta: AgentRunMeta }> {
  const steps = [
    '清洗评论语料并提取物流/品相/风味/客服关键词...',
    '统计差评归因权重并定位供应链薄弱环节...',
    '生成高情商安抚话术与SOP整改清单...',
  ];

  if (config.mode === 'live') {
    onStep(0);
    try {
      const prompt = `商品：${productName}\n买家评论样本：\n${reviewsText}\n请严格只输出JSON：totalParsed(数字), overallSentimentScore(0-100数字), categories(数组，含category,count,percentage,severity["高"|"中"|"低"],rootCause), replyTemplates(数组，含issue,sampleQuote,replyText), supplyChainActions(字符串数组)。`;
      onStep(1);
      const res = await callOpenAiJson<ReviewAnalysisResult>(
        config,
        '你是电商客服质检与供应链改进Agent，只输出合法JSON。',
        prompt
      );
      onStep(3);
      if (Array.isArray(res.categories) && Array.isArray(res.replyTemplates)) {
        return { data: res, meta: { usedLiveApi: true } };
      }
      throw new Error('JSON 字段不完整');
    } catch (err) {
      const backendRes = await requestReviewAnalyze(productName, reviewsText);
      await simulateTrace(steps.slice(1), (i) => onStep(i + 1), 120);
      return {
        data: backendRes.data,
        meta: {
          usedLiveApi: false,
          fallbackReason: `真实接口调用失败（${err instanceof Error ? err.message : '请求异常'}），已自动无缝切回${backendRes.source === 'backend' ? '后端加权领域引擎' : '离线演练引擎'}。`,
        },
      };
    }
  }

  onStep(0);
  const backendRes = await requestReviewAnalyze(productName, reviewsText);
  await simulateTrace(steps.slice(1), (i) => onStep(i + 1));
  return {
    data: backendRes.data,
    meta: { usedLiveApi: false },
  };
}
