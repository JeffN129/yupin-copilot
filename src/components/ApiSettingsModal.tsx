import React, { useEffect, useState } from 'react';
import { ApiConfig } from '../types';
import { testApiConnectivity } from '../services/llmClient';

interface ApiSettingsModalProps {
  isOpen: boolean;
  config: ApiConfig;
  hasServerKey?: boolean;
  onClose: () => void;
  onSave: (next: ApiConfig) => void | Promise<void>;
}

export const ApiSettingsModal: React.FC<ApiSettingsModalProps> = ({
  isOpen,
  config,
  hasServerKey = false,
  onClose,
  onSave,
}) => {
  const [draft, setDraft] = useState<ApiConfig>(config);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(null);

  useEffect(() => {
    if (isOpen) {
      setDraft({ ...config });
      setTestResult(null);
      setTesting(false);
    }
  }, [isOpen, config]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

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
              路演现场建议使用「离线演练模式」保证零延迟；如切到实时 API 但调用失败，系统会自动回退后端确定性引擎（不会清空后端 .env 密钥）。
            </div>
          </div>

          <div className="form-group">
            <label className="form-label">快捷填入 OpenAI 兼容端点（仅限 HTTPS）</label>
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
              <label className="form-label">
                API Key（仅存当前标签页 sessionStorage）
              </label>
              <input
                type="password"
                className="input mono"
                placeholder={hasServerKey ? '服务端 .env 已配置，可留空' : 'sk-...'}
                value={draft.apiKey}
                onChange={(e) => setDraft({ ...draft, apiKey: e.target.value })}
              />
            </div>
          </div>

          <div className="form-hint" style={{ marginTop: -4, marginBottom: 10 }}>
            API Key 仅保存在当前标签页会话（sessionStorage），关闭标签页即销毁；若后端 `.env` 已配置密钥，可留空直接启用实时模式并经由 FastAPI 服务端代理请求。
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
