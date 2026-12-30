import React, { useEffect, useState } from 'react';
import {
  GeoAnalyzeResponse,
  NavPage,
  ProductInput,
  SandboxHistoryItem,
  SandboxRunResponse,
  SavedAsset,
} from '../types';
import {
  fetchSandboxHistory,
  requestGeoAnalyze,
  requestSandboxRun,
} from '../services/backendClient';
import { copyTextSafe, downloadMarkdownFile } from '../utils/exportHelpers';
import { getEffectiveRetailPrice } from '../utils/pricing';

interface SandboxArenaAgentProps {
  product: ProductInput;
  onUpdateProduct: (updated: ProductInput) => void;
  onSaveAsset: (asset: Omit<SavedAsset, 'id' | 'createdAt'>) => void;
  onRunCompleted: () => void;
  onNavigate: (page: NavPage) => void;
}

export const SandboxArenaAgent: React.FC<SandboxArenaAgentProps> = ({
  product,
  onUpdateProduct,
  onSaveAsset,
  onRunCompleted,
  onNavigate,
}) => {
  const defaultTitle = `${product.origin.split('·')[0]} ${product.name.split('（')[0]} ${product.spec}`;
  const defaultPrice = getEffectiveRetailPrice(product);

  const [showParams, setShowParams] = useState(false);
  const [title, setTitle] = useState(defaultTitle);
  const [retailPrice, setRetailPrice] = useState(defaultPrice);
  const [loading, setLoading] = useState(false);
  const [sandboxRes, setSandboxRes] = useState<SandboxRunResponse | null>(null);
  const [geoRes, setGeoRes] = useState<GeoAnalyzeResponse | null>(null);
  const [history, setHistory] = useState<SandboxHistoryItem[]>([]);
  const [savedTip, setSavedTip] = useState(false);
  const [copiedMd, setCopiedMd] = useState(false);

  const runTest = async (
    nextTitle: string,
    nextPrice: number,
    cancelledRef?: { cancelled: boolean }
  ) => {
    setLoading(true);
    setSavedTip(false);
    const [sb, geo] = await Promise.all([
      requestSandboxRun({ product, title: nextTitle, retailPrice: nextPrice }),
      requestGeoAnalyze({ product, retailPrice: nextPrice }),
    ]);
    if (cancelledRef?.cancelled) return;
    setSandboxRes(sb);
    setGeoRes(geo);
    setLoading(false);
    onRunCompleted();
    fetchSandboxHistory().then((rows) => {
      if (!cancelledRef?.cancelled) setHistory(rows.slice(0, 5));
    });
  };

  useEffect(() => {
    const nextTitle = `${product.origin.split('·')[0]} ${product.name.split('（')[0]} ${product.spec}`;
    const nextPrice = getEffectiveRetailPrice(product);
    setTitle(nextTitle);
    setRetailPrice(nextPrice);
    const state = { cancelled: false };
    runTest(nextTitle, nextPrice, state);
    return () => {
      state.cancelled = true;
    };
  }, [product.id]);

  const buildMarkdown = () => {
    if (!sandboxRes) return '';
    return [
      `# 上架前买家沙盒试测报告：${product.name}`,
      `- 试测售价：¥${retailPrice.toFixed(1)}`,
      `- 初版标题：${sandboxRes.initial_title}`,
      `- **修订标题**：${sandboxRes.optimized_title}`,
      `- 模拟下单意愿：**${sandboxRes.round1.conversion_rate_pct}% → ${sandboxRes.round2.conversion_rate_pct}%**（注：模拟意愿分，非真实成交）`,
      `\n## 信任补全要点`,
      ...sandboxRes.mutation_notes.map((n, i) => `${i + 1}. ${n}`),
      `\n## 五类虚拟买家反馈明细`,
      '| 买家画像 | Round 1 | Round 2 | 顾虑变化 |',
      '| :--- | :--- | :--- | :--- |',
      ...sandboxRes.round1.evaluations.map((r1, i) => {
        const r2 = sandboxRes.round2.evaluations[i];
        return `| ${r1.persona_name} | ${r1.score}分(${r1.will_buy ? '下单' : '放弃'}) | ${r2?.score ?? '-'}分(${r2?.will_buy ? '成交' : '观望'}) | 修改前：${r1.quote} / 修改后：${r2?.quote ?? '-'} |`;
      }),
      ...(geoRes
        ? [
            `\n## AI 导购常见问题补丁 (FAQ)`,
            ...geoRes.recommended_faq_schema.map((f) => `- **${f.q}**\n  ${f.a}`),
          ]
        : []),
    ].join('\n');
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
    downloadMarkdownFile(`${product.name.split('（')[0]}-买家沙盒报告.md`, md);
  };

  const handleAdoptAndGoListing = () => {
    if (!sandboxRes) return;
    onUpdateProduct({
      ...product,
      adoptedTitle: sandboxRes.optimized_title,
      sellingPoints: sandboxRes.optimized_selling_points,
      recommendedPrice: retailPrice,
    });
    onNavigate('listing');
  };

  const handleSave = () => {
    if (!sandboxRes) return;
    onSaveAsset({
      type: 'sandbox',
      productName: product.name,
      title: `买家沙盒（模拟意愿 ${sandboxRes.round1.conversion_rate_pct}%→${sandboxRes.round2.conversion_rate_pct}%）`,
      summary: `修订后标题：${sandboxRes.optimized_title}`,
      markdownContent: buildMarkdown(),
    });
    setSavedTip(true);
  };

  return (
    <div className="ops-container">
      <section className="ops-header-strip">
        <div className="ops-title-block">
          <h1 className="ops-title">买家沙盒压测 · {product.name.split('（')[0]}</h1>
          <span className="seal-tag">ROUND 1→2</span>
          <span className="ops-meta">
            试测单价 ¥{retailPrice.toFixed(1)} · 五类异质买家并发仿真
          </span>
        </div>

        <div className="ops-actions">
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => setShowParams((v) => !v)}
          >
            {showParams ? '收起条件' : '修改标题与售价'}
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            disabled={loading}
            onClick={() => runTest(title, retailPrice)}
          >
            {loading ? '试测中...' : '重新跑两轮'}
          </button>
          {sandboxRes && (
            <>
              <button type="button" className="btn btn-secondary btn-sm" onClick={handleCopyMd}>
                {copiedMd ? '已复制 Markdown' : '复制报告 Markdown'}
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
              <label className="form-label">初版商品标题</label>
              <textarea
                className="textarea"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
            </div>
            <div className="form-group">
              <label className="form-label">产品卖点</label>
              <textarea
                className="textarea"
                value={product.sellingPoints}
                onChange={(e) => onUpdateProduct({ ...product, sellingPoints: e.target.value })}
              />
            </div>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label">试测售价（元）</label>
              <input
                type="number"
                step="0.5"
                min="5"
                className="input mono"
                value={retailPrice}
                onChange={(e) => setRetailPrice(Math.max(5, Number(e.target.value) || 0))}
              />
            </div>
            <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'flex-end' }}>
              <button
                type="button"
                className="btn btn-accent btn-sm"
                disabled={loading}
                onClick={() => runTest(title, retailPrice)}
              >
                按新标题和售价复测
              </button>
            </div>
          </div>
        </section>
      )}

      {!sandboxRes ? (
        <div className="empty-state">正在汇总五类模拟买家反馈…</div>
      ) : (
        <>
          {/* 顶部 Round 1 -> Round 2 对比票据框（方便路演局部放大截图） */}
          <section className="receipt-box" style={{ marginTop: 16 }}>
            <div className="receipt-head">
              <div>
                <div className="receipt-title">
                  Round 1 初版压测 → Round 2 补全保障后复测对比
                </div>
                <div className="mono" style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 2 }}>
                  注：以下为 5 类虚拟买家模拟意愿分，非真实线上成交转化率 · 执行引擎：{sandboxRes.execution_mode}
                </div>
              </div>
              <span className="seal-tag seal-tag-solid">复测通过</span>
            </div>

            <div className="metric-strip" style={{ marginTop: 12 }}>
              <div className="metric-cell">
                <div className="metric-label">Round 1 模拟下单意愿</div>
                <div className="metric-val">
                  {sandboxRes.round1.conversion_rate_pct}%
                </div>
                <div className="metric-note">
                  平均得分 {sandboxRes.round1.avg_score} / 100
                </div>
              </div>
              <div className="metric-cell">
                <div className="metric-label">Round 2 模拟下单意愿</div>
                <div className="metric-val metric-val-red">
                  {sandboxRes.round2.conversion_rate_pct}%
                </div>
                <div className="metric-note">
                  平均得分跃升至 {sandboxRes.round2.avg_score} / 100
                </div>
              </div>
              <div className="metric-cell">
                <div className="metric-label">模拟点击意愿</div>
                <div className="metric-val metric-val-green">
                  {sandboxRes.round1.click_rate_pct}% → {sandboxRes.round2.click_rate_pct}%
                </div>
                <div className="metric-note">按首屏标题与价格吸引力评估</div>
              </div>
              <div className="metric-cell">
                <div className="metric-label">同类参考价格带</div>
                <div className="metric-val">¥{sandboxRes.rag_price_band.median_price}</div>
                <div className="metric-note">
                  区间 ¥{sandboxRes.rag_price_band.min_price}–¥{sandboxRes.rag_price_band.max_price}
                </div>
              </div>
            </div>

            <hr className="receipt-dashed" />

            <table className="data-table">
              <tbody>
                <tr>
                  <td className="mono" style={{ width: 110, color: 'var(--text-muted)' }}>ROUND 1 原拟</td>
                  <td style={{ color: 'var(--text-muted)', textDecoration: 'line-through' }}>
                    {sandboxRes.initial_title}
                  </td>
                </tr>
                <tr>
                  <td className="mono" style={{ width: 110, color: 'var(--brand-red)', fontWeight: 600 }}>
                    ROUND 2 修订
                  </td>
                  <td style={{ fontWeight: 600 }}>{sandboxRes.optimized_title}</td>
                </tr>
                <tr>
                  <td className="mono" style={{ width: 110, color: 'var(--green)', fontWeight: 600 }}>
                    信任补丁项
                  </td>
                  <td style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
                    {sandboxRes.mutation_notes.join(' ｜ ')}
                  </td>
                </tr>
              </tbody>
            </table>
          </section>

          {/* 5 类虚拟买家纯表格（红/绿圆点标记，无卡片与图标） */}
          <div style={{ marginTop: 22 }}>
            <div className="section-bar">
              <div className="section-title">五类买家并发试测明细</div>
              <span className="section-sub">每行记录改写前后具体顾虑与态度反转</span>
            </div>
            <table className="data-table">
              <thead>
                <tr>
                  <th style={{ width: 150 }}>买家画像</th>
                  <th style={{ width: 110 }}>修改前</th>
                  <th style={{ width: 110 }}>修改后</th>
                  <th>买家顾虑与态度变化原文</th>
                </tr>
              </thead>
              <tbody>
                {sandboxRes.round1.evaluations.map((r1, idx) => {
                  const r2 = sandboxRes.round2.evaluations[idx];
                  return (
                    <tr key={r1.persona_id}>
                      <td>
                        <div className="serif" style={{ fontWeight: 700 }}>{r1.persona_name}</div>
                        <div className="mono" style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>
                          {r1.persona_tag}
                        </div>
                      </td>
                      <td>
                        <div className="mono" style={{ fontWeight: 600 }}>{r1.score} 分</div>
                        <span className="dot-label" style={{ marginTop: 3 }}>
                          <span
                            className="dot-sm"
                            style={{ background: r1.will_buy ? 'var(--green)' : 'var(--brand-red)' }}
                          />
                          {r1.will_buy ? '下单' : '放弃'}
                        </span>
                      </td>
                      <td>
                        <div className="mono" style={{ fontWeight: 600, color: 'var(--green)' }}>
                          {r2?.score ?? '-'} 分
                        </div>
                        <span className="dot-label" style={{ marginTop: 3 }}>
                          <span
                            className="dot-sm"
                            style={{ background: r2?.will_buy ? 'var(--green)' : '#D97706' }}
                          />
                          {r2?.will_buy ? '成交' : '观望'}
                        </span>
                      </td>
                      <td>
                        <div style={{ fontSize: 12.5, color: 'var(--text-muted)', marginBottom: 4 }}>
                          修改前：{r1.quote}
                        </div>
                        <div style={{ fontSize: 13 }}>
                          修改后：{r2?.quote}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* 常见问答（表格呈现） */}
          {geoRes && (
            <div style={{ marginTop: 22 }}>
              <div className="section-bar">
                <div className="section-title">
                  AI 导购推荐补丁 · 详情页底部结构化 FAQ
                  <span className="seal-tag seal-tag-green">
                    推荐可见度 {geoRes.geo_score}分
                  </span>
                </div>
                <span className="section-sub">补全产区/净重/售后，避免大模型推荐遗漏</span>
              </div>
              <table className="data-table">
                <thead>
                  <tr>
                    <th style={{ width: 280 }}>买家 / AI 导购高频问题</th>
                    <th>标准作答文案（可放入详情页底部）</th>
                  </tr>
                </thead>
                <tbody>
                  {geoRes.recommended_faq_schema.map((faq) => (
                    <tr key={faq.q}>
                      <td style={{ fontWeight: 600 }}>{faq.q}</td>
                      <td style={{ color: 'var(--text-secondary)' }}>{faq.a}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* 执行 Trace 与最近 SQLite 历史记录 */}
          {sandboxRes.traces && sandboxRes.traces.length > 0 && (
            <div style={{ marginTop: 22 }}>
              <div className="section-bar">
                <div className="section-title">后端执行链路 Trace（总耗时 {sandboxRes.total_latency_ms} ms）</div>
                <span className="section-sub">来源：{sandboxRes.source === 'backend' ? 'FastAPI :8000' : '前端离线兜底'}</span>
              </div>
              <table className="data-table">
                <thead>
                  <tr>
                    <th style={{ width: 220 }}>执行步骤</th>
                    <th style={{ width: 92 }}>耗时</th>
                    <th>执行明细</th>
                  </tr>
                </thead>
                <tbody>
                  {sandboxRes.traces.map((tr) => (
                    <tr key={tr.step}>
                      <td className="mono" style={{ fontWeight: 600 }}>{tr.step}</td>
                      <td className="mono" style={{ color: 'var(--green)' }}>{tr.duration_ms} ms</td>
                      <td style={{ color: 'var(--text-secondary)' }}>{tr.detail}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {history.length > 0 && (
            <div style={{ marginTop: 22 }}>
              <div className="section-bar">
                <div className="section-title">SQLite 最近试测持久化记录</div>
                <span className="section-sub">展示最近 {history.length} 条</span>
              </div>
              <table className="data-table">
                <thead>
                  <tr>
                    <th style={{ width: 56 }}>ID</th>
                    <th>商品与售价</th>
                    <th style={{ width: 150 }}>模拟下单意愿变化</th>
                    <th style={{ width: 130 }}>模式 / 耗时</th>
                    <th style={{ width: 150 }}>时间</th>
                  </tr>
                </thead>
                <tbody>
                  {history.map((item) => (
                    <tr key={item.id}>
                      <td className="mono" style={{ color: 'var(--text-muted)' }}>#{item.id}</td>
                      <td>
                        <div className="serif" style={{ fontWeight: 700 }}>{item.product_name.split('（')[0]}</div>
                        <div className="mono" style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                          ¥{item.retail_price.toFixed(1)} · {item.optimized_title.slice(0, 26)}…
                        </div>
                      </td>
                      <td className="mono" style={{ color: 'var(--brand-red)', fontWeight: 600 }}>
                        {item.r1_conv_rate}% → {item.r2_conv_rate}%
                      </td>
                      <td className="mono" style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
                        {item.execution_mode} · {item.total_latency_ms}ms
                      </td>
                      <td className="mono" style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                        {item.created_at}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div className="next-step-bar">
            <div>
              <div style={{ fontWeight: 600 }}>买家试测与信任条款已确认</div>
              <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                可将本轮修订标题、卖点与售价一键带入「主图与详情」，自动置顶展示。
              </div>
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <button type="button" className="btn btn-secondary" onClick={() => onNavigate('listing')}>
                直接前往详情页
              </button>
              <button type="button" className="btn btn-accent" onClick={handleAdoptAndGoListing}>
                采纳修订标题与卖点 → 前往详情页
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
