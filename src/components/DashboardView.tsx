import React, { useState } from 'react';
import { NavPage, ProductInput } from '../types';
import {
  calcNetMarginPct,
  getEffectiveRetailPrice,
  getPlatformFeeRate,
  getSpoilageRate,
} from '../utils/pricing';

interface NewProductDraft {
  name: string;
  origin: string;
  category: string;
  spec: string;
  unitCost: number;
  shippingCost: number;
  spoilageRate: number;
  sellingPoints: string;
}

interface DashboardViewProps {
  presets: ProductInput[];
  currentProduct: ProductInput;
  assetCount: number;
  completedPages: NavPage[];
  onSelectPreset: (preset: ProductInput) => void;
  onAddProduct: (draft: NewProductDraft) => void;
  onDeleteCustomProduct: (id: string) => void;
  onResetPresets: () => void;
  onNavigate: (page: NavPage) => void;
}

const HAN_INDEX = ['一', '二', '三', '四', '五'];

const EMPTY_DRAFT: NewProductDraft = {
  name: '',
  origin: '重庆·区县产地直发',
  category: '生鲜水果 / 地理标志农特产',
  spec: '5斤装精品装',
  unitCost: 18,
  shippingCost: 6,
  spoilageRate: 0.03,
  sellingPoints: '',
};

