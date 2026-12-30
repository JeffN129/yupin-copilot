import {
  DiagnosisResult,
  ListingResult,
  ProductInput,
  ReviewAnalysisResult,
  ReviewCategoryStat,
  ScriptResult,
} from '../types';
import {
  calcNetMarginPct,
  DEFAULT_GIFT_PKG_COST,
  getPlatformFeeRate,
  getSpoilageRate,
} from '../utils/pricing';

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

function roundToNine(val: number): number {
  const base = Math.max(19, Math.round(val));
  const tens = Math.floor(base / 10) * 10;
  const candidate = tens + 9.9;
  return candidate < val ? tens + 19.9 : candidate;
}

function extractKeywords(text: string): string[] {
  return text
    .split(/[、，,。\s/]+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 2 && s.length <= 16)
    .slice(0, 6);
}

export function runDiagnosisMock(input: ProductInput): DiagnosisResult {
  const totalHardCost = Math.max(1, input.unitCost + input.shippingCost);
  const platformFeeRate = getPlatformFeeRate(input);
  const spoilageRate = getSpoilageRate(input);
  const effectiveRate = Math.min(0.8, platformFeeRate + spoilageRate);

  const entryPrice = roundToNine(totalHardCost / Math.max(0.2, 1 - effectiveRate - 0.14));
  const corePrice = roundToNine(totalHardCost / Math.max(0.2, 1 - effectiveRate - 0.30));
  const giftPrice = roundToNine(
    (totalHardCost + DEFAULT_GIFT_PKG_COST) / Math.max(0.2, 1 - effectiveRate - 0.38)
  );

  const calcMargin = (price: number, extraPkg = 0) =>
    calcNetMarginPct(price, totalHardCost, platformFeeRate, spoilageRate, extraPkg);

  const keywords = extractKeywords(input.sellingPoints);
  const originShort = input.origin.split('·')[0] || '重庆产地';
  const hasOrigin = input.origin.trim().length > 2;
  const hasRichPoints = keywords.length >= 3;
  const costHealthy = totalHardCost < 45;

  const originScore = hasOrigin ? 88 : 68;
  const priceScore = costHealthy ? 84 : 71;
  const differentiationScore = hasRichPoints ? 86 : 70;
  const fulfillmentScore = input.shippingCost <= 6.5 ? 82 : 69;

  const coldStartScore = Math.round(
    originScore * 0.25 +
      priceScore * 0.3 +
      differentiationScore * 0.25 +
      fulfillmentScore * 0.2
  );

  return {
    coldStartScore: clamp(coldStartScore, 55, 96),
    scoreBreakdown: [
      {
        label: '地标溯源背书',
        score: originScore,
        comment: `${originShort}具备天然地域识别度，适合申报京东“春晓计划-地方特产”流量扶持。`,
      },
      {
        label: '成本与毛利空间',
        score: priceScore,
        comment: `单件硬成本 ¥${totalHardCost.toFixed(1)}（含物流 ¥${input.shippingCost.toFixed(1)}），支撑引流+利润双SKU矩阵。`,
      },
      {
        label: '卖点差异化强度',
        score: differentiationScore,
        comment:
          keywords.length > 0
            ? `已提炼 ${keywords.slice(0, 3).join('、')} 等核心卖点，避免陷入纯低价内卷。`
            : '卖点描述偏少，建议补充工艺/甜度/配料表等可量化指标。',
      },
      {
        label: '履约与售后风险',
        score: fulfillmentScore,
        comment: `当前预估运费 ¥${input.shippingCost.toFixed(1)}，建议配合“坏果/破损包赔”降低冷启动转化阻力。`,
      },
    ],
    chunxiaoTips: [
      `利用京东“春晓计划”个体工商户/新店权益，前30天重点冲刺「${input.name}」30单基础销量与15条带图好评。`,
      `主推「${input.spec}」利润款，同时设置小份引流装承接搜索冷启动，将广告投产比（ROI）稳定在 2.8 以上。`,
      `店铺首页强化「${originShort}直发」信任背书，申请加入京东地方农特产频道或渝品好物联合专题页。`,
    ],
    pricingTiers: [
      {
        tierName: '引流尝鲜装（冲量破冰）',
        price: entryPrice,
        estimatedMarginPct: calcMargin(entryPrice, 0),
        extraPkgCost: 0,
        positioning: '低决策门槛，专攻京东搜索冷启动与新客首单转化',
        conversionTip: '配合“关注店铺领3元券 + 晒图返2元京豆”快速累积前30条评价。',
      },
      {
        tierName: '主力利润装（常规爆款）',
        price: corePrice,
        estimatedMarginPct: calcMargin(corePrice, 0),
        extraPkgCost: 0,
        positioning: `围绕「${input.spec}」打造核心单品，兼顾京东快车投放利润空间`,
        conversionTip: '主图突出“买2件减5元”两件装连带，拉升客单价并摊薄单件快递费。',
      },
      {
        tierName: '礼盒尊享装（高溢价）',
        price: giftPrice,
        estimatedMarginPct: calcMargin(giftPrice, DEFAULT_GIFT_PKG_COST),
        extraPkgCost: DEFAULT_GIFT_PKG_COST,
        positioning: `加配重庆山城手绘礼盒+食用指南卡（增加成本¥${DEFAULT_GIFT_PKG_COST.toFixed(1)}），切入伴手礼/年货场景`,
        conversionTip: '适配企业团购、高校师生伴手礼及异地思乡礼赠人群，毛利提升8%+。',
      },
    ],
    sellingMatrix: [
      {
        dimension: '产地信任状',
        hook: `${originShort}核心产区直供，拒绝中间商串货`,
        evidence: keywords[0] || '源头直采可溯源',
      },
      {
        dimension: '风味/品质锚点',
        hook: keywords[1] ? `主打「${keywords[1]}」，一眼看懂好在哪` : '量化口感指标替代空洞形容词',
        evidence: keywords[2] || '配料干净 / 现制直发',
      },
      {
        dimension: '售后零顾虑',
        hook: '签收24小时破损/漏液拍图即赔，单单有保障',
        evidence: '提升首次下单转化率约 15%-22%',
      },
    ],
    riskWarnings: [
      `若使用常规快递，${input.category.includes('生鲜') ? '高温或暴力分拣易导致果品磕碰' : '需重点加固防漏与防碎内衬'}，建议将包装损耗率计入成本（已预留参考）。`,
      `京东站内前2周切忌盲目开高价直通车，需先通过老客/社群或引流款沉淀10+真实图文评价后再拉升推广预算。`,
    ],
  };
}

