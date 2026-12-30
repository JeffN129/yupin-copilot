import React, { useEffect, useState } from 'react';
import {
  ApiConfig,
  CatalogSku,
  DiagnosisResult,
  NavPage,
  ProductInput,
  RagDiagnoseResponse,
  SavedAsset,
} from '../types';
import { executeDiagnosisAgent } from '../services/llmClient';
import { fetchAllSkus, requestRagDiagnose } from '../services/backendClient';
import { copyTextSafe, downloadMarkdownFile } from '../utils/exportHelpers';
import {
  calcNetMarginPct,
  DEFAULT_GIFT_PKG_COST,
  getPlatformFeeRate,
  getSpoilageRate,
  JD_FEE_PRESETS,
} from '../utils/pricing';

interface ProductDiagnosisAgentProps {
  product: ProductInput;
  onUpdateProduct: (updated: ProductInput) => void;
  apiConfig: ApiConfig;
  onSaveAsset: (asset: Omit<SavedAsset, 'id' | 'createdAt'>) => void;
  onRunCompleted: () => void;
  onNavigate: (page: NavPage) => void;
}

export const ProductDiagnosisAgent: React.FC<ProductDiagnosisAgentProps> = ({
  product,
  onUpdateProduct,
  apiConfig,
  onSaveAsset,
  onRunCompleted,
  onNavigate,
}) => {
  const [showParams, setShowParams] = useState(false);
  const [loading, setLoading] = useState(false);
  const [, setStepIdx] = useState<number>(-1);
  const [result, setResult] = useState<DiagnosisResult | null>(null);
  const [ragData, setRagData] = useState<RagDiagnoseResponse | null>(null);
  const [showAllSkus, setShowAllSkus] = useState(false);
  const [allSkus, setAllSkus] = useState<CatalogSku[]>([]);
  const [loadingAllSkus, setLoadingAllSkus] = useState(false);
  const [savedTip, setSavedTip] = useState(false);
  const [copiedMd, setCopiedMd] = useState(false);

  const hardCost = product.unitCost + product.shippingCost;
  const platformFeeRate = getPlatformFeeRate(product);
  const spoilageRate = getSpoilageRate(product);

  const handleToggleAllSkus = async () => {
    const next = !showAllSkus;
    setShowAllSkus(next);
    if (next && allSkus.length === 0) {
      setLoadingAllSkus(true);
      const rows = await fetchAllSkus();
      setAllSkus(rows);
      setLoadingAllSkus(false);
    }
  };

  const runPricing = async (cancelledRef?: { cancelled: boolean }) => {
    setLoading(true);
    setSavedTip(false);
    const [res, rag] = await Promise.all([
      executeDiagnosisAgent(apiConfig, product, setStepIdx),
      requestRagDiagnose(product),
    ]);
    if (cancelledRef?.cancelled) return;
    const finalResult: DiagnosisResult =
      rag.source === 'backend' && rag.rag_pricing_tiers.length > 0
        ? { ...res.data, pricingTiers: rag.rag_pricing_tiers }
        : res.data;
    setResult(finalResult);
    setRagData(rag);
    const nextMainPrice = finalResult.pricingTiers[1]?.price ?? finalResult.pricingTiers[0]?.price;
    if (nextMainPrice && nextMainPrice !== product.recommendedPrice) {
      onUpdateProduct({ ...product, recommendedPrice: nextMainPrice });
    }
    setLoading(false);
    onRunCompleted();
  };

  useEffect(() => {
    const state = { cancelled: false };
    runPricing(state);
    return () => {
      state.cancelled = true;
    };
  }, [product.id]);

  const recalcMargin = (price: number, tierIdx: number) => {
    const tier = result?.pricingTiers[tierIdx];
    const extraPkg = tier?.extraPkgCost ?? (tierIdx === 2 ? DEFAULT_GIFT_PKG_COST : 0);
    return calcNetMarginPct(price, hardCost, platformFeeRate, spoilageRate, extraPkg);
  };

  const handleTierEdit = (
    idx: number,
    field: 'price' | 'positioning' | 'conversionTip',
    val: string
  ) => {
    if (!result) return;
    const nextTiers = result.pricingTiers.map((t, i) => {
      if (i !== idx) return t;
      if (field === 'price') {
        const nextPrice = Math.max(1, Number(val) || 0);
        return { ...t, price: nextPrice, estimatedMarginPct: recalcMargin(nextPrice, i) };
      }
      return { ...t, [field]: val };
    });
    setResult({ ...result, pricingTiers: nextTiers });
    if (field === 'price' && idx === 1) {
      const nextMain = Math.max(1, Number(val) || 0);
      onUpdateProduct({ ...product, recommendedPrice: nextMain });
    }
  };

  const buildMarkdown = () => {
    if (!result) return '';
    return [
      `# 核价票据：${product.name}`,
      `- 产地：${product.origin} | 规格：${product.spec}`,
      `- 硬成本：采购 ¥${product.unitCost.toFixed(1)} + 物流 ¥${product.shippingCost.toFixed(1)} = ¥${hardCost.toFixed(1)}`,
      `- 扣点与损耗：平台费率 ${(platformFeeRate * 100).toFixed(1)}% + 损耗预留 ${(spoilageRate * 100).toFixed(1)}%（礼盒档另加包材 ¥${DEFAULT_GIFT_PKG_COST.toFixed(1)}）`,
      ragData
        ? `- 可比参考价带：¥${ragData.price_band.min_price}–¥${ragData.price_band.max_price}（中位 ¥${ragData.price_band.median_price.toFixed(1)}）`
        : '',
      `\n## 三档零售价（含 ${(platformFeeRate * 100).toFixed(1)}% 平台费率、${(spoilageRate * 100).toFixed(1)}% 损耗与礼盒包材核算）`,
      '| 档位 | 建议售价 | 预估毛利 | 定位与建议 |',
      '| :--- | :--- | :--- | :--- |',
      ...result.pricingTiers.map(
        (t) => `| ${t.tierName} | ¥${t.price.toFixed(1)} | ${t.estimatedMarginPct.toFixed(1)}% | ${t.positioning}（${t.conversionTip}）|`
      ),
      `\n## 春晓上架备忘`,
      ...result.chunxiaoTips.map((tip, i) => `${i + 1}. ${tip}`),
    ]
      .filter(Boolean)
      .join('\n');
  };

  const handleCopyMd = async () => {
    const md = buildMarkdown();
    if (!md) return;
    const ok = await copyTextSafe(md);
    if (ok) {
      setCopiedMd(true);
      setTimeout(() => setCopiedMd(false), 1500);
    }
  };

  const handleDownloadMd = () => {
    const md = buildMarkdown();
    if (!md) return;
    downloadMarkdownFile(`${product.name.split('（')[0]}-核价票据.md`, md);
  };

  const handleSave = () => {
    if (!result) return;
    onSaveAsset({
      type: 'diagnosis',
      productName: product.name,
      title: `核价票据（主力价 ¥${result.pricingTiers[1]?.price.toFixed(1) ?? '-'}）`,
      summary: `主力定价 ¥${result.pricingTiers[1]?.price.toFixed(1) ?? '-'}，预估毛利 ${result.pricingTiers[1]?.estimatedMarginPct ?? '-'}%`,
      markdownContent: buildMarkdown(),
    });
    setSavedTip(true);
  };

  const mainTier = result?.pricingTiers[1] ?? result?.pricingTiers[0];

  return (
    <div className="ops-container">
      <section className="ops-header-strip">
        <div className="ops-title-block">
          <h1 className="ops-title">定价票据 · {product.name.split('（')[0]}</h1>
          <span className="seal-tag">核价单</span>
          <span className="ops-meta">
            {product.origin} · {product.spec}
          </span>
        </div>

        <div className="ops-actions">
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => setShowParams((v) => !v)}
          >
            {showParams ? '收起成本参数' : '修改成本与卖点'}
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            disabled={loading}
            onClick={() => runPricing()}
          >
            {loading ? '核算中...' : '重新核价'}
          </button>
          {result && (
            <>
              <button type="button" className="btn btn-secondary btn-sm" onClick={handleCopyMd}>
                {copiedMd ? '已复制 Markdown' : '复制票据 Markdown'}
              </button>
              <button type="button" className="btn btn-secondary btn-sm" onClick={handleDownloadMd}>
                导出 .md
              </button>
              <button type="button" className="btn btn-accent btn-sm" onClick={handleSave}>
                {savedTip ? '已存档案' : '存入档案'}
              </button>
            </>
          )}
        </div>
      </section>

      {showParams && (
        <section className="param-drawer">
          <div className="param-grid-2">
            <div className="form-group">
              <label className="form-label">商品名称</label>
              <input
                className="input"
                value={product.name}
                onChange={(e) => onUpdateProduct({ ...product, name: e.target.value })}
              />
            </div>
            <div className="form-group">
              <label className="form-label">产地信息</label>
              <input
                className="input"
                value={product.origin}
                onChange={(e) => onUpdateProduct({ ...product, origin: e.target.value })}
              />
            </div>
            <div className="form-row-2">
              <div className="form-group">
                <label className="form-label">采购成本（元）</label>
                <input
                  type="number"
                  step="0.5"
                  min="1"
                  className="input mono"
                  value={product.unitCost}
                  onChange={(e) =>
                    onUpdateProduct({ ...product, unitCost: Math.max(0.5, Number(e.target.value) || 0) })
                  }
                />
              </div>
              <div className="form-group">
                <label className="form-label">包装物流（元）</label>
                <input
                  type="number"
                  step="0.5"
                  min="0"
                  className="input mono"
                  value={product.shippingCost}
                  onChange={(e) =>
                    onUpdateProduct({ ...product, shippingCost: Math.max(0, Number(e.target.value) || 0) })
                  }
                />
              </div>
            </div>
            <div className="form-group">
              <label className="form-label">包装规格</label>
              <input
                className="input"
                value={product.spec}
                onChange={(e) => onUpdateProduct({ ...product, spec: e.target.value })}
              />
            </div>
            <div className="form-group param-span-full">
              <div className="form-row-2">
                <div>
                  <label className="form-label">平台综合费率（%）</label>
                  <input
                    type="number"
                    step="0.1"
                    min="0"
                    max="30"
                    className="input mono"
                    value={Number((platformFeeRate * 100).toFixed(1))}
                    onChange={(e) =>
                      onUpdateProduct({
                        ...product,
                        platformFeeRate: Math.max(0, Math.min(0.3, (Number(e.target.value) || 0) / 100)),
                      })
                    }
                  />
                </div>
                <div>
                  <label className="form-label">生鲜/履约损耗率（%）</label>
                  <input
                    type="number"
                    step="0.5"
                    min="0"
                    max="30"
                    className="input mono"
                    value={Number((spoilageRate * 100).toFixed(1))}
                    onChange={(e) =>
                      onUpdateProduct({
                        ...product,
                        spoilageRate: Math.max(0, Math.min(0.3, (Number(e.target.value) || 0) / 100)),
                      })
                    }
                  />
                </div>
              </div>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 8 }}>
                {JD_FEE_PRESETS.map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    title={preset.hint}
                    className={`btn btn-sm ${
                      Math.abs(platformFeeRate - preset.rate) < 0.0005 ? 'btn-accent' : 'btn-secondary'
                    }`}
                    onClick={() => onUpdateProduct({ ...product, platformFeeRate: preset.rate })}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
              <div className="form-hint">
                说明：京东 POP 生鲜/食品常规为 2%–5% 运营支持服务费 + 0.6% 交易服务费；2026 春晓达标新商最高享 100% 佣金返还。默认 8.0% 为含促销折让的保守预留上限。
              </div>
            </div>
            <div className="form-group param-span-full">
              <label className="form-label">产品卖点</label>
              <textarea
                className="textarea"
                value={product.sellingPoints}
                onChange={(e) => onUpdateProduct({ ...product, sellingPoints: e.target.value })}
              />
            </div>
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button type="button" className="btn btn-accent btn-sm" onClick={() => runPricing()}>
              应用参数重新核价
            </button>
          </div>
        </section>
      )}

      {!result ? (
        <div className="empty-state">正在读取重庆参考价并计算核价票据…</div>
      ) : (
        <>
          {/* 顶部 4 格等宽数据条 */}
          <section className="metric-strip">
            <div className="metric-cell">
              <div className="metric-label">采购 + 物流硬成本</div>
              <div className="metric-val">¥{hardCost.toFixed(1)}</div>
              <div className="metric-note">
                货品 ¥{product.unitCost.toFixed(1)} + 寄递 ¥{product.shippingCost.toFixed(1)}
              </div>
            </div>
            <div className="metric-cell">
              <div className="metric-label">同类参考价格带</div>
              <div className="metric-val">
                ¥{ragData?.price_band.min_price ?? '-'}–{ragData?.price_band.max_price ?? '-'}
              </div>
              <div className="metric-note">
                中位参考价 ¥{ragData?.price_band.median_price.toFixed(1) ?? '-'}
              </div>
            </div>
            <div className="metric-cell">
              <div className="metric-label">主力建议零售价</div>
              <div className="metric-val metric-val-red">
                ¥{mainTier ? mainTier.price.toFixed(1) : '-'}
              </div>
              <div className="metric-note">可直接修改下方表格单价重算</div>
            </div>
            <div className="metric-cell">
              <div className="metric-label">扣点后预估毛利率</div>
              <div className="metric-val metric-val-green">
                {mainTier?.estimatedMarginPct ?? '-'}%
              </div>
              <div className="metric-note">
                已扣 {(platformFeeRate * 100).toFixed(1)}% 平台费率 + {(spoilageRate * 100).toFixed(1)}% 损耗
              </div>
            </div>
          </section>

          {/* 票据式核价主表（可编辑定价） */}
          <div className="receipt-box" style={{ marginTop: 18 }}>
            <div className="receipt-barcode" aria-hidden="true" />
            <div className="receipt-head">
              <div>
                <div className="receipt-title">
                  商品核价与三档零售价明细表 · {product.name.split('（')[0]}
                </div>
                <div className="mono" style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 2 }}>
                  SPEC: {product.spec} ｜ CHANNEL: {product.targetChannel}
                </div>
              </div>
              <span className="seal-tag">核价票据</span>
            </div>

            <div style={{ marginTop: 12 }}>
              <table className="data-table">
                <thead>
                  <tr>
                    <th style={{ width: 170 }}>档位定位</th>
                    <th style={{ width: 118 }}>建议售价 (可改)</th>
                    <th style={{ width: 92 }}>扣点毛利</th>
                    <th>定价策略与转化建议（点击文字可直接微调）</th>
                  </tr>
                </thead>
                <tbody>
                  {result.pricingTiers.map((tier, idx) => (
                    <tr key={tier.tierName}>
                      <td className="serif" style={{ fontWeight: 700 }}>{tier.tierName}</td>
                      <td>
                        <input
                          type="number"
                          step="0.5"
                          className="table-input mono"
                          style={{ color: 'var(--brand-red)', fontWeight: 600 }}
                          value={tier.price}
                          onChange={(e) => handleTierEdit(idx, 'price', e.target.value)}
                        />
                      </td>
                      <td className="mono" style={{ color: 'var(--green)', fontWeight: 600 }}>
                        {tier.estimatedMarginPct}%
                      </td>
                      <td>
                        <input
                          className="table-input"
                          style={{ fontWeight: 500 }}
                          value={tier.positioning}
                          onChange={(e) => handleTierEdit(idx, 'positioning', e.target.value)}
                        />
                        <input
                          className="table-input"
                          style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}
                          value={tier.conversionTip}
                          onChange={(e) => handleTierEdit(idx, 'conversionTip', e.target.value)}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <hr className="receipt-dashed" />

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 20 }}>
              <div>
                <div className="section-title" style={{ fontSize: 13.5, marginBottom: 6 }}>
                  一、春晓计划新店备忘
                </div>
                <ol style={{ margin: 0, paddingLeft: 18, fontSize: 12.5, color: 'var(--text-secondary)', lineHeight: 1.75 }}>
                  {result.chunxiaoTips.map((tip, i) => (
                    <li key={i}>{tip}</li>
                  ))}
                </ol>
              </div>
              <div>
                <div className="section-title" style={{ fontSize: 13.5, marginBottom: 6 }}>
                  二、风控与合规提示
                </div>
                <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', lineHeight: 1.75 }}>
                  {result.riskWarnings.join(' ')}
                </div>
              </div>
            </div>
          </div>

          {/* 同类公开可比品纯表格 + 数据来源标注 */}
          {ragData && ragData.comparable_skus.length > 0 && (
            <div style={{ marginTop: 22 }}>
              <div className="section-bar">
                <div className="section-title">重庆同类地标 SKU 公开参考价对照</div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <span className="section-sub">BM25 实召回 Top-{ragData.comparable_skus.length}</span>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={handleToggleAllSkus}
                  >
                    {showAllSkus ? '收起全部 20 款' : '查看全部 20 款地标库与来源'}
                  </button>
                </div>
              </div>
              <table className="data-table">
                <thead>
                  <tr>
                    <th>参考商品名称</th>
                    <th>产区与规格</th>
                    <th style={{ width: 155 }}>公开售价 / 单斤</th>
                    <th>数据与标准来源 / 高频风险</th>
                    <th style={{ width: 76, textAlign: 'right' }}>相似度</th>
                  </tr>
                </thead>
                <tbody>
                  {ragData.comparable_skus.map((sku) => (
                    <tr key={sku.sku_id}>
                      <td className="serif" style={{ fontWeight: 700 }}>{sku.product_name}</td>
                      <td style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
                        {sku.origin.split('·')[0]} · {sku.spec}
                      </td>
                      <td className="mono" style={{ fontWeight: 600 }}>
                        ¥{sku.retail_price.toFixed(1)} (¥{sku.price_per_jin.toFixed(1)}/斤)
                      </td>
                      <td style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                        <div>风险：{sku.top_negative_issue}</div>
                        <div className="mono" style={{ fontSize: 11, color: 'var(--green)', marginTop: 2 }}>
                          来源：{sku.data_source}
                        </div>
                      </td>
                      <td className="mono" style={{ textAlign: 'right' }}>
                        {sku.similarity_score}%
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {showAllSkus && (
            <div style={{ marginTop: 18 }}>
              <div className="section-bar">
                <div className="section-title">全库地标参考 SKU 与数据来源明细（GET /api/skus）</div>
                <span className="section-sub">共 {allSkus.length} 条</span>
              </div>
              {loadingAllSkus ? (
                <div className="empty-state">正在读取 SQLite 地标库…</div>
              ) : (
                <table className="data-table">
                  <thead>
                    <tr>
                      <th style={{ width: 82 }}>编号</th>
                      <th>商品与规格</th>
                      <th style={{ width: 145 }}>参考价 / 单斤</th>
                      <th>标准/地标与来源说明</th>
                    </tr>
                  </thead>
                  <tbody>
                    {allSkus.map((sku) => (
                      <tr key={sku.sku_id}>
                        <td className="mono" style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                          {sku.sku_id}
                        </td>
                        <td>
                          <div className="serif" style={{ fontWeight: 700, fontSize: 13 }}>
                            {sku.product_name}
                          </div>
                          <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                            {sku.category} · {sku.spec}
                          </div>
                        </td>
                        <td className="mono" style={{ fontSize: 12 }}>
                          ¥{sku.retail_price.toFixed(1)} (¥{sku.price_per_jin.toFixed(1)}/斤)
                        </td>
                        <td className="mono" style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
                          {sku.data_source}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}

          <div className="next-step-bar">
            <div>
              <div style={{ fontWeight: 600 }}>定价票据核对完成</div>
              <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                下一步进入「买家沙盒」，对当前售价与初版标题做 5 角色买家两轮试测。
              </div>
            </div>
            <button type="button" className="btn btn-accent" onClick={() => onNavigate('sandbox')}>
              前往买家沙盒
            </button>
          </div>
        </>
      )}
    </div>
  );
};
