import type { ComponentType } from 'react';
import type { TenantLandingKey } from './tenant-landings';
import { WoodPackagingTenantLanding } from '@/components/landing/tenants/wood-packaging';

// 租户落地页组件映射（design/落地页.md §1.1）：
// 只在服务端页面引用；新增租户时在此登记一项，proxy 不感知 React。
export const TENANT_LANDING_COMPONENTS: Record<TenantLandingKey, ComponentType> = {
  'wood-packaging': WoodPackagingTenantLanding,
};
