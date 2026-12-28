import React, { useState } from 'react';
import { ApiConfig } from '../types';
import { testApiConnectivity } from '../services/llmClient';

interface ApiSettingsModalProps {
  isOpen: boolean;
  config: ApiConfig;
  onClose: () => void;
  onSave: (next: ApiConfig) => void;
}

export const ApiSettingsModal: React.FC<ApiSettingsModalProps> = ({
  isOpen,
  config,
  onClose,
  onSave,
}) => {
  const [draft, setDraft] = useState<ApiConfig>(config);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(null);

  if (!isOpen) return null;

  const handleTest = async () => {
    setTesting(true);
    setTestResult(null);
    const res = await testApiConnectivity(draft);
    setTestResult(res);
    setTesting(false);
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-panel" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div className="serif" style={{ fontWeight: 700, fontSize: 16 }}>
            双模引擎设置（离线演练 / 实时大模型 API）
          </div>
          <button type="button" className="btn btn-secondary btn-sm" onClick={onClose}>
            关闭
          </button>
        </div>

        <div className="modal-body">
          <div className="form-group">
            <label className="form-label">当前运行模式</label>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <button
                type="button"
                className={`btn ${draft.mode === 'demo' ? 'btn-primary' : 'btn-secondary'}`}
                onClick={() => setDraft({ ...draft, mode: 'demo' })}
              >
                离线演练模式（路演推荐）
              </button>
              <button
                type="button"
                className={`btn ${draft.mode === 'live' ? 'btn-primary' : 'btn-secondary'}`}
                onClick={() => setDraft({ ...draft, mode: 'live' })}
              >
                真实大模型 API 模式
              </button>
            </div>
            <div className="form-hint">
              路演现场建议使用「离线演练模式」保证零延迟；如切到实时 API 但调用失败，系统会自动回退本地引擎。
            </div>
          </div>

          <div className="form-group">
            <label className="form-label">快捷填入 OpenAI 兼容端点</label>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() =>
                  setDraft({
                    ...draft,
                    baseUrl: 'https://api.deepseek.com/v1',
                    model: 'deepseek-chat',
                  })
                }
              >
                DeepSeek (deepseek-chat)
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() =>
                  setDraft({
                    ...draft,
                    baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
                    model: 'qwen-plus',
                  })
                }
              >
                阿里通义千问 (qwen-plus)
              </button>
            </div>
          </div>

          <div className="form-group">
            <label className="form-label">API Base URL</label>
            <input
              className="input mono"
              placeholder="https://api.deepseek.com/v1"
              value={draft.baseUrl}
              onChange={(e) => setDraft({ ...draft, baseUrl: e.target.value })}
            />
          </div>

          <div className="form-row-2">
            <div className="form-group">
              <label className="form-label">模型名称（Model）</label>
              <input
                className="input mono"
                placeholder="deepseek-chat"
                value={draft.model}
                onChange={(e) => setDraft({ ...draft, model: e.target.value })}
              />
            </div>
            <div className="form-group">
              <label className="form-label">API Key（仅存本地浏览器）</label>
              <input
                type="password"
                className="input mono"
                placeholder="sk-..."
                value={draft.apiKey}
                onChange={(e) => setDraft({ ...draft, apiKey: e.target.value })}
              />
            </div>
          </div>

          {testResult && (
            <div
              style={{
                border: '1px solid var(--border-line)',
                borderLeft: `3px solid ${testResult.ok ? 'var(--green)' : 'var(--brand-red)'}`,
                padding: '8px 12px',
                fontSize: 12.5,
                background: 'var(--bg-page)',
              }}
            >
              {testResult.message}
            </div>
          )}
        </div>

        <div className="modal-footer">
          <button type="button" className="btn btn-secondary" disabled={testing} onClick={handleTest}>
            {testing ? '检测中...' : '测试连通性'}
          </button>
          <button
            type="button"
            className="btn btn-accent"
            onClick={() => {
              onSave(draft);
              onClose();
            }}
          >
            保存设置
          </button>
        </div>
      </div>
    </div>
  );
};
