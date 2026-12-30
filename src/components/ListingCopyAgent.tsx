import React, { useEffect, useRef, useState } from 'react';
import { ApiConfig, ListingResult, NavPage, ProductInput, SavedAsset } from '../types';
import { executeListingAgent } from '../services/llmClient';
import { copyTextSafe, downloadMarkdownFile } from '../utils/exportHelpers';
import { getEffectiveRetailPrice } from '../utils/pricing';

interface ListingCopyAgentProps {
  product: ProductInput;
  onUpdateProduct: (updated: ProductInput) => void;
  apiConfig: ApiConfig;
  onSaveAsset: (asset: Omit<SavedAsset, 'id' | 'createdAt'>) => void;
  onRunCompleted: () => void;
  onNavigate: (page: NavPage) => void;
}

const SCENES = ['日常搜索主推', '年货礼盒 / 送礼', '新店冷启动'];
const AUDIENCES = ['异地游子 / 家庭囤货', '上班族 / 学生简餐', '企业采购 / 送礼'];
const HAN_SCREENS = ['一', '二', '三', '四', '五', '六'];

export const ListingCopyAgent: React.FC<ListingCopyAgentProps> = ({
  product,
  onUpdateProduct,
  apiConfig,
  onSaveAsset,
  onRunCompleted,
  onNavigate,
}) => {
  const [showParams, setShowParams] = useState(false);
  const [scene, setScene] = useState(SCENES[0]);
  const [audience, setAudience] = useState(AUDIENCES[0]);
  const [imageMode, setImageMode] = useState<'placeholder' | 'raw' | 'uploaded'>('placeholder');
  const [uploadedUrl, setUploadedUrl] = useState<string>('');
  const [loading, setLoading] = useState(false);
  const [, setStepIdx] = useState(-1);
  const [result, setResult] = useState<ListingResult | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [copiedAll, setCopiedAll] = useState(false);
  const [savedTip, setSavedTip] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const runListing = async (
    nextScene: string,
    nextAudience: string,
    cancelledRef?: { cancelled: boolean }
  ) => {
    setLoading(true);
    setSavedTip(false);
    const res = await executeListingAgent(apiConfig, product, nextScene, nextAudience, setStepIdx);
    if (cancelledRef?.cancelled) return;
    setResult(res.data);
    setLoading(false);
    onRunCompleted();
  };

  useEffect(() => {
    setImageMode(uploadedUrl ? 'uploaded' : 'placeholder');
    const state = { cancelled: false };
    runListing(scene, audience, state);
    return () => {
      state.cancelled = true;
    };
  }, [product.id, scene, audience]);

  const copyText = async (id: string, text: string) => {
    const ok = await copyTextSafe(text);
    if (ok) {
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1500);
    }
  };

  const buildMarkdown = () => {
    if (!result) return '';
    return [
      `# 主图与详情页方案：${product.name}`,
      `- 推广场景：${scene} | 面向人群：${audience}`,
      `- 主图价签：${product.name.split('（')[0]} · ${product.origin.split('·')[0]} · ${product.spec.split('（')[0]}`,
      `\n## 备选商品标题`,
      ...result.seoTitles.map((t) => `- [${t.angle}] ${t.title}`),
      `\n## 六屏详情页排版表`,
      '| 屏序 | 标题 | 核心文案 | 实拍画面建议 |',
      '| :--- | :--- | :--- | :--- |',
      ...result.fabeScreens.map(
        (s) => `| ${s.screen} | ${s.headline} | ${s.copy} | ${s.visualSuggestion} |`
      ),
    ].join('\n');
  };

  const handleCopyAll = async () => {
    const md = buildMarkdown();
    if (!md) return;
    const ok = await copyTextSafe(md);
    if (ok) {
      setCopiedAll(true);
      setTimeout(() => setCopiedAll(false), 1500);
    }
  };

  const handleDownloadMd = () => {
    const md = buildMarkdown();
    if (!md) return;
    downloadMarkdownFile(`${product.name.split('（')[0]}-主图与详情方案.md`, md);
  };

  const handleSave = () => {
    if (!result) return;
    onSaveAsset({
      type: 'listing',
      productName: product.name,
      title: `主图与详情方案（${scene}）`,
      summary: result.seoTitles[0]?.title || '',
      markdownContent: buildMarkdown(),
    });
    setSavedTip(true);
  };

  const handleTitleEdit = (idx: number, nextTitle: string) => {
    if (!result) return;
    const nextTitles = result.seoTitles.map((t, i) =>
      i === idx ? { ...t, title: nextTitle, length: nextTitle.length } : t
    );
    setResult({ ...result, seoTitles: nextTitles });
  };

  const handleScreenEdit = (idx: number, field: 'headline' | 'copy', val: string) => {
    if (!result) return;
    const nextScreens = result.fabeScreens.map((s, i) =>
      i === idx ? { ...s, [field]: val } : s
    );
    setResult({ ...result, fabeScreens: nextScreens });
  };

  const handleUploadChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setUploadError('仅支持上传图片格式文件（JPG / PNG / WebP 等）。');
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      setUploadError('图片大小不能超过 8 MB，请压缩后重试。');
      return;
    }
    setUploadError('');
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setUploadedUrl(reader.result);
        setImageMode('uploaded');
      }
    };
    reader.readAsDataURL(file);
  };

  const previewPrice = getEffectiveRetailPrice(product);
  const shortName = product.name.split('（')[0];
  const shortOrigin = product.origin.split('·')[0];
  const shortSpec = product.spec.split('（')[0];

  return (
    <div className="ops-container">
      <section className="ops-header-strip">
        <div className="ops-title-block">
          <h1 className="ops-title">主图与详情 · {shortName}</h1>
          <span className="seal-tag">
            {product.adoptedTitle ? '已采纳沙盒修订标题' : '待上架排版'}
          </span>
          <span className="ops-meta">
            {scene} · {audience}
          </span>
        </div>

        <div className="ops-actions">
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => setShowParams((v) => !v)}
          >
            {showParams ? '收起参数' : '修改场景与卖点'}
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            disabled={loading}
            onClick={() => runListing(scene, audience)}
          >
            {loading ? '刷新中...' : '刷新文案'}
          </button>
          {result && (
            <>
              <button type="button" className="btn btn-secondary btn-sm" onClick={handleCopyAll}>
                {copiedAll ? '已复制 Markdown' : '复制全套 Markdown'}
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
              <label className="form-label">投放场景</label>
              <select className="select" value={scene} onChange={(e) => setScene(e.target.value)}>
                {SCENES.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </div>
            <div className="form-group">
              <label className="form-label">目标买家</label>
              <select className="select" value={audience} onChange={(e) => setAudience(e.target.value)}>
                {AUDIENCES.map((a) => (
                  <option key={a} value={a}>{a}</option>
                ))}
              </select>
            </div>
            <div className="form-group param-span-full">
              <label className="form-label">核心卖点</label>
              <textarea
                className="textarea"
                value={product.sellingPoints}
                onChange={(e) => onUpdateProduct({ ...product, sellingPoints: e.target.value })}
              />
            </div>
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button
              type="button"
              className="btn btn-accent btn-sm"
              onClick={() => runListing(scene, audience)}
            >
              应用当前卖点更新文案
            </button>
          </div>
        </section>
      )}

      {!result ? (
        <div className="empty-state">正在整理商品搜索卡与详情页排版…</div>
      ) : (
        <>
          {/* 1. 搜索卡主图槽位与实拍图替换 */}
          <div style={{ marginTop: 18 }}>
            <div className="section-bar">
              <div className="section-title">京东搜索结果卡片仿真与实拍图位</div>
              <div style={{ display: 'flex', gap: 6 }}>
                <button
                  type="button"
                  className={`btn btn-sm ${imageMode === 'placeholder' ? 'btn-primary' : 'btn-secondary'}`}
                  onClick={() => setImageMode('placeholder')}
                >
                  实拍图位占位
                </button>
                <button
                  type="button"
                  className={`btn btn-sm ${imageMode === 'raw' ? 'btn-primary' : 'btn-secondary'}`}
                  disabled={!product.rawImage}
                  title={product.rawImage ? '使用公开 CC 实拍示例照片预览' : '自建商品暂无示例图，请点击右侧上传本地实拍真图'}
                  onClick={() => setImageMode('raw')}
                >
                  公开实拍示例图
                </button>
                <button
                  type="button"
                  className={`btn btn-sm ${imageMode === 'uploaded' ? 'btn-primary' : 'btn-secondary'}`}
                  onClick={() => fileInputRef.current?.click()}
                >
                  上传本地实拍真图
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  style={{ display: 'none' }}
                  onChange={handleUploadChange}
                />
              </div>
            </div>

            {uploadError && (
              <div style={{ fontSize: 12, color: 'var(--brand-red)', marginBottom: 8 }}>
                {uploadError}
              </div>
            )}

            <div className="jd-preview-card">
              <div>
                <div className="jd-thumb">
                  {imageMode === 'placeholder' ? (
                    <div
                      style={{
                        width: '100%',
                        height: '100%',
                        background: 'var(--bg-panel)',
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        justifyContent: 'center',
                        padding: 12,
                        textAlign: 'center',
                      }}
                    >
                      <div className="serif" style={{ fontSize: 16, fontWeight: 700, color: 'var(--text-primary)' }}>
                        {shortName}
                      </div>
                      <div className="mono" style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 6 }}>
                        待贴入商家实拍照片
                      </div>
                    </div>
                  ) : (
                    <img
                      src={imageMode === 'uploaded' && uploadedUrl ? uploadedUrl : product.rawImage}
                      alt={product.name}
                      className="jd-thumb-img"
                    />
                  )}
                </div>
                <div className="photo-tag-caption">
                  {shortName} · {shortOrigin}直发 · {shortSpec}
                </div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
                <div>
                  <div className="mono" style={{ color: 'var(--brand-red)', fontSize: 22, fontWeight: 600 }}>
                    ¥{previewPrice.toFixed(1)}
                  </div>
                  <div style={{ fontSize: 15, fontWeight: 600, marginTop: 6, lineHeight: 1.5 }}>
                    <span className="seal-tag seal-tag-solid" style={{ marginRight: 8 }}>
                      渝品严选
                    </span>
                    {result.seoTitles[0]?.title}
                  </div>
                  <div style={{ marginTop: 10, fontSize: 12.5, color: 'var(--text-secondary)' }}>
                    主图四角落款建议：{result.mainImageCorners.topLeft} ｜ {result.mainImageCorners.topRight} ｜{' '}
                    {result.mainImageCorners.bottomLeft} ｜ {result.mainImageCorners.bottomRight}
                  </div>
                </div>
                <div className="mono" style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 10 }}>
                  店铺标识：{shortOrigin}源头直供旗舰店 · 关键词：{result.searchTags.slice(0, 4).join(' / ')}
                </div>
              </div>
            </div>
          </div>

          {/* 2. 可编辑商品标题表 */}
          <div style={{ marginTop: 22 }}>
            <div className="section-bar">
              <div className="section-title">备选商品标题表（点击文字可直接改写）</div>
              <span className="section-sub">控制 30–60 字符以适配京东检索</span>
            </div>
            <table className="data-table">
              <thead>
                <tr>
                  <th style={{ width: 140 }}>标题切角 / 字数</th>
                  <th>商品标题（可直接编辑）</th>
                  <th style={{ width: 88, textAlign: 'right' }}>操作</th>
                </tr>
              </thead>
              <tbody>
                {result.seoTitles.map((item, idx) => (
                  <tr key={idx}>
                    <td>
                      <div style={{ fontWeight: 600 }}>{item.angle}</div>
                      <div className="mono" style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>
                        {item.length} 字
                      </div>
                    </td>
                    <td>
                      <input
                        className="table-input"
                        style={{ fontWeight: 600, fontSize: 13.5 }}
                        value={item.title}
                        onChange={(e) => handleTitleEdit(idx, e.target.value)}
                      />
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => copyText(`title-${idx}`, item.title)}
                      >
                        {copiedId === `title-${idx}` ? '已复制' : '复制'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* 3. 六屏详情页排版表 */}
          <div style={{ marginTop: 22 }}>
            <div className="section-bar">
              <div className="section-title">六屏详情页结构与实拍画面要求</div>
              <span className="section-sub">支持直接改写单屏标题与正文</span>
            </div>
            <table className="data-table">
              <thead>
                <tr>
                  <th style={{ width: 165 }}>屏序与模块</th>
                  <th>大字标题与正文（可直接编辑）</th>
                  <th style={{ width: 250 }}>实拍照片要求</th>
                  <th style={{ width: 78, textAlign: 'right' }}>复制</th>
                </tr>
              </thead>
              <tbody>
                {result.fabeScreens.map((sc, idx) => (
                  <tr key={sc.screen}>
                    <td>
                      <span className="seal-tag" style={{ marginRight: 6 }}>
                        第{HAN_SCREENS[idx] ?? idx + 1}屏
                      </span>
                      <div style={{ fontWeight: 600, marginTop: 4, fontSize: 12.5 }}>
                        {sc.screen.split('·')[1]?.trim() || sc.screen}
                      </div>
                    </td>
                    <td>
                      <input
                        className="table-input serif"
                        style={{ fontWeight: 700, fontSize: 14 }}
                        value={sc.headline}
                        onChange={(e) => handleScreenEdit(idx, 'headline', e.target.value)}
                      />
                      <textarea
                        className="table-input"
                        rows={2}
                        style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginTop: 3, resize: 'vertical' }}
                        value={sc.copy}
                        onChange={(e) => handleScreenEdit(idx, 'copy', e.target.value)}
                      />
                    </td>
                    <td style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                      {sc.visualSuggestion}
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => copyText(sc.screen, `${sc.headline}\n${sc.copy}`)}
                      >
                        {copiedId === sc.screen ? '已复制' : '复制'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="next-step-bar">
            <div>
              <div style={{ fontWeight: 600 }}>主图与详情表已准备就绪</div>
              <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                下一步进入「拍摄分镜」，整理可直接发给产区商家照着拍的 45 秒脚本表。
              </div>
            </div>
            <button type="button" className="btn btn-accent" onClick={() => onNavigate('script')}>
              前往拍摄分镜
            </button>
          </div>
        </>
      )}
    </div>
  );
};
