import React from 'react';
import { NavPage, ProductInput } from '../types';

interface DashboardViewProps {
  presets: ProductInput[];
  currentProduct: ProductInput;
  assetCount: number;
  completedPages: NavPage[];
  onSelectPreset: (preset: ProductInput) => void;
  onNavigate: (page: NavPage) => void;
}

const HAN_INDEX = ['一', '二', '三', '四', '五'];

export const DashboardView: React.FC<DashboardViewProps> = ({
  presets,
  currentProduct,
  assetCount,
  completedPages,
  onSelectPreset,
  onNavigate,
}) => {
  const calcRetailPrice = (p: ProductInput) =>
    Math.max(19.9, Math.round((p.unitCost + p.shippingCost) * 1.65) + 0.9);

  const estPrice = calcRetailPrice(currentProduct);
  const hardCost = currentProduct.unitCost + currentProduct.shippingCost;
  const platformFee = estPrice * 0.08;
  const estMargin = estPrice > 0 ? Math.round(((estPrice - hardCost - platformFee) / estPrice) * 100) : 0;

  const tasks: {
    page: NavPage;
    title: string;
    detail: string;
    actionText: string;
  }[] = [
    {
      page: 'diagnosis',
      title: '核对三档零售价与 8% 平台扣点毛利',
      detail: '调取重庆同类商品参考价带，确认引流/主力/礼盒三档售价并导出核价票据。',
      actionText: '去核价',
    },
    {
      page: 'sandbox',
      title: '上架前 5 角色买家试测与标题补全',
      detail: '检查初版标题是否缺净重、礼盒入口与坏损包赔，补充后复测模拟下单意愿。',
      actionText: '去试测',
    },
    {
      page: 'listing',
      title: '核对商品实拍图位、搜索标题与 6 屏详情',
      detail: '整理京东搜索标题、主图四角落款与 6 屏详情提纲，支持一键复制导出。',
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
      detail: '汇总压损、漏油、烟灰误判等常见差评，联动测算单店年度降本账单。',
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
              <span className="seal-tag seal-tag-dark">4 SKU</span>
            </div>
            <span className="section-sub">点击行切换当前操作商品</span>
          </div>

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
                const itemPrice = calcRetailPrice(item);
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
                              : idx % 2 === 0
                              ? 'var(--green)'
                              : '#D97706',
                          }}
                        />
                        {isSelected ? '操作中' : idx % 2 === 0 ? '已核价' : '待复核'}
                      </span>
                    </td>
                    <td style={{ textAlign: 'right' }}>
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
            <span className="seal-tag">待核价</span>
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
              <span className="receipt-row-label">预估平台扣点 (8%)</span>
              <span className="receipt-row-val">¥{platformFee.toFixed(1)}</span>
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
            <span className="receipt-row-label">扣点后预估毛利率</span>
            <span className="receipt-row-val" style={{ color: 'var(--green)' }}>
              {estMargin}%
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