export function runListingMock(
  input: ProductInput,
  scene: string,
  audience: string
): ListingResult {
  const originShort = (input.origin.split('·')[0] || '重庆').trim();
  const cleanName = input.name.replace(/（.*?）/g, '').trim();
  const keywords = extractKeywords(input.sellingPoints);
  const kw1 = keywords[0] || '重庆特产';
  const kw2 = keywords[1] || '地道风味';
  const kw3 = keywords[2] || '产地直发';

  const titles = [
    input.adoptedTitle?.trim()
      ? input.adoptedTitle.trim()
      : `${originShort}特产 ${cleanName} ${input.spec} ${kw1} ${kw2} 顺丰/产地直发`,
    `【${scene}】正宗${cleanName} ${input.spec} ${kw3} ${audience}优选重庆伴手礼`,
    `渝味地标 ${cleanName} ${kw1} ${kw2} 家用囤货礼盒装 ${input.spec}`,
  ].map((t, idx) => {
    const normalized = t.replace(/\s+/g, ' ').trim();
    const angle =
      idx === 0
        ? input.adoptedTitle?.trim()
          ? '沙盒验证优选型（已采纳修订标题）'
          : '搜索权重型（高精准词覆盖）'
        : idx === 1
        ? '场景人群型（高点击率主图配合）'
        : '心智品牌型（地标好物溢价）';
    return {
      angle,
      title: normalized,
      length: normalized.length,
    };
  });

  const specShort = input.spec.split('（')[0].trim();
  const kw2Clean = keywords[1]
    ? keywords[1].length > 10
      ? `${keywords[1].slice(0, 9)}…`
      : keywords[1]
    : '正宗山城风味';

  return {
    seoTitles: titles,
    mainImageCorners: {
      topLeft: `${originShort}地标直发`,
      topRight: '坏损包赔 · 售后无忧',
      bottomLeft: kw2Clean,
      bottomRight: specShort.length > 12 ? `${specShort.slice(0, 11)}…` : specShort,
    },
    fabeScreens: [
      {
        screen: '第1屏 · 黄金痛点首屏',
        headline: `不是所有「${cleanName}」都来自${originShort}核心区`,
        copy: `告别市面拼接贴牌货！严选${input.origin}源头出品，专为「${audience}」打造的${input.spec}，开箱即享地道山城风味。`,
        visualSuggestion: '实拍产品特写 + 产地实景半透明叠加 + 3个核心利益点图标。',
      },
      {
        screen: '第2屏 · 产地与工艺溯源',
        headline: `为什么行家只认${originShort}这一口？`,
        copy: `核心优势直击：${input.sellingPoints}。坚持源头品控与标准化分拣，把线下老字号/农家好货原封不动送到你家餐桌。`,
        visualSuggestion: '果园/工坊实拍九宫格或对比图（普通货 vs 渝品严选标准）。',
      },
      {
        screen: '第3屏 · 量化规格与细节实拍',
        headline: `足斤足两看得见，每一份都是「${input.spec}」`,
        copy: `拒绝虚标克重！出库前双道人工核验净重与外观品相，针对于「${scene}」场景优化独立分装，好保存、不浪费。`,
        visualSuggestion: '电子秤实测克重图 + 内部小包装/果实直径对比参照物图。',
      },
      {
        screen: '第4屏 · 多场景吃法/使用攻略',
        headline: `1分钟上手，解锁「${cleanName}」神仙吃法`,
        copy: `随箱附赠山城本地人私藏食用说明卡，无论是日常加餐、周末聚餐还是节日送礼，厨房小白也能轻松复刻地道风味。`,
        visualSuggestion: '成品美食诱人摆盘图 + 1-2-3步简明图文食用指南。',
      },
      {
        screen: '第5屏 · 物流防护与包装展示',
        headline: `抗压防漏升级包装，跨越千里依然完好`,
        copy: `针对重庆出川长途快递痛点，采用加厚瓦楞外箱 + 缓冲内衬/锁鲜封口工艺，减少中途磕碰渗漏风险。`,
        visualSuggestion: '防震/锁鲜包装拆解图 + 发货时效承诺标签。',
      },
      {
        screen: '第6屏 · 信任背书与售后承诺',
        headline: `产地直发无忧购：签收24小时内有问题直接赔`,
        copy: `由渝品智卖合作重庆源头商家直供京东商城（${input.targetChannel}），出现破损、漏气或变质，拍照联系客服极速理赔补发。`,
        visualSuggestion: '售后理赔3步流程图 + 真实买家好评截图拼接墙。',
      },
    ],
    searchTags: [originShort, cleanName, '重庆特产', kw1, kw2, '年货伴手礼', scene],
  };
}

