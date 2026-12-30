import React, { useEffect, useState } from 'react';
import { ApiConfig, BackendHealth, NavPage, ProductInput, SavedAsset } from './types';
import { CHONGQING_PRESETS } from './data/presets';
import { TopBar } from './components/TopBar';
import { DashboardView } from './components/DashboardView';
import { SandboxArenaAgent } from './components/SandboxArenaAgent';
import { ProductDiagnosisAgent } from './components/ProductDiagnosisAgent';
import { ListingCopyAgent } from './components/ListingCopyAgent';
import { ScriptAgent } from './components/ScriptAgent';
import { ReviewRoiAgent } from './components/ReviewRoiAgent';
import { AssetsLibraryView } from './components/AssetsLibraryView';
import { ApiSettingsModal } from './components/ApiSettingsModal';
import { fetchBackendHealth, syncBackendLlmConfig } from './services/backendClient';

const STORAGE_ASSETS_KEY = 'yupin_copilot_assets_v1';
const STORAGE_CONFIG_KEY = 'yupin_copilot_api_config_v2';
const SESSION_API_KEY = 'yupin_copilot_session_key_v1';
const STORAGE_PRODUCTS_KEY = 'yupin_copilot_products_v1';

const DEFAULT_CONFIG: ApiConfig = {
  mode: 'demo',
  baseUrl: 'https://api.deepseek.com/v1',
  apiKey: '',
  model: 'deepseek-chat',
};

function loadInitialProducts(): ProductInput[] {
  try {
    const raw = localStorage.getItem(STORAGE_PRODUCTS_KEY);
    if (!raw) return CHONGQING_PRESETS.map((p) => ({ ...p }));
    const parsed = JSON.parse(raw) as ProductInput[];
    if (Array.isArray(parsed) && parsed.length > 0) return parsed;
  } catch {
    // 忽略损坏缓存
  }
  return CHONGQING_PRESETS.map((p) => ({ ...p }));
}

function loadInitialConfig(): ApiConfig {
  try {
    const rawMeta = localStorage.getItem(STORAGE_CONFIG_KEY);
    const meta = rawMeta ? (JSON.parse(rawMeta) as Partial<ApiConfig>) : {};
    const sessionKey = sessionStorage.getItem(SESSION_API_KEY) || '';
    return {
      mode: meta.mode === 'live' ? 'live' : 'demo',
      baseUrl: meta.baseUrl || DEFAULT_CONFIG.baseUrl,
      model: meta.model || DEFAULT_CONFIG.model,
      apiKey: sessionKey,
    };
  } catch {
    return DEFAULT_CONFIG;
  }
}

