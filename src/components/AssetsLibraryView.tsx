import React, { useState } from 'react';
import { SavedAsset } from '../types';

interface AssetsLibraryViewProps {
  assets: SavedAsset[];
  onDeleteAsset: (id: string) => void;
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
}) => {
  const [filter, setFilter] = useState<'all' | SavedAsset['type']>('all');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const visibleAssets =
    filter === 'all' ? assets : assets.filter((a) => a.type === filter);

  const handleDownload = (asset: SavedAsset) => {
    const blob = new Blob([asset.markdownContent], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${asset.productName.split('（')[0]}-${TYPE_LABELS[asset.type]}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="ops-container">
      <section className="ops-header-strip">
        <div className="ops-title-block">
          <h1 className="ops-title">已存商品交付档案库</h1>
          <span className="seal-tag seal-tag-dark">{assets.length} 份档案</span>
          <span className="ops-meta">
            各环节点击「存入档案」的核价票据、文案表、分镜表与差评 SOP 均支持一键导出 Markdown
          </span>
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
                          onClick={() => {
                            navigator.clipboard.writeText(asset.markdownContent);
                            setCopiedId(asset.id);
                            setTimeout(() => setCopiedId(null), 1500);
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