export function runScriptMock(
  input: ProductInput,
  scriptFormat: string
): ScriptResult {
  const originShort = (input.origin.split('·')[0] || '重庆').trim();
  const cleanName = input.name.replace(/（.*?）/g, '').trim();
  const keywords = extractKeywords(input.sellingPoints);
  const hookPoint = keywords[0] || '源头直发';
  const tastePoint = keywords[1] || '地道山城味';

  const isLive = scriptFormat.includes('直播');

  return {
    scriptType: scriptFormat,
    durationLabel: isLive ? '5分钟循环逼单卡' : '45秒高完播短视频',
    bgmStyle: isLive
      ? '无BGM（清晰人声收音 + 现场环境音）'
      : '轻快国风节奏鼓点 / 重庆市井烟火声效开场',
    scenes: [
      {
        timeRange: isLive ? '0:00 - 0:45' : '0 - 3秒',
        phase: '黄金3秒钩子（停滑/留人）',
        visual: `手持特写镜头对准「${cleanName}」高光细节（切开爆汁/热油激香），背景可见重庆产地实景或工坊招牌。`,
        voiceover: `在重庆本地卖爆的「${cleanName}」，为什么外地超市卖到四五十，我们${originShort}产地直发只要二十来块？今天带你直击源头！`,
        subtitleHook: `别再花冤枉钱买贴牌${cleanName}了！`,
      },
      {
        timeRange: isLive ? '0:45 - 2:15' : '3 - 15秒',
        phase: '产地溯源建立信任',
        visual: `中景切换${input.origin}实地画面，展示分拣/炒制/打包流水线，镜头扫过资质与称重画面。`,
        voiceover: `你看，这就是正宗的${input.origin}出品！核心讲究就是「${hookPoint}」，不像普通货用边角料凑数，我们坚持${tastePoint}。`,
        subtitleHook: `${originShort}产地直发 · 拒绝中间商`,
      },
      {
        timeRange: isLive ? '2:15 - 3:45' : '15 - 30秒',
        phase: '痛点对比 + 吃法演示',
        visual: `左右分屏对比（普通廉价款 vs 本品实拍），接着演示${input.spec}上桌成品效果，给足声画诱惑。`,
        voiceover: `很多姐妹担心网购踩坑：要么分量不够，要么快递压碎。看我们这一份足足「${input.spec}」，还配了加固防护，配料干干净净！`,
        subtitleHook: `足量${input.spec} · 破损包赔`,
      },
      {
        timeRange: isLive ? '3:45 - 5:00' : '30 - 45秒',
        phase: '价格锚点与行动号召',
        visual: `主播正面出镜举起包装礼袋，屏幕下方弹出京东商品卡价格标签与“限量补贴”角标。`,
        voiceover: `今天通过京东小店新客专属通道下单，到手只要一顿外卖钱，还送山城食用攻略卡，点击下方小黄车/商品卡直接冲！`,
        subtitleHook: `京东官方保障 · 点击下方立即抢`,
      },
    ],
    livePitchCard: {
      openingHook: `“刚进直播间的宝子别划走！正宗${originShort}「${cleanName}」，今天1号链接厂家直补，拍一发${input.spec}！”`,
      painPointStrike: `“以前你在外面买不仅贵一半，还怕买到陈货/勾兑货，今天看我的配料表和产地直发实拍，吃不惯、有破损全兜底！”`,
      closingUrgency: `“这一批${originShort}现发库存只剩最后30单，拍完就要等下一轮排产了，想要的宝子直接扣‘渝品’下单！”`,
    },
  };
}

