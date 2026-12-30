import React, { useState } from 'react';
import { SavedAsset } from '../types';
import { copyTextSafe, downloadMarkdownFile } from '../utils/exportHelpers';

interface AssetsLibraryViewProps {
  assets: SavedAsset[];
  onDeleteAsset: (id: string) => void;
  onClearAll: () => void;
}

const TYPE_LABELS: Record<SavedAsset['type'], string> = {
  diagnosis: '核价票据',
  sandbox: '买家沙盒',
  listing: '主图与详情',
  script: '拍摄分镜',
  review: '差评 SOP',
};

export const AssetsLibraryView: React.FC<AssetsLibraryViewProps> = ({
  assets,
  onDeleteAsset,
  onClearAll,
}) => {
  const [filter, setFilter] = useState<'all' | SavedAsset['type']>('all');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const visibleAssets =
    filter === 'all' ? assets : assets.filter((a) => a.type === filter);

  const handleDownload = (asset: SavedAsset) => {
    downloadMarkdownFile(
      `${asset.productName.split('（')[0]}-${TYPE_LABELS[asset.type]}.md`,
      asset.markdownContent
    );
  };

  const handleExportBundle = () => {
    if (visibleAssets.length === 0) return;
    const now = new Date().toLocaleString('zh-CN', { hour12: false });
    const toc = visibleAssets.map(
      (a, i) => `${i + 1}. [${TYPE_LABELS[a.type]}] ${a.productName.split('（')[0]} — ${a.title}`
    );
    const sections = visibleAssets.map(
      (a, i) =>
        `---\n\n<!-- 交付项 ${i + 1}：${TYPE_LABELS[a.type]} | ${a.createdAt} -->\n\n${a.markdownContent}`
    );
    const bundle = [
      `# 渝品智卖（YuPin Copilot）全套商家交付档案包`,
      ``,
      `- 导出时间：${now}`,
      `- 包含条目：${visibleAssets.length} 份（筛选范围：${filter === 'all' ? '全部档案' : TYPE_LABELS[filter]}）`,
      `- 数据口径说明：沙盒转化率为虚拟消费群体模拟意愿分（非真实成交）；核价模型默认费率与损耗率均支持按实际类目与春晓返佣期调整；差评分类基于 \`backend/app/review_engine.py\` 同源加权领域规则。`,
      ``,
      `## 目录`,
      ...toc,
      ``,
      ...sections,
      ``,
    ].join('\n');

    downloadMarkdownFile(
      `渝品智卖-全套交付包-${visibleAssets.length}份.md`,
      bundle
    );
  };

  return (
    <div className="ops-container">
      <section className="ops-header-strip">
        <div className="ops-title-block">
          <h1 className="ops-title">已存商品交付档案库</h1>
          <span className="seal-tag seal-tag-dark">{assets.length} 份档案</span>
          <span className="ops-meta">
            支持单份预览导出或一键合并打包为全套商家交付文档 (.md)
          </span>
        </div>

        <div className="ops-actions">
          <button
            type="button"
            className="btn btn-accent btn-sm"
            disabled={visibleAssets.length === 0}
            onClick={handleExportBundle}
          >
            合并导出全套交付包 (.md)
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            disabled={assets.length === 0}
            onClick={() => {
              if (window.confirm(`确定清空全部 ${assets.length} 份已存档案吗？此操作不可恢复。`)) {
                onClearAll();
                setExpandedId(null);
              }
            }}
          >
            清空档案
          </button>
        </div>
      </section>

      <div className="underline-tabs" role="tablist">
        {(['all', 'diagnosis', 'sandbox', 'listing', 'script', 'review'] as const).map((key) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={filter === key}
            className={`underline-tab ${filter === key ? 'active' : ''}`}
            onClick={() => setFilter(key)}
          >
            {key === 'all' ? `全部 (${assets.length})` : TYPE_LABELS[key]}
          </button>
        ))}
      </div>

      {visibleAssets.length === 0 ? (
        <div className="empty-state">
          暂无已保存交付物。请在任意作业页面右上角点击「存入档案」收录。
        </div>
      ) : (
        <table className="data-table" style={{ marginTop: 18 }}>
          <thead>
            <tr>
              <th style={{ width: 96 }}>模块类型</th>
              <th style={{ width: 150 }}>商品名称</th>
              <th>标题与摘要</th>
              <th style={{ width: 96 }}>记录时间</th>
              <th style={{ width: 220, textAlign: 'right' }}>操作</th>
            </tr>
          </thead>
          <tbody>
            {visibleAssets.map((asset) => {
              const isExpanded = expandedId === asset.id;
              return (
                <React.Fragment key={asset.id}>
                  <tr>
                    <td>
                      <span className="seal-tag">{TYPE_LABELS[asset.type]}</span>
                    </td>
                    <td className="serif" style={{ fontWeight: 700 }}>
                      {asset.productName.split('（')[0]}
                    </td>
                    <td>
                      <div style={{ fontWeight: 600 }}>{asset.title}</div>
                      <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>
                        {asset.summary}
                      </div>
                    </td>
                    <td className="mono" style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                      {asset.createdAt}
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      <div style={{ display: 'inline-flex', gap: 6 }}>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => setExpandedId(isExpanded ? null : asset.id)}
                        >
                          {isExpanded ? '收起' : '预览'}
                        </button>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={async () => {
                            const ok = await copyTextSafe(asset.markdownContent);
                            if (ok) {
                              setCopiedId(asset.id);
                              setTimeout(() => setCopiedId(null), 1500);
                            }
                          }}
                        >
                          {copiedId === asset.id ? '已复制' : '复制'}
                        </button>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => handleDownload(asset)}
                        >
                          导出
                        </button>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          style={{ color: 'var(--brand-red)' }}
                          onClick={() => onDeleteAsset(asset.id)}
                        >
                          删
                        </button>
                      </div>
                    </td>
                  </tr>
                  {isExpanded && (
                    <tr>
                      <td colSpan={5} style={{ background: 'var(--bg-panel)' }}>
                        <pre
                          className="mono"
                          style={{
                            margin: 0,
                            whiteSpace: 'pre-wrap',
                            fontSize: 12,
                            lineHeight: 1.65,
                            color: 'var(--text-secondary)',
                          }}
                        >
                          {asset.markdownContent}
                        </pre>
                      </td>
                    </tr>
                  )}
                </React.Fragment>
              );
            })}
          </tbody>
        </table>
      )}
    </div>
  );
};
