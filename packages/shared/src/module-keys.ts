// 业务模块标识清单（ADR-017 / design/租户.md §6.5）：唯一维护处。
// 服务端扩展注册表按此清单强约束「每个标识必须有定义」；前端菜单与角色页
// 「未开通」标记必须覆盖，漏写由编译或单测拦截，避免前后端各写一份清单漂移。
export const MODULE_KEYS = [
  'order',
  'customer',
  'purchase',
  'supplier',
  'production',
  'finance',
  'packaging',
  'sawmill_workbench',
  'group_standard',
] as const;

export type ModuleKey = (typeof MODULE_KEYS)[number];

export const isModuleKey = (value: string): value is ModuleKey =>
  (MODULE_KEYS as readonly string[]).includes(value);

// 权限域 → 模块（角色页「未开通」标记）：一个模块可对应多个权限域
// （库存归生产、材料毛利归订单）；内核域（账号、审计）不属于任何业务模块，值为 null。
export const SCOPE_DOMAIN_MODULE: Record<string, ModuleKey | null> = {
  order: 'order',
  customer: 'customer',
  purchase: 'purchase',
  supplier: 'supplier',
  production: 'production',
  inventory: 'production',
  profit: 'order',
  finance: 'finance',
  packaging: 'packaging',
  workbench: 'sawmill_workbench',
  group_standard: 'group_standard',
  account: null,
  audit: null,
};

// 内核领域显示名（审计领域筛选）：只覆盖不属于业务模块的稳定内核域；
// 业务领域名一律取扩展记录，避免维护领域清单。
export const KERNEL_DOMAIN_LABELS: Record<string, string> = {
  auth: '账号与权限',
  tenant: '租户',
  audit: '审计',
};

/** 权限域在当前租户是否可用：内核域始终可用，业务域需对应模块处于启用扩展中。 */
export function isScopeDomainAvailable(
  domain: string,
  activeModuleKeys: readonly string[],
): boolean {
  const moduleKey = SCOPE_DOMAIN_MODULE[domain];
  return !moduleKey || activeModuleKeys.includes(moduleKey);
}
