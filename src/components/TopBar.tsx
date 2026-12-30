import React from 'react';
import { ApiConfig, BackendHealth, NavPage, ProductInput } from '../types';

interface TopBarProps {
  activePage: NavPage;
  onSelectPage: (page: NavPage) => void;
  presets: ProductInput[];
  selectedPresetId: string;
  onSelectPreset: (preset: ProductInput) => void;
  apiConfig: ApiConfig;
  backendHealth: BackendHealth;
  assetCount: number;
  completedPages: NavPage[];
  onOpenSettings: () => void;
}

const NAV_ITEMS: { id: NavPage; label: string }[] = [
  { id: 'dashboard', label: '运营台' },
  { id: 'diagnosis', label: '定价票据' },
  { id: 'sandbox', label: '买家沙盒' },
  { id: 'listing', label: '主图与详情' },
  { id: 'script', label: '拍摄分镜' },
  { id: 'review', label: '差评与算账' },
  { id: 'assets', label: '档案' },
];

export const TopBar: React.FC<TopBarProps> = ({
  activePage,
  onSelectPage,
  presets,
  selectedPresetId,
  onSelectPreset,
  apiConfig,
  backendHealth,
  assetCount,
  completedPages,
  onOpenSettings,
}) => {
  const isLive =
    apiConfig.mode === 'live' &&
    (Boolean(apiConfig.apiKey.trim()) || Boolean(backendHealth.has_server_key));
  const currentPreset = presets.find((p) => p.id === selectedPresetId) || presets[0];

  return (
    <>
      {/* 常驻运行状态栏（墨色深底） */}
      <div className="status-strip">
        <div className="status-strip-inner">
          <div className="status-left">
            <button
              type="button"
              className="status-mode-btn"
              onClick={onOpenSettings}
              title="点击切换运行模式或配置大模型 API"
            >
              {isLive ? `[实时 API · ${apiConfig.model}]` : '[离线演练模式]'}
            </button>

            <span>
              <span
                className={`status-dot ${
                  backendHealth.connected ? 'status-dot-green' : 'status-dot-amber'
                }`}
              />
              {backendHealth.connected
                ? `FastAPI :8000 在线 (${backendHealth.sku_count} SKU / ${backendHealth.sandbox_run_count} 次试测)`
                : '本地演练引擎就绪（FastAPI 离线容灾）'}
            </span>
          </div>

          <div className="status-right">
            <span style={{ color: '#A1A1AA' }}>
              当前店铺：{currentPreset.origin.split('·')[0]} · {currentPreset.name.split('（')[0]}
            </span>

            <select
              className="status-select"
              aria-label="切换重庆商品"
              value={selectedPresetId}
              onChange={(e) => {
                const target = presets.find((p) => p.id === e.target.value);
                if (target) onSelectPreset(target);
              }}
            >
              {presets.map((preset) => (
                <option key={preset.id} value={preset.id}>
                  {preset.name.split('（')[0]} ({preset.spec.split('（')[0]})
                </option>
              ))}
            </select>

            <span style={{ color: '#A1A1AA' }}>
              今日已核对 {completedPages.length}/5
            </span>
          </div>
        </div>
      </div>

      {/* 宣纸白主导航 */}
      <header className="retail-header">
        <div className="retail-header-inner">
          <div className="nav-brand-group">
            <button
              type="button"
              className="nav-brand"
              onClick={() => onSelectPage('dashboard')}
            >
              渝品智卖
            </button>
            <span className="seal-tag">OPC后台</span>
          </div>

          <nav className="nav-links" aria-label="主导航">
            {NAV_ITEMS.map((item) => {
              const isActive = activePage === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  className={`nav-link ${isActive ? 'active' : ''}`}
                  onClick={() => onSelectPage(item.id)}
                >
                  <span>{item.label}</span>
                  {item.id === 'assets' && (
                    <span className="nav-count">({assetCount})</span>
                  )}
                </button>
              );
            })}
          </nav>

          <div>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={onOpenSettings}
            >
              {isLive ? 'API 设置' : '演练 / API 设置'}
            </button>
          </div>
        </div>
      </header>
    </>
  );
};