export const DashboardView: React.FC<DashboardViewProps> = ({
  presets,
  currentProduct,
  assetCount,
  completedPages,
  onSelectPreset,
  onAddProduct,
  onDeleteCustomProduct,
  onResetPresets,
  onNavigate,
}) => {
  const [showAddForm, setShowAddForm] = useState(false);
  const [draft, setDraft] = useState<NewProductDraft>(EMPTY_DRAFT);
  const [formError, setFormError] = useState('');

  const estPrice = getEffectiveRetailPrice(currentProduct);
  const hardCost = currentProduct.unitCost + currentProduct.shippingCost;
  const platformFeeRate = getPlatformFeeRate(currentProduct);
  const spoilageRate = getSpoilageRate(currentProduct);
  const platformFee = estPrice * platformFeeRate;
  const spoilageFee = estPrice * spoilageRate;
  const estMargin = calcNetMarginPct(estPrice, hardCost, platformFeeRate, spoilageRate, 0);

  const handleSubmitNew = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.name.trim()) {
      setFormError('请填写商品名称');
      return;
    }
    if (draft.unitCost <= 0) {
      setFormError('采购单价必须大于 0');
      return;
    }
    onAddProduct(draft);
    setDraft(EMPTY_DRAFT);
    setFormError('');
    setShowAddForm(false);
  };

  const tasks: {
    page: NavPage;
    title: string;
    detail: string;
    actionText: string;
  }[] = [
    {
      page: 'diagnosis',
      title: '核对三档零售价与 8% 扣点 + 损耗毛利',
      detail: '调取重庆同类商品参考价带，确认引流/主力/礼盒三档售价并同步至后续环节。',
      actionText: '去核价',
    },
    {
      page: 'sandbox',
      title: '上架前 5 角色买家试测与标题补全',
      detail: '检查初版标题是否缺净重、礼盒入口与坏损包赔，一键采纳修订版流入详情页。',
      actionText: '去试测',
    },
    {
      page: 'listing',
      title: '核对商品实拍图位、搜索标题与 6 屏详情',
      detail: '整理京东搜索标题、主图四角落款与 6 屏详情提纲，支持上传真图与导出 Markdown。',
      actionText: '去排版',
    },
    {
      page: 'script',
      title: '生成 45 秒产地拍摄分镜与口播台词',
      detail: '按产地溯源/开箱/直播间三种节奏输出可编辑分镜表，发给商家照着拍。',
      actionText: '看分镜',
    },
    {
      page: 'review',
      title: '归类历史差评并下发产地打包整改 SOP',
      detail: '使用加权领域引擎归类压损、漏油、烟灰误判等差评，联动测算年度降本账单。',
      actionText: '去归因',
    },
  ];

  return (
    <main className="ops-container">
      {/* 顶部后台上下文条 */}
      <section className="ops-header-strip">
        <div className="ops-title-block">
          <h1 className="ops-title">山城地标商家上架运营台</h1>
          <span className="ops-meta">
            OPC 托管看板 · 当前在手商品 {presets.length} 款 · 已存档案 {assetCount} 份
          </span>
        </div>
        <div className="ops-actions">
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => onNavigate('assets')}
          >
            打开交付档案 ({assetCount})
          </button>
          <button
            type="button"
            className="btn btn-accent btn-sm"
            onClick={() => onNavigate('diagnosis')}
          >
            立即核价：{currentProduct.name.split('（')[0]}
          </button>
        </div>
      </section>

      {/* 首屏高密度两栏：左台账+今日待办，右当前商品快速票据 */}
      <div className="console-grid">
        <div className="console-main">
          {/* 1. 重庆地标待上架商品台账 */}
          <div className="section-bar">
            <div className="section-title">
              <span>在管重庆地标商品台账</span>
              <span className="seal-tag seal-tag-dark">{presets.length} SKU</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => {
                  setFormError('');
                  setShowAddForm((v) => !v);
                }}
              >
                {showAddForm ? '收起表单' : '+ 新建商品'}
              </button>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={onResetPresets}
                title="恢复 4 款默认重庆地标示例商品"
              >
                重置样本
              </button>
            </div>
          </div>

          {showAddForm && (
            <form
              className="param-drawer"
              style={{ marginTop: 0, marginBottom: 14 }}
              onSubmit={handleSubmitNew}
            >
              <div className="param-grid-2">
                <div className="form-group">
                  <label className="form-label">商品名称 *</label>
                  <input
                    className="input"
                    placeholder="如：巫山脆李（高山冷链直发）"
                    value={draft.name}
                    onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">产区地标</label>
                  <input
                    className="input"
                    value={draft.origin}
                    onChange={(e) => setDraft({ ...draft, origin: e.target.value })}
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">类目</label>
                  <input
                    className="input"
                    value={draft.category}
                    onChange={(e) => setDraft({ ...draft, category: e.target.value })}
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">规格</label>
                  <input
                    className="input"
                    value={draft.spec}
                    onChange={(e) => setDraft({ ...draft, spec: e.target.value })}
                  />
                </div>
                <div className="form-row-2">
                  <div className="form-group">
                    <label className="form-label">采购单价（元）</label>
                    <input
                      type="number"
                      step="0.5"
                      min="0.5"
                      className="input mono"
                      value={draft.unitCost}
                      onChange={(e) => setDraft({ ...draft, unitCost: Number(e.target.value) || 0 })}
                    />
                  </div>
                  <div className="form-group">
                    <label className="form-label">物流包材（元）</label>
                    <input
                      type="number"
                      step="0.5"
                      min="0"
                      className="input mono"
                      value={draft.shippingCost}
                      onChange={(e) => setDraft({ ...draft, shippingCost: Number(e.target.value) || 0 })}
                    />
                  </div>
                </div>
                <div className="form-group">
                  <label className="form-label">损耗预留率（%）</label>
                  <input
                    type="number"
                    step="0.5"
                    min="0"
                    max="30"
                    className="input mono"
                    value={Number((draft.spoilageRate * 100).toFixed(1))}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        spoilageRate: Math.max(0, Math.min(0.3, (Number(e.target.value) || 0) / 100)),
                      })
                    }
                  />
                </div>
                <div className="form-group param-span-full" style={{ marginBottom: 4 }}>
                  <label className="form-label">核心卖点</label>
                  <input
                    className="input"
                    placeholder="如：高山昼夜温差、爽脆离核、泡沫箱冰袋现发"
                    value={draft.sellingPoints}
                    onChange={(e) => setDraft({ ...draft, sellingPoints: e.target.value })}
                  />
                </div>
              </div>
              {formError && (
                <div style={{ fontSize: 12, color: 'var(--brand-red)', marginBottom: 8 }}>
                  {formError}
                </div>
              )}
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setShowAddForm(false)}
                >
                  取消
                </button>
                <button type="submit" className="btn btn-accent btn-sm">
                  添加并切换至该商品
                </button>
              </div>
            </form>
          )}

          <table className="data-table">
            <thead>
              <tr>
                <th style={{ width: 92 }}>实拍图位</th>
                <th>品名与产区</th>
                <th style={{ width: 140 }}>规格</th>
                <th style={{ width: 120 }}>硬成本 / 建议价</th>
                <th style={{ width: 88 }}>状态</th>
                <th style={{ width: 72, textAlign: 'right' }}>操作</th>
              </tr>
            </thead>
            <tbody>
              {presets.map((item, idx) => {
                const isSelected = item.id === currentProduct.id;
                const itemCost = item.unitCost + item.shippingCost;
                const itemPrice = getEffectiveRetailPrice(item);
                const shortName = item.name.split('（')[0];
                const shortOrigin = item.origin.split('·')[0];

                return (
                  <tr
                    key={item.id}
                    className={`row-clickable ${isSelected ? 'row-active' : ''}`}
                    onClick={() => onSelectPreset(item)}
                  >
                    <td>
                      <div className="sku-placeholder-box">
                        <span className="sku-placeholder-name">{shortName}</span>
                        <span className="sku-placeholder-origin">{shortOrigin}</span>
                      </div>
                    </td>
                    <td>
                      <div className="serif" style={{ fontWeight: 700, fontSize: 14.5 }}>
                        {shortName}
                        {item.isCustom && (
                          <span className="seal-tag seal-tag-green" style={{ marginLeft: 6 }}>
                            自建
                          </span>
                        )}
                      </div>
                      <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>
                        {item.origin} · {item.targetChannel.split('/')[0]}
                      </div>
                    </td>
                    <td className="mono" style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                      {item.spec.split('（')[0]}
                    </td>
                    <td className="mono" style={{ fontSize: 12.5 }}>
                      <div>¥{itemCost.toFixed(1)}</div>
                      <div style={{ color: isSelected ? 'var(--brand-red)' : 'var(--text-primary)', fontWeight: 600 }}>
                        建议 ¥{itemPrice.toFixed(1)}
                      </div>
                    </td>
                    <td>
                      <span className="dot-label">
                        <span
                          className="dot-sm"
                          style={{
                            background: isSelected
                              ? 'var(--brand-red)'
                              : item.recommendedPrice
                              ? 'var(--green)'
                              : idx % 2 === 0
                              ? 'var(--green)'
                              : '#D97706',
                          }}
                        />
                        {isSelected ? '操作中' : item.recommendedPrice ? '已核价' : idx % 2 === 0 ? '已建档' : '待复核'}
                      </span>
                    </td>
                    <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                      <div style={{ display: 'inline-flex', gap: 4 }}>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={(e) => {
                            e.stopPropagation();
                            onSelectPreset(item);
                            onNavigate('diagnosis');
                          }}
                        >
                          核价
                        </button>
                        {item.isCustom && (
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            style={{ color: 'var(--brand-red)' }}
                            onClick={(e) => {
                              e.stopPropagation();
                              onDeleteCustomProduct(item.id);
                            }}
                          >
                            删
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>

          {/* 2. 今日上架待办任务清单 */}
          <div className="section-bar" style={{ marginTop: 22 }}>
            <div className="section-title">
              <span>今日上架待办清单 · {currentProduct.name.split('（')[0]}</span>
            </div>
            <span className="section-sub">
              已完成 {completedPages.length} / {tasks.length}
            </span>
          </div>

          <table className="data-table">
            <thead>
              <tr>
                <th style={{ width: 52 }}>序号</th>
                <th>作业环节与说明</th>
                <th style={{ width: 92 }}>进度</th>
                <th style={{ width: 84, textAlign: 'right' }}>执行</th>
              </tr>
            </thead>
            <tbody>
              {tasks.map((task, index) => {
                const done = completedPages.includes(task.page);
                return (
                  <tr key={task.page}>
                    <td className="serif" style={{ fontWeight: 700, fontSize: 14 }}>
                      {HAN_INDEX[index]}、
                    </td>
                    <td>
                      <div style={{ fontWeight: 600 }}>{task.title}</div>
                      <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>
                        {task.detail}
                      </div>
                    </td>
                    <td>
                      <span className="dot-label">
                        <span
                          className="dot-sm"
                          style={{ background: done ? 'var(--green)' : '#D97706' }}
                        />
                        {done ? '已核对' : '待处理'}
                      </span>
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => onNavigate(task.page)}
                      >
                        {task.actionText}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* 右栏：电商票据式当前商品快速核价单 */}
        <aside className="receipt-box">
          <div className="receipt-barcode" aria-hidden="true" />
          <div className="receipt-head">
            <div>
              <div className="receipt-title">{currentProduct.name.split('（')[0]}</div>
              <div className="mono" style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>
                {currentProduct.origin.split('·')[0]} · {currentProduct.spec.split('（')[0]}
              </div>
            </div>
            <span className="seal-tag">{currentProduct.recommendedPrice ? '已核价' : '待核价'}</span>
          </div>

          <div style={{ marginTop: 10 }}>
            <div className="receipt-row">
              <span className="receipt-row-label">产地采购单价</span>
              <span className="receipt-row-val">¥{currentProduct.unitCost.toFixed(1)}</span>
            </div>
            <div className="receipt-row">
              <span className="receipt-row-label">包材及快递费</span>
              <span className="receipt-row-val">¥{currentProduct.shippingCost.toFixed(1)}</span>
            </div>
            <div className="receipt-row">
              <span className="receipt-row-label">硬成本合计</span>
              <span className="receipt-row-val">¥{hardCost.toFixed(1)}</span>
            </div>
            <div className="receipt-row">
              <span className="receipt-row-label">
                平台费率 ({(platformFeeRate * 100).toFixed(1)}%)
              </span>
              <span className="receipt-row-val">¥{platformFee.toFixed(1)}</span>
            </div>
            <div className="receipt-row">
              <span className="receipt-row-label">
                损耗预留 ({(spoilageRate * 100).toFixed(1)}%)
              </span>
              <span className="receipt-row-val">¥{spoilageFee.toFixed(1)}</span>
            </div>
          </div>

          <hr className="receipt-dashed" />

          <div className="receipt-row">
            <span className="receipt-row-label" style={{ fontWeight: 600, color: 'var(--text-primary)' }}>
              主力建议零售价
            </span>
            <span className="receipt-row-val" style={{ fontSize: 20, color: 'var(--brand-red)' }}>
              ¥{estPrice.toFixed(1)}
            </span>
          </div>
          <div className="receipt-row">
            <span className="receipt-row-label">扣点与损耗后毛利率</span>
            <span className="receipt-row-val" style={{ color: 'var(--green)' }}>
              {estMargin.toFixed(1)}%
            </span>
          </div>

          <hr className="receipt-dashed" />

          <div style={{ fontSize: 12, color: 'var(--text-secondary)', lineHeight: 1.6 }}>
            <span className="seal-tag seal-tag-green" style={{ marginRight: 6 }}>
              渠道
            </span>
            {currentProduct.targetChannel}
          </div>
          <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 6, lineHeight: 1.55 }}>
            {currentProduct.sellingPoints}
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginTop: 14 }}>
            <button
              type="button"
              className="btn btn-accent"
              onClick={() => onNavigate('diagnosis')}
            >
              展开定价票据
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => onNavigate('sandbox')}
            >
              买家沙盒试测
            </button>
          </div>
        </aside>
      </div>
    </main>
  );
};
