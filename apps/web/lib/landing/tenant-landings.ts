// 租户落地页注册表（product/落地页.md R-006 / design/落地页.md §1.1）：
// 只存前缀与元数据，供 proxy 判断是否需要重写；组件映射见 tenant-landing-components.tsx。
// 02 为首个实例；前缀与服务端注册表、首页「查看独立站点」共用同一默认常量。
export type TenantLandingKey = 'wood-packaging';

export type TenantLanding = {
  key: TenantLandingKey;
  prefix: string;
  title: string;
  description: string;
};

import { DEFAULT_WOOD_PACKAGING_PREFIX } from './tenant-landing-constants';

const WOOD_PACKAGING_PREFIX = DEFAULT_WOOD_PACKAGING_PREFIX;

const TENANT_LANDINGS: readonly TenantLanding[] = [
  {
    key: 'wood-packaging',
    prefix: WOOD_PACKAGING_PREFIX,
    title: '木包装设计',
    description: '木箱与托盘的方案、图纸与料单在线生成，登录后使用完整工作台。',
  },
];

export function getTenantLanding(prefix: string | null | undefined): TenantLanding | null {
  if (!prefix) {
    return null;
  }
  const normalized = prefix.trim().toLowerCase();
  return TENANT_LANDINGS.find((item) => item.prefix === normalized) ?? null;
}
