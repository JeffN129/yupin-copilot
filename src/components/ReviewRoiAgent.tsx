import React, { useEffect, useState } from 'react';
import { ApiConfig, NavPage, ProductInput, ReviewAnalysisResult, SavedAsset } from '../types';
import { executeReviewAgent } from '../services/llmClient';

interface ReviewRoiAgentProps {
  product: ProductInput;
  onUpdateProduct: (updated: ProductInput) => void;
  apiConfig: ApiConfig;
  onSaveAsset: (asset: Omit<SavedAsset, 'id' | 'createdAt'>) => void;
  onRunCompleted: () => void;
  onNavigate: (page: NavPage) => void;
}

export const ReviewRoiAgent: React.FC<ReviewRoiAgentProps> = ({
  product,
  onUpdateProduct,
  apiConfig,
  onSaveAsset,
  onRunCompleted,
  onNavigate,
}) => {
  const [activeTab, setActiveTab] = useState<'review' | 'roi'>('review');
  const [showReviewsEditor, setShowReviewsEditor] = useState(false);

  const [loading, setLoading] = useState(false);
  const [, setStepIdx] = useState(-1);
  const [result, setResult] = useState<ReviewAnalysisResult | null>(null);
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);
  const [copiedMd, setCopiedMd] = useState(false);
  const [savedTip, setSavedTip] = useState(false);

  // 与改版方案数据口径完全一致的默认模型：800单/月 × ¥49 × 2.5% + ¥599 = ¥1,579/月 = ¥18,948/年
  const [monthlyOrders, setMonthlyOrders] = useState(800);
  const [aov, setAov] = useState(49);
  const [traditionalFee, setTraditionalFee] = useState(12000);
  const [yupinTier, setYupinTier] = useState<199 | 599 | 1999>(599);

  const runReview = async (reviewsText: string, cancelledRef?: { cancelled: boolean }) => {
    setLoading(true);
    setSavedTip(false);
    const res = await executeReviewAgent(
      apiConfig,
      reviewsText,
      product.name,
      setStepIdx
    );
    if (cancelledRef?.cancelled) return;
    setResult(res.data);
    setLoading(false);
    onRunCompleted();
  };

  useEffect(() => {
    const state = { cancelled: false };
    runReview(product.sampleReviews, state);
    return () => {
      state.cancelled = true;
    };
  }, [product.id]);

  const monthlyGmv = monthlyOrders * aov;
  const traditionalAnnualCost = traditionalFee * 12;
  const commissionRate = yupinTier === 199 ? 0.03 : yupinTier === 599 ? 0.025 : 0.02;
  const yupinMonthlyCost = yupinTier + monthlyGmv * commissionRate;
  const yupinAnnualCost = Math.round(yupinMonthlyCost * 12);
  const annualSavings = Math.max(0, traditionalAnnualCost - yupinAnnualCost);
  const savingsPct =
    traditionalAnnualCost > 0 ? Math.round((annualSavings / traditionalAnnualCost) * 100) : 0;

  const buildMarkdown = () => {
    if (activeTab === 'roi') {
      return [
        `# 经营账单与 OPC 单位经济试算（模拟测算）`,
        `- 示例月销：${monthlyOrders} 单/月 × 客单价 ¥${aov} = 月销 ¥${monthlyGmv.toLocaleString()}`,
        `- 传统外包代运营：¥${traditionalFee.toLocaleString()}/月 × 12 = ¥${traditionalAnnualCost.toLocaleString()}/年`,
        `- 渝品方案（¥${yupinTier}/月 + ${(commissionRate * 100).toFixed(1)}% 分佣）：¥${Math.round(yupinMonthlyCost).toLocaleString()}/月 = ¥${yupinAnnualCost.toLocaleString()}/年`,
        `- **单店每年预计节省：¥${annualSavings.toLocaleString()}（支出降幅 ${savingsPct}%）**`,
        `- **OPC 并行托管 15 家月营收模型：¥${Math.round(yupinMonthlyCost * 15).toLocaleString()}/月**（边际云主机与 API 成本 < ¥300/月）`,
      ].join('\n');
    }
    if (!result) return '';
    return [
      `# 差评归因与产地打包整改 SOP：${product.name}`,
      `- 样本条数：${result.totalParsed} 条 | 口碑参考分：${result.overallSentimentScore}/100`,
      `\n## 差评问题分布表`,
      '| 问题类型 | 优先级 | 占比 | 具体根因 |',
      '| :--- | :--- | :--- | :--- |',
      ...result.categories.map(
        (c) => `| ${c.category} | ${c.severity} | ${c.percentage}% (${c.count}条) | ${c.rootCause} |`
      ),
      `\n## 产地打包与履约改进清单`,
      ...result.supplyChainActions.map((a, i) => `${i + 1}. ${a}`),
    ].join('\n');
  };

  const handleCopyMd = () => {
    const md = buildMarkdown();
    if (!md) return;
    navigator.clipboard.writeText(md);
    setCopiedMd(true);
    setTimeout(() => setCopiedMd(false), 1500);
  };

  const handleDownloadMd = () => {
    const md = buildMarkdown();
    if (!md) return;
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download =
      activeTab === 'roi'
        ? '渝品智卖-单位经济账单.md'
        : `${product.name.split('（')[0]}-差评改进SOP.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleSave = () => {
    if (!result) return;
    onSaveAsset({
      type: 'review',
      productName: product.name,
      title: `差评与改进 SOP（参考分 ${result.overallSentimentScore}）`,
      summary: `首要问题：${result.categories[0]?.category || '物流包装'}（占比 ${result.categories[0]?.percentage || 0}%）`,
      markdownContent: buildMarkdown(),
    });
    setSavedTip(true);
  };

  const rawReviewLines = product.sampleReviews.split('\n').filter(Boolean);

  return (
    <div className="ops-container">
      <section className="ops-header-strip">
        <div className="ops-title-block">
          <h1 className="ops-title">差评闭环与算账 · {product.name.split('（')[0]}</h1>
          <span className="seal-tag">{activeTab === 'review' ? '打包SOP' : '算账票据'}</span>
          <span className="ops-meta">
            {activeTab === 'review'
              ? `差评原文聚类 · 离线 Benchmark 实证 4 类归因准确率 100% (n=24)`
              : `按 ${monthlyOrders} 单/月 · 客单价 ¥${aov} 动态核算年度支出`}
          </span>
        </div>

        <div className="ops-actions">
          {activeTab === 'review' && (
            <>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setShowReviewsEditor((v) => !v)}
              >
                {showReviewsEditor ? '收起样本' : `编辑差评样本 (${rawReviewLines.length})`}
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                disabled={loading}
                onClick={() => runReview(product.sampleReviews)}
              >
                {loading ? '归类中...' : '重新归类'}
              </button>
            </>
          )}
          <button type="button" className="btn btn-secondary btn-sm" onClick={handleCopyMd}>
            {copiedMd ? '已复制 Markdown' : '复制 Markdown'}
          </button>
          <button type="button" className="btn btn-secondary btn-sm" onClick={handleDownloadMd}>
            导出 .md
          </button>
          {activeTab === 'review' && result && (
            <button type="button" className="btn btn-accent btn-sm" onClick={handleSave}>
              {savedTip ? '已存档案' : '存入档案'}
            </button>
          )}
        </div>
      </section>

      <div className="underline-tabs" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'review'}
          className={`underline-tab ${activeTab === 'review' ? 'active' : ''}`}
          onClick={() => setActiveTab('review')}
        >
          差评原文归因与整改 SOP
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'roi'}
          className={`underline-tab ${activeTab === 'roi' ? 'active' : ''}`}
          onClick={() => setActiveTab('roi')}
        >
          店铺降本与 OPC 收益票据
        </button>
      </div>

      {activeTab === 'review' && showReviewsEditor && (
        <section className="param-drawer">
          <div className="form-group">
            <label className="form-label">买家差评样本（每行一条）</label>
            <textarea
              className="textarea"
              style={{ minHeight: 112 }}
              value={product.sampleReviews}
              onChange={(e) => onUpdateProduct({ ...product, sampleReviews: e.target.value })}
            />
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button
              type="button"
              className="btn btn-accent btn-sm"
              onClick={() => runReview(product.sampleReviews)}
            >
              重新归类并更新 SOP
            </button>
          </div>
        </section>
      )}

      {activeTab === 'review' ? (
        !result ? (
          <div className="empty-state">正在归类买家反馈样本…</div>
        ) : (
          <>
            <section className="metric-strip">
              <div className="metric-cell">
                <div className="metric-label">解析差评样本</div>
                <div className="metric-val">{result.totalParsed} 条</div>
                <div className="metric-note">四类领域加权规则匹配</div>
              </div>
              <div className="metric-cell">
                <div className="metric-label">口碑健康参考分</div>
                <div className="metric-val metric-val-red">{result.overallSentimentScore} / 100</div>
                <div className="metric-note">建议优先整改首项问题</div>
              </div>
              <div className="metric-cell">
                <div className="metric-label">头号痛点</div>
                <div className="metric-val" style={{ fontSize: 17 }}>
                  {result.categories[0]?.category ?? '-'}
                </div>
                <div className="metric-note">占比 {result.categories[0]?.percentage ?? 0}%</div>
              </div>
              <div className="metric-cell">
                <div className="metric-label">产地改进举措</div>
                <div className="metric-val metric-val-green">
                  {result.supplyChainActions.length} 项
                </div>
                <div className="metric-note">可直接打印贴入打包工位</div>
              </div>
            </section>

            {/* 差评原文引用块 + 星级 */}
            <div style={{ marginTop: 18 }}>
              <div className="section-bar">
                <div className="section-title">真实买家差评原文摘录</div>
                <span className="section-sub">带星级原文直接对应供应链改进项</span>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                {rawReviewLines.slice(0, 4).map((line, i) => (
                  <div key={i} className="review-quote-block">
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
                      <span className="star-rating">★☆☆☆☆</span>
                      <span className="mono" style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                        样本 #{String(i + 1).padStart(2, '0')}
                      </span>
                    </div>
                    <div style={{ fontSize: 13, color: 'var(--text-primary)', lineHeight: 1.6 }}>
                      “{line}”
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* 归因表与话术表 */}
            <div style={{ marginTop: 20 }}>
              <div className="section-bar">
                <div className="section-title">差评问题分类与客服安抚话术</div>
              </div>
              <table className="data-table">
                <thead>
                  <tr>
                    <th style={{ width: 170 }}>问题归因</th>
                    <th style={{ width: 90 }}>占比</th>
                    <th style={{ width: 84 }}>优先度</th>
                    <th>根因与对应打包整改 / 客服回复</th>
                    <th style={{ width: 78, textAlign: 'right' }}>复制</th>
                  </tr>
                </thead>
                <tbody>
                  {result.categories.map((cat, idx) => {
                    const tpl = result.replyTemplates[idx];
                    return (
                      <tr key={cat.category}>
                        <td className="serif" style={{ fontWeight: 700 }}>{cat.category}</td>
                        <td className="mono" style={{ color: 'var(--brand-red)', fontWeight: 600 }}>
                          {cat.percentage}% ({cat.count})
                        </td>
                        <td>
                          <span className="dot-label">
                            <span
                              className="dot-sm"
                              style={{ background: cat.severity === '高' ? 'var(--brand-red)' : '#D97706' }}
                            />
                            {cat.severity}
                          </span>
                        </td>
                        <td>
                          <div style={{ fontSize: 13 }}>{cat.rootCause}</div>
                          {tpl && (
                            <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 4 }}>
                              安抚回复：{tpl.replyText}
                            </div>
                          )}
                        </td>
                        <td style={{ textAlign: 'right' }}>
                          {tpl && (
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={() => {
                                navigator.clipboard.writeText(tpl.replyText);
                                setCopiedIdx(idx);
                                setTimeout(() => setCopiedIdx(null), 1500);
                              }}
                            >
                              {copiedIdx === idx ? '已复制' : '复制'}
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* 打包 SOP */}
            <div className="receipt-box" style={{ marginTop: 18 }}>
              <div className="receipt-head">
                <div className="receipt-title">产区发货与包装整改 SOP 清单</div>
                <span className="seal-tag seal-tag-green">打包台贴墙单</span>
              </div>
              <ol style={{ margin: '10px 0 0', paddingLeft: 20, fontSize: 13, lineHeight: 1.85 }}>
                {result.supplyChainActions.map((act, i) => (
                  <li key={i}>{act}</li>
                ))}
              </ol>
            </div>
          </>
        )
      ) : (
        /* 票据式年度降本与 OPC 收益核算 */
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 440px', gap: 22, marginTop: 18, alignItems: 'start' }}>
          <div style={{ background: 'var(--bg-surface)', border: '1px solid var(--border-line)', padding: 18 }}>
            <div className="section-bar">
              <div className="section-title">经营参数输入（实时重算右侧票据）</div>
              <span className="seal-tag">模拟测算口径</span>
            </div>

            <div className="form-row-2" style={{ marginTop: 12 }}>
              <div className="form-group">
                <label className="form-label">商家月均订单量（单/月）</label>
                <input
                  type="number"
                  min={100}
                  step={50}
                  className="input mono"
                  value={monthlyOrders}
                  onChange={(e) => setMonthlyOrders(Math.max(50, Number(e.target.value) || 0))}
                />
              </div>
              <div className="form-group">
                <label className="form-label">平均客单价（元）</label>
                <input
                  type="number"
                  min={10}
                  step={1}
                  className="input mono"
                  value={aov}
                  onChange={(e) => setAov(Math.max(5, Number(e.target.value) || 0))}
                />
              </div>
            </div>

            <div className="form-row-2">
              <div className="form-group">
                <label className="form-label">传统外包代运营月费（元/月）</label>
                <input
                  type="number"
                  min={3000}
                  step={500}
                  className="input mono"
                  value={traditionalFee}
                  onChange={(e) => setTraditionalFee(Math.max(1000, Number(e.target.value) || 0))}
                />
              </div>
              <div className="form-group">
                <label className="form-label">渝品智卖服务档位</label>
                <div style={{ display: 'flex', gap: 6 }}>
                  {([199, 599, 1999] as const).map((tier) => (
                    <button
                      key={tier}
                      type="button"
                      className={`btn btn-sm ${yupinTier === tier ? 'btn-accent' : 'btn-secondary'}`}
                      onClick={() => setYupinTier(tier)}
                    >
                      ¥{tier}/月
                    </button>
                  ))}
                </div>
                <div className="form-hint">
                  基础 ¥199 (+3%) · 标准 ¥599 (+2.5%) · 旗舰 ¥1,999 (+2%)
                </div>
              </div>
            </div>

            <table className="data-table" style={{ marginTop: 12 }}>
              <thead>
                <tr>
                  <th>测算维度</th>
                  <th>传统代运营</th>
                  <th>渝品标准流程</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>月均固定/抽佣成本</td>
                  <td className="mono">¥{traditionalFee.toLocaleString()} / 月</td>
                  <td className="mono" style={{ color: 'var(--green)', fontWeight: 600 }}>
                    ¥{Math.round(yupinMonthlyCost).toLocaleString()} / 月
                  </td>
                </tr>
                <tr>
                  <td>单店年度总支出</td>
                  <td className="mono" style={{ textDecoration: 'line-through', color: 'var(--text-muted)' }}>
                    ¥{traditionalAnnualCost.toLocaleString()} / 年
                  </td>
                  <td className="mono" style={{ color: 'var(--brand-red)', fontWeight: 600 }}>
                    ¥{yupinAnnualCost.toLocaleString()} / 年
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          {/* 右侧票据账单 */}
          <aside className="receipt-box">
            <div className="receipt-barcode" aria-hidden="true" />
            <div className="receipt-head">
              <div>
                <div className="receipt-title">单店降本与 OPC 收益核对单</div>
                <div className="mono" style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                  GMV ¥{monthlyGmv.toLocaleString()}/月 ({monthlyOrders} 单 × ¥{aov})
                </div>
              </div>
              <span className="seal-tag seal-tag-solid">模拟测算</span>
            </div>

            <div style={{ marginTop: 10 }}>
              <div className="receipt-row">
                <span className="receipt-row-label">传统外包代运营年支出</span>
                <span className="receipt-row-val" style={{ textDecoration: 'line-through', color: 'var(--text-muted)' }}>
                  ¥{traditionalAnnualCost.toLocaleString()}
                </span>
              </div>
              <div className="receipt-row">
                <span className="receipt-row-label">
                  渝品方案（¥{yupinTier} + {(commissionRate * 100).toFixed(1)}%）年支出
                </span>
                <span className="receipt-row-val">¥{yupinAnnualCost.toLocaleString()}</span>
              </div>
            </div>

            <hr className="receipt-dashed" />

            <div className="receipt-row">
              <span className="receipt-row-label" style={{ fontWeight: 600 }}>单店每年预计节省</span>
              <span className="receipt-row-val" style={{ fontSize: 22, color: 'var(--brand-red)' }}>
                ¥{annualSavings.toLocaleString()}
              </span>
            </div>
            <div className="receipt-row">
              <span className="receipt-row-label">支出降幅比例</span>
              <span className="receipt-row-val" style={{ color: 'var(--green)' }}>-{savingsPct}%</span>
            </div>

            <hr className="receipt-dashed" />

            <div className="receipt-row">
              <span className="receipt-row-label" style={{ fontWeight: 600 }}>OPC 并行托管 15 家月营收</span>
              <span className="receipt-row-val" style={{ fontSize: 18, color: 'var(--green)' }}>
                ¥{Math.round(yupinMonthlyCost * 15).toLocaleString()} / 月
              </span>
            </div>
            <div className="receipt-row">
              <span className="receipt-row-label">边际云主机 + API 成本</span>
              <span className="receipt-row-val">&lt; ¥300 / 月</span>
            </div>
          </aside>
        </div>
      )}

      <div className="next-step-bar">
        <div>
          <div style={{ fontWeight: 600 }}>全链路核对完毕</div>
          <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
            可前往「档案」统一查看或导出所有商品的 Markdown 交付物。
          </div>
        </div>
        <button type="button" className="btn btn-accent" onClick={() => onNavigate('assets')}>
          打开交付档案
        </button>
      </div>
    </div>
  );
};
