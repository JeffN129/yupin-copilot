import React, { useEffect, useState } from 'react';
import { ApiConfig, NavPage, ProductInput, SavedAsset, ScriptResult } from '../types';
import { executeScriptAgent } from '../services/llmClient';

interface ScriptAgentProps {
  product: ProductInput;
  onUpdateProduct: (updated: ProductInput) => void;
  apiConfig: ApiConfig;
  onSaveAsset: (asset: Omit<SavedAsset, 'id' | 'createdAt'>) => void;
  onRunCompleted: () => void;
  onNavigate: (page: NavPage) => void;
}

const FORMATS = [
  '产地溯源短视频（45秒高完播）',
  '宿舍/办公室开箱测评短视频（45秒）',
  '京东直播间 5 分钟循环逼单脚本',
];

const FORMAT_SHORT: Record<string, string> = {
  '产地溯源短视频（45秒高完播）': '产地溯源短片 (45s)',
  '宿舍/办公室开箱测评短视频（45秒）': '开箱测评短片 (45s)',
  '京东直播间 5 分钟循环逼单脚本': '直播间讲解手卡 (5min)',
};

export const ScriptAgent: React.FC<ScriptAgentProps> = ({
  product,
  onUpdateProduct,
  apiConfig,
  onSaveAsset,
  onRunCompleted,
  onNavigate,
}) => {
  const [showParams, setShowParams] = useState(false);
  const [scriptFormat, setScriptFormat] = useState(FORMATS[0]);
  const [loading, setLoading] = useState(false);
  const [, setStepIdx] = useState(-1);
  const [result, setResult] = useState<ScriptResult | null>(null);
  const [copied, setCopied] = useState(false);
  const [savedTip, setSavedTip] = useState(false);

  const runScript = async (nextFormat: string, cancelledRef?: { cancelled: boolean }) => {
    setLoading(true);
    setSavedTip(false);
    const res = await executeScriptAgent(apiConfig, product, nextFormat, setStepIdx);
    if (cancelledRef?.cancelled) return;
    setResult(res.data);
    setLoading(false);
    onRunCompleted();
  };

  useEffect(() => {
    const state = { cancelled: false };
    runScript(scriptFormat, state);
    return () => {
      state.cancelled = true;
    };
  }, [product.id, scriptFormat]);

  const handleSceneEdit = (
    idx: number,
    field: 'visual' | 'voiceover' | 'subtitleHook',
    val: string
  ) => {
    if (!result) return;
    const nextScenes = result.scenes.map((s, i) => (i === idx ? { ...s, [field]: val } : s));
    setResult({ ...result, scenes: nextScenes });
  };

  const buildMarkdown = (res: ScriptResult) =>
    [
      `# 拍摄分镜表：${product.name}（${res.scriptType}）`,
      `- 时长：${res.durationLabel} | 背景音建议：${res.bgmStyle}`,
      `\n## 分镜与口播明细`,
      '| 时间段 | 段落 | 画面内容 | 口播台词 | 屏幕字幕 |',
      '| :--- | :--- | :--- | :--- | :--- |',
      ...res.scenes.map(
        (s) => `| ${s.timeRange} | ${s.phase} | ${s.visual} | ${s.voiceover} | ${s.subtitleHook} |`
      ),
      `\n## 直播间手卡要点`,
      `- 开场留人：${res.livePitchCard.openingHook}`,
      `- 打消顾虑：${res.livePitchCard.painPointStrike}`,
      `- 下单引导：${res.livePitchCard.closingUrgency}`,
    ].join('\n');

  const handleCopyAll = () => {
    if (!result) return;
    navigator.clipboard.writeText(buildMarkdown(result));
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const handleDownloadMd = () => {
    if (!result) return;
    const blob = new Blob([buildMarkdown(result)], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${product.name.split('（')[0]}-拍摄分镜脚本.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleSave = () => {
    if (!result) return;
    onSaveAsset({
      type: 'script',
      productName: product.name,
      title: `${FORMAT_SHORT[scriptFormat] ?? result.scriptType}`,
      summary: result.scenes[0]?.voiceover.slice(0, 56) + '...',
      markdownContent: buildMarkdown(result),
    });
    setSavedTip(true);
  };

  return (
    <div className="ops-container">
      <section className="ops-header-strip">
        <div className="ops-title-block">
          <h1 className="ops-title">拍摄分镜表 · {product.name.split('（')[0]}</h1>
          <span className="seal-tag">可编辑分镜</span>
          <span className="ops-meta">
            {result ? `${result.durationLabel} · ${result.bgmStyle}` : product.spec}
          </span>
        </div>

        <div className="ops-actions">
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => setShowParams((v) => !v)}
          >
            {showParams ? '收起卖点' : '微调风味卖点'}
          </button>
          {result && (
            <>
              <button type="button" className="btn btn-secondary btn-sm" onClick={handleCopyAll}>
                {copied ? '已复制 Markdown' : '复制脚本 Markdown'}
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

      <div className="underline-tabs" role="tablist">
        {FORMATS.map((fmt) => (
          <button
            key={fmt}
            type="button"
            role="tab"
            aria-selected={scriptFormat === fmt}
            className={`underline-tab ${scriptFormat === fmt ? 'active' : ''}`}
            onClick={() => setScriptFormat(fmt)}
          >
            {FORMAT_SHORT[fmt] ?? fmt}
          </button>
        ))}
      </div>

      {showParams && (
        <section className="param-drawer">
          <div className="form-group">
            <label className="form-label">商品卖点输入</label>
            <textarea
              className="textarea"
              value={product.sellingPoints}
              onChange={(e) => onUpdateProduct({ ...product, sellingPoints: e.target.value })}
            />
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button
              type="button"
              className="btn btn-accent btn-sm"
              disabled={loading}
              onClick={() => runScript(scriptFormat)}
            >
              重新编排分镜
            </button>
          </div>
        </section>
      )}

      {!result ? (
        <div className="empty-state">正在整理分镜画面与口播台词…</div>
      ) : (
        <>
          <div style={{ marginTop: 18 }}>
            <div className="section-bar">
              <div className="section-title">分镜与口播台词（点击单元格可直接改字）</div>
              <span className="section-sub">{result.durationLabel}</span>
            </div>

            <table className="data-table">
              <thead>
                <tr>
                  <th style={{ width: 96 }}>时间码</th>
                  <th style={{ width: 120 }}>景别/段落</th>
                  <th style={{ width: 260 }}>画面拍摄内容</th>
                  <th>口播台词与字幕要点</th>
                </tr>
              </thead>
              <tbody>
                {result.scenes.map((sc, idx) => (
                  <tr key={sc.timeRange}>
                    <td className="mono" style={{ fontWeight: 600, color: 'var(--brand-red)', whiteSpace: 'nowrap' }}>
                      {sc.timeRange}
                    </td>
                    <td className="serif" style={{ fontWeight: 700 }}>{sc.phase}</td>
                    <td>
                      <textarea
                        className="table-input"
                        rows={2}
                        style={{ color: 'var(--text-secondary)', resize: 'vertical' }}
                        value={sc.visual}
                        onChange={(e) => handleSceneEdit(idx, 'visual', e.target.value)}
                      />
                    </td>
                    <td>
                      <textarea
                        className="table-input"
                        rows={2}
                        style={{ fontWeight: 500, resize: 'vertical' }}
                        value={sc.voiceover}
                        onChange={(e) => handleSceneEdit(idx, 'voiceover', e.target.value)}
                      />
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 3 }}>
                        <span className="mono" style={{ fontSize: 11, color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>
                          字幕:
                        </span>
                        <input
                          className="table-input"
                          style={{ fontSize: 12, color: 'var(--text-muted)' }}
                          value={sc.subtitleHook}
                          onChange={(e) => handleSceneEdit(idx, 'subtitleHook', e.target.value)}
                        />
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="receipt-box" style={{ marginTop: 18 }}>
            <div className="receipt-head">
              <div className="receipt-title">直播间 30 秒循环口播手卡</div>
              <span className="seal-tag seal-tag-dark">现场手卡</span>
            </div>
            <table className="data-table" style={{ marginTop: 10 }}>
              <tbody>
                <tr>
                  <td style={{ width: 110, fontWeight: 600 }}>一、开场留人</td>
                  <td>{result.livePitchCard.openingHook}</td>
                </tr>
                <tr>
                  <td style={{ width: 110, fontWeight: 600 }}>二、打消顾虑</td>
                  <td>{result.livePitchCard.painPointStrike}</td>
                </tr>
                <tr>
                  <td style={{ width: 110, fontWeight: 600, color: 'var(--brand-red)' }}>三、下单引导</td>
                  <td>{result.livePitchCard.closingUrgency}</td>
                </tr>
              </tbody>
            </table>
          </div>

          <div className="next-step-bar">
            <div>
              <div style={{ fontWeight: 600 }}>拍摄与直播脚本已备妥</div>
              <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                最后一步进入「差评与算账」，核对历史差评改进 SOP 与年度经营账单。
              </div>
            </div>
            <button type="button" className="btn btn-accent" onClick={() => onNavigate('review')}>
              前往差评与算账
            </button>
          </div>
        </>
      )}
    </div>
  );
};
