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
const STORAGE_CONFIG_KEY = 'yupin_copilot_api_config_v1';

const DEFAULT_CONFIG: ApiConfig = {
  mode: 'demo',
  baseUrl: 'https://api.deepseek.com/v1',
  apiKey: '',
  model: 'deepseek-chat',
};

export const App: React.FC = () => {
  const [activePage, setActivePage] = useState<NavPage>('dashboard');
  const [selectedPresetId, setSelectedPresetId] = useState<string>(CHONGQING_PRESETS[0].id);
  const [currentProduct, setCurrentProduct] = useState<ProductInput>(CHONGQING_PRESETS[0]);
  const [completedPages, setCompletedPages] = useState<NavPage[]>([]);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [backendHealth, setBackendHealth] = useState<BackendHealth>({
    connected: false,
    sku_count: 0,
    sandbox_run_count: 0,
    llm_mode: 'frontend_offline',
    llm_model: 'local',
  });

  const [apiConfig, setApiConfig] = useState<ApiConfig>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_CONFIG_KEY);
      return raw ? (JSON.parse(raw) as ApiConfig) : DEFAULT_CONFIG;
    } catch {
      return DEFAULT_CONFIG;
    }
  });

  const [assets, setAssets] = useState<SavedAsset[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_ASSETS_KEY);
      return raw ? (JSON.parse(raw) as SavedAsset[]) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    localStorage.setItem(STORAGE_ASSETS_KEY, JSON.stringify(assets));
  }, [assets]);

  useEffect(() => {
    localStorage.setItem(STORAGE_CONFIG_KEY, JSON.stringify(apiConfig));
    syncBackendLlmConfig(apiConfig).then(() => {
      fetchBackendHealth().then(setBackendHealth);
    });
  }, [apiConfig]);

  const refreshHealth = () => {
    fetchBackendHealth().then(setBackendHealth);
  };

  const markCompleted = (page: NavPage) => {
    setCompletedPages((prev) => (prev.includes(page) ? prev : [...prev, page]));
  };

  const handleSelectPreset = (preset: ProductInput) => {
    setSelectedPresetId(preset.id);
    setCurrentProduct({ ...preset });
    setCompletedPages([]);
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
        presets={CHONGQING_PRESETS}
        selectedPresetId={selectedPresetId}
        onSelectPreset={handleSelectPreset}
        apiConfig={apiConfig}
        backendHealth={backendHealth}
        assetCount={assets.length}
        completedPages={completedPages}
        onOpenSettings={() => setSettingsOpen(true)}
      />

      {activePage === 'dashboard' && (
        <DashboardView
          presets={CHONGQING_PRESETS}
          currentProduct={currentProduct}
          assetCount={assets.length}
          completedPages={completedPages}
          onSelectPreset={handleSelectPreset}
          onNavigate={setActivePage}
        />
      )}

      {activePage === 'sandbox' && (
        <SandboxArenaAgent
          product={currentProduct}
          onUpdateProduct={setCurrentProduct}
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
          onUpdateProduct={setCurrentProduct}
          apiConfig={apiConfig}
          onSaveAsset={handleSaveAsset}
          onRunCompleted={() => markCompleted('diagnosis')}
          onNavigate={setActivePage}
        />
      )}

      {activePage === 'listing' && (
        <ListingCopyAgent
          product={currentProduct}
          onUpdateProduct={setCurrentProduct}
          apiConfig={apiConfig}
          onSaveAsset={handleSaveAsset}
          onRunCompleted={() => markCompleted('listing')}
          onNavigate={setActivePage}
        />
      )}

      {activePage === 'script' && (
        <ScriptAgent
          product={currentProduct}
          onUpdateProduct={setCurrentProduct}
          apiConfig={apiConfig}
          onSaveAsset={handleSaveAsset}
          onRunCompleted={() => markCompleted('script')}
          onNavigate={setActivePage}
        />
      )}

      {activePage === 'review' && (
        <ReviewRoiAgent
          product={currentProduct}
          onUpdateProduct={setCurrentProduct}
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
        />
      )}

      <ApiSettingsModal
        isOpen={settingsOpen}
        config={apiConfig}
        onClose={() => setSettingsOpen(false)}
        onSave={setApiConfig}
      />
    </div>
  );
};

export default App;