export const App: React.FC = () => {
  const [activePage, setActivePage] = useState<NavPage>('dashboard');
  const [products, setProducts] = useState<ProductInput[]>(loadInitialProducts);
  const [selectedPresetId, setSelectedPresetId] = useState<string>(
    () => loadInitialProducts()[0]?.id || CHONGQING_PRESETS[0].id
  );
  const [completedPages, setCompletedPages] = useState<NavPage[]>([]);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [backendHealth, setBackendHealth] = useState<BackendHealth>({
    connected: false,
    sku_count: 0,
    sandbox_run_count: 0,
    llm_mode: 'frontend_offline',
    llm_model: 'local',
    has_server_key: false,
    runtime_mode: 'demo',
  });

  const [apiConfig, setApiConfig] = useState<ApiConfig>(loadInitialConfig);

  const [assets, setAssets] = useState<SavedAsset[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_ASSETS_KEY);
      return raw ? (JSON.parse(raw) as SavedAsset[]) : [];
    } catch {
      return [];
    }
  });

  const currentProduct =
    products.find((p) => p.id === selectedPresetId) || products[0] || CHONGQING_PRESETS[0];

  useEffect(() => {
    localStorage.setItem(STORAGE_ASSETS_KEY, JSON.stringify(assets));
  }, [assets]);

  useEffect(() => {
    localStorage.setItem(STORAGE_PRODUCTS_KEY, JSON.stringify(products));
  }, [products]);

  // 启动时仅探测健康状态，绝不自动向后端发送 clear_key 或覆盖 .env 密钥
  useEffect(() => {
    fetchBackendHealth().then(setBackendHealth);
  }, []);

  const refreshHealth = () => {
    fetchBackendHealth().then(setBackendHealth);
  };

  const handleSaveConfig = async (next: ApiConfig) => {
    setApiConfig(next);
    // localStorage 仅保存非敏感配置；API Key 仅保存在当前标签页 sessionStorage
    localStorage.setItem(
      STORAGE_CONFIG_KEY,
      JSON.stringify({ mode: next.mode, baseUrl: next.baseUrl, model: next.model })
    );
    if (next.apiKey.trim()) {
      sessionStorage.setItem(SESSION_API_KEY, next.apiKey.trim());
    } else {
      sessionStorage.removeItem(SESSION_API_KEY);
    }
    await syncBackendLlmConfig(next);
    refreshHealth();
  };

  const markCompleted = (page: NavPage) => {
    setCompletedPages((prev) => (prev.includes(page) ? prev : [...prev, page]));
  };

  const handleSelectPreset = (preset: ProductInput) => {
    setSelectedPresetId(preset.id);
    setCompletedPages([]);
  };

  const handleUpdateCurrentProduct = (updated: ProductInput) => {
    setProducts((prev) =>
      prev.map((p) => (p.id === updated.id ? { ...updated } : p))
    );
  };

  const handleAddCustomProduct = (draft: {
    name: string;
    origin: string;
    category: string;
    spec: string;
    unitCost: number;
    shippingCost: number;
    sellingPoints: string;
    spoilageRate: number;
  }) => {
    const newId = `custom-${Date.now()}`;
    const created: ProductInput = {
      id: newId,
      name: draft.name.trim(),
      origin: draft.origin.trim() || '重庆产地直发',
      category: draft.category.trim() || '生鲜水果 / 地理标志农特产',
      spec: draft.spec.trim() || '精品规格装',
      rawImage: '',
      unitCost: Math.max(0.5, draft.unitCost),
      shippingCost: Math.max(0, draft.shippingCost),
      spoilageRate: Math.max(0, Math.min(0.5, draft.spoilageRate)),
      sellingPoints: draft.sellingPoints.trim() || '重庆产地直发、源头品控、坏损包赔',
      sampleReviews: [
        '箱子有轻微压痕，建议再加固一下泡沫缓冲包装。',
        '口感不错，希望能标清楚具体净重和推荐吃法。',
      ].join('\n'),
      targetChannel: '京东POP店 / 春晓计划助农馆',
      isCustom: true,
    };
    setProducts((prev) => [created, ...prev]);
    setSelectedPresetId(newId);
    setCompletedPages([]);
  };

  const handleDeleteCustomProduct = (id: string) => {
    setProducts((prev) => {
      const target = prev.find((p) => p.id === id);
      if (!target || !target.isCustom) return prev;
      const next = prev.filter((p) => p.id !== id);
      if (selectedPresetId === id) {
        setSelectedPresetId(next[0]?.id || CHONGQING_PRESETS[0].id);
        setCompletedPages([]);
      }
      return next.length > 0 ? next : CHONGQING_PRESETS.map((p) => ({ ...p }));
    });
  };

  const handleResetPresets = () => {
    const reset = CHONGQING_PRESETS.map((p) => ({ ...p }));
    setProducts(reset);
    setSelectedPresetId(reset[0].id);
    setCompletedPages([]);
    localStorage.removeItem(STORAGE_PRODUCTS_KEY);
  };

  const handleClearAllAssets = () => {
    setAssets([]);
  };

  const handleSaveAsset = (draft: Omit<SavedAsset, 'id' | 'createdAt'>) => {
    const now = new Date();
    const timeStr = `${now.getHours().toString().padStart(2, '0')}:${now
      .getMinutes()
      .toString()
      .padStart(2, '0')}`;
    const newAsset: SavedAsset = {
      ...draft,
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      createdAt: `今天 ${timeStr}`,
    };
    setAssets((prev) => [newAsset, ...prev]);
  };

  const handleDeleteAsset = (id: string) => {
    setAssets((prev) => prev.filter((a) => a.id !== id));
  };

  return (
    <div className="app-frame">
      <TopBar
        activePage={activePage}
        onSelectPage={setActivePage}
        presets={products}
        selectedPresetId={currentProduct.id}
        onSelectPreset={handleSelectPreset}
        apiConfig={apiConfig}
        backendHealth={backendHealth}
        assetCount={assets.length}
        completedPages={completedPages}
        onOpenSettings={() => setSettingsOpen(true)}
      />

      {activePage === 'dashboard' && (
        <DashboardView
          presets={products}
          currentProduct={currentProduct}
          assetCount={assets.length}
          completedPages={completedPages}
          onSelectPreset={handleSelectPreset}
          onAddProduct={handleAddCustomProduct}
          onDeleteCustomProduct={handleDeleteCustomProduct}
          onResetPresets={handleResetPresets}
          onNavigate={setActivePage}
        />
      )}

      {activePage === 'sandbox' && (
        <SandboxArenaAgent
          product={currentProduct}
          onUpdateProduct={handleUpdateCurrentProduct}
          onSaveAsset={handleSaveAsset}
          onRunCompleted={() => {
            markCompleted('sandbox');
            refreshHealth();
          }}
          onNavigate={setActivePage}
        />
      )}

      {activePage === 'diagnosis' && (
        <ProductDiagnosisAgent
          product={currentProduct}
          onUpdateProduct={handleUpdateCurrentProduct}
          apiConfig={apiConfig}
          onSaveAsset={handleSaveAsset}
          onRunCompleted={() => markCompleted('diagnosis')}
          onNavigate={setActivePage}
        />
      )}

      {activePage === 'listing' && (
        <ListingCopyAgent
          product={currentProduct}
          onUpdateProduct={handleUpdateCurrentProduct}
          apiConfig={apiConfig}
          onSaveAsset={handleSaveAsset}
          onRunCompleted={() => markCompleted('listing')}
          onNavigate={setActivePage}
        />
      )}

      {activePage === 'script' && (
        <ScriptAgent
          product={currentProduct}
          onUpdateProduct={handleUpdateCurrentProduct}
          apiConfig={apiConfig}
          onSaveAsset={handleSaveAsset}
          onRunCompleted={() => markCompleted('script')}
          onNavigate={setActivePage}
        />
      )}

      {activePage === 'review' && (
        <ReviewRoiAgent
          product={currentProduct}
          onUpdateProduct={handleUpdateCurrentProduct}
          apiConfig={apiConfig}
          onSaveAsset={handleSaveAsset}
          onRunCompleted={() => markCompleted('review')}
          onNavigate={setActivePage}
        />
      )}

      {activePage === 'assets' && (
        <AssetsLibraryView
          assets={assets}
          onDeleteAsset={handleDeleteAsset}
          onClearAll={handleClearAllAssets}
        />
      )}

      <ApiSettingsModal
        isOpen={settingsOpen}
        config={apiConfig}
        hasServerKey={Boolean(backendHealth.has_server_key)}
        onClose={() => setSettingsOpen(false)}
        onSave={handleSaveConfig}
      />
    </div>
  );
};

export default App;
