import { ProductInput } from '../types';

export const DEFAULT_PLATFORM_FEE = 0.08;
export const DEFAULT_SPOILAGE_RATE = 0.03;
export const DEFAULT_GIFT_PKG_COST = 4.5;

export const JD_FEE_PRESETS: { label: string; rate: number; hint: string }[] = [
  {
    label: '春晓满返期 0.6%',
    rate: 0.006,
    hint: '2026春晓新商月销达3万享100%佣金返还，仅计0.6%交易服务费',
  },
  {
    label: '生鲜常规 3.6%',
    rate: 0.036,
    hint: '京东POP生鲜约3%运营支持服务费 + 0.6%交易服务费',
  },
  {
    label: '食品常规 5.6%',
    rate: 0.056,
    hint: '京东POP食品调味约5%运营支持服务费 + 0.6%交易服务费',
  },
  {
    label: '综合预留 8.0%',
    rate: 0.08,
    hint: '含类目扣点、交易服务费及基础促销券折让的保守测算口径',
  },
];

export function getPlatformFeeRate(product: ProductInput): number {
  const rate = product.platformFeeRate;
  if (typeof rate === 'number' && Number.isFinite(rate) && rate >= 0 && rate <= 0.3) {
    return rate;
  }
  return DEFAULT_PLATFORM_FEE;
}

export function getSpoilageRate(product: ProductInput): number {
  const rate = product.spoilageRate;
  if (typeof rate === 'number' && Number.isFinite(rate) && rate >= 0 && rate <= 0.5) {
    return rate;
  }
  return DEFAULT_SPOILAGE_RATE;
}

export function getBaselineRetailPrice(product: ProductInput): number {
  const hardCost = Math.max(1, product.unitCost + product.shippingCost);
  return Math.max(19.9, Number((Math.round(hardCost * 1.65) + 0.9).toFixed(1)));
}

export function getEffectiveRetailPrice(product: ProductInput): number {
  if (
    typeof product.recommendedPrice === 'number' &&
    Number.isFinite(product.recommendedPrice) &&
    product.recommendedPrice > 0
  ) {
    return Number(product.recommendedPrice.toFixed(1));
  }
  return getBaselineRetailPrice(product);
}

export function calcNetMarginPct(
  price: number,
  hardCost: number,
  platformFeeRate = DEFAULT_PLATFORM_FEE,
  spoilageRate = DEFAULT_SPOILAGE_RATE,
  extraPkgCost = 0
): number {
  if (!Number.isFinite(price) || price <= 0) return 0;
  const net = price * (1 - platformFeeRate - spoilageRate) - (hardCost + extraPkgCost);
  return Number(((net / price) * 100).toFixed(1));
}