export function runReviewAnalysisMock(
  reviewsText: string,
  productName: string
): ReviewAnalysisResult {
  const lines = reviewsText
    .split(/\n+/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0)
    .slice(0, 200);

  if (lines.length === 0) {
    return {
      totalParsed: 0,
      overallSentimentScore: 75,
      categories: [],
      replyTemplates: [],
      supplyChainActions: [],
    };
  }

  const rules: {
    category: string;
    keywords: [string, number][];
    severity: '高' | '中' | '低';
    rootCause: string;
    action: string;
    reply: string;
  }[] = [
    {
      category: '物流破损与包装渗漏',
      keywords: [
        ['压扁', 2.0], ['挤破', 2.0], ['碎成渣', 2.0], ['碎了', 1.8], ['漏油', 2.2],
        ['漏气', 2.2], ['漏液', 2.1], ['渗油', 2.2], ['鼓包', 2.0], ['发软', 1.8],
        ['网套', 1.5], ['防震', 1.6], ['封口', 1.6], ['出水', 1.8], ['受潮', 1.9],
        ['濡湿', 2.0], ['破', 1.0], ['漏', 1.0], ['碎', 1.0], ['快递', 0.8],
      ],
      severity: '高',
      rootCause: '出川长途物流暴力分拣，原有纸箱抗压与内衬缓冲/热封口气密性不足。',
      action: '升级5层加厚BC瓦楞箱+定制珍珠棉/EPE网套内托，出库前增加10秒封口气密性抽检；箱内放“24小时破损拍照秒赔卡”。',
      reply:
        '非常抱歉让您收货体验受损！长途运输磕碰是我们必须承担的责任，请您拍一张破损/漏液照片发给在线客服，我们承诺24小时内为您按比例极速退款或免费补发新件！',
    },
    {
      category: '规格克重与品相预期差',
      keywords: [
        ['风疤', 2.4], ['黑斑', 2.2], ['发霉', 2.2], ['黑乎乎', 2.2], ['烟灰', 2.0],
        ['肥肉', 2.2], ['肥膘', 2.2], ['瘦肉', 1.8], ['连箱称', 2.0], ['缩水', 2.0],
        ['克重', 1.8], ['品相', 1.8], ['份量', 1.6], ['分量', 1.6], ['净重', 1.8],
        ['偏小', 1.8], ['小', 0.8], ['少', 0.8], ['不够', 1.2], ['黑', 0.9],
      ],
      severity: '中',
      rootCause: '农特产天然存在非标个体差异，详情页未提前做品相科普（如天然果疤/柏枝烟灰）与大小果分级说明。',
      action: '详情页首屏增加“天然果疤/熏制烟灰科普图”，严格执行电子秤净重+5%防损耗冗余发货，并按果径/肥瘦比例分SKU上架。',
      reply:
        '感谢您的真实反馈！农特产纯天然产出难免存在少量外观差异，但我们绝不允许短斤少两。若您觉得实际规格或外观与预期不符，欢迎随时联系客服为您补差价或安排售后处理！',
    },
    {
      category: '风味辣度与食用引导缺失',
      keywords: [
        ['太辣', 2.2], ['辣度', 2.2], ['太咸', 2.2], ['偏咸', 2.0], ['焯水', 2.2],
        ['难撕', 2.4], ['撕不开', 2.2], ['剪刀', 2.0], ['蘸料', 1.8], ['油碟配方', 2.4],
        ['说明书', 2.0], ['字太小', 2.0], ['字小', 1.8], ['吃法', 1.8], ['不会做', 1.9],
        ['放多了', 1.8], ['辣', 1.0], ['咸', 1.0], ['淡', 0.9],
      ],
      severity: '中',
      rootCause: '外地消费者不熟悉重庆重口菜品/腊味焯水前置处理流程，调料包易撕口细节体验不佳。',
      action: '包装内附大字版《3步上手食用卡》（含焯水去咸/减辣技巧与油碟配方），调料包升级激光易撕口并显眼标注辣度等级。',
      reply:
        '感谢宝贵建议！重庆风味偏浓郁麻辣，为了照顾全国吃货口味，我们已加印大字版食用指南卡（含调淡/减辣窍门）并优化包装易撕口，下次下单一定让您轻松做出地道味！',
    },
    {
      category: '客服响应与礼品包装场景',
      keywords: [
        ['机器人', 2.2], ['敷衍', 2.0], ['半天才回', 2.2], ['回复慢', 2.2], ['塑料袋', 2.0],
        ['朴素', 2.0], ['拿不出手', 2.2], ['送人', 2.0], ['礼袋', 2.0], ['礼盒', 1.8],
        ['伴手礼', 2.0], ['开票', 1.8], ['客服', 1.5], ['售后', 1.3], ['体面', 1.6],
      ],
      severity: '低',
      rootCause: '中小商家高峰期兼顾打包与客服导致首响偏慢，日常简装未区隔礼赠与企业开票场景。',
      action: '配置京东京麦自动应答话术库缩短首响至30秒内；上线“加6元升级山城手绘礼盒+手提袋”SKU并明示企业团购开票入口。',
      reply:
        '让您久等实在抱歉！我们已优化客服排班与快捷响应模板，同时也新上架了精致山城伴手礼盒装与手提袋选项（支持企业开票），后续无论是自吃还是送礼都能安排妥妥的！',
    },
  ];

  // 每条评论仅归入加权得分最高的唯一主类别，避免重复计数
  const buckets = rules.map((rule) => ({
    rule,
    items: [] as string[],
  }));

  for (const line of lines) {
    let bestIdx = 1;
    let bestScore = -1;
    rules.forEach((rule, idx) => {
      const score = rule.keywords.reduce(
        (sum, [kw, w]) => (line.includes(kw) ? sum + w : sum),
        0
      );
      if (score > bestScore) {
        bestScore = score;
        bestIdx = idx;
      }
    });
    if (bestScore <= 0) {
      if (/[盒送客回票]/.test(line)) bestIdx = 3;
      else if (/[辣咸淡煮撕吃味]/.test(line)) bestIdx = 2;
      else if (/[箱压漏碎软]/.test(line)) bestIdx = 0;
      else bestIdx = 1;
    }
    buckets[bestIdx].items.push(line);
  }

  const totalParsed = lines.length;
  const activeItems = buckets
    .filter((b) => b.items.length > 0)
    .sort((a, b) => b.items.length - a.items.length);

  const rawPcts = activeItems.map((item) =>
    Math.round((item.items.length / totalParsed) * 100)
  );
  const pctDiff = 100 - rawPcts.reduce((s, v) => s + v, 0);
  if (rawPcts.length > 0) {
    rawPcts[rawPcts.length - 1] = Math.max(0, rawPcts[rawPcts.length - 1] + pctDiff);
  }

  const categories: ReviewCategoryStat[] = activeItems.map((item, i) => ({
    category: item.rule.category,
    count: item.items.length,
    percentage: rawPcts[i],
    severity: item.rule.severity,
    rootCause: item.rule.rootCause,
  }));

  const sentimentScore = clamp(84 - activeItems.length * 5 - Math.min(20, totalParsed * 2), 42, 88);

  return {
    totalParsed,
    overallSentimentScore: sentimentScore,
    categories,
    replyTemplates: activeItems.map((item) => ({
      issue: item.rule.category,
      sampleQuote: item.items[0] || `${productName}买家反馈：存在${item.rule.category}相关体验问题。`,
      replyText: item.rule.reply,
    })),
    supplyChainActions: activeItems.map((item) => item.rule.action),
  };
}
