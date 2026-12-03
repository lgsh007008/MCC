// 租户角色与权限目录（product/账号与权限.md R-账号与权限-003 / R-账号与权限-006）：
// 系统角色仅 ADMIN（全局行，权限以本文件常量为准）；自定义角色按租户隔离，
// 权限来自固定 SCOPES 目录，且不能包含 account:manage。
// 服务端守卫与前端菜单共用同一份；权限列表由服务端下发，前端不自行推断。

export const SCOPES = [
  'order:view',
  'order:manage',
  'customer:view',
  'customer:manage',
  'purchase:view',
  'purchase:manage',
  'supplier:view',
  'supplier:manage',
  'finance:view',
  'finance:manage',
  'production:view',
  'production:manage',
  'inventory:view',
  'inventory:manage',
  'packaging:view',
  'packaging:manage',
  'profit:view',
  'workbench:view',
  'group_standard:dashboard:view',
  'group_standard:project:view',
  'group_standard:project:manage',
  'group_standard:project:import',
  'group_standard:project:export',
  'group_standard:topic:view',
  'group_standard:topic:manage',
  'group_standard:topic:approve',
  'group_standard:opinion:view',
  'group_standard:opinion:manage',
  'group_standard:opinion:import',
  'group_standard:opinion:export',
  'group_standard:member:view',
  'group_standard:member:manage',
  'group_standard:member:export',
  'group_standard:association:view',
  'group_standard:association:manage',
  'group_standard:document:upload',
  'group_standard:document:delete',
  'account:manage',
  'audit:view',
] as const;
export type Scope = (typeof SCOPES)[number];

export interface ScopeCatalogItem {
  scope: Scope;
  /** 页面级档位：查看 / 维护 / 全部 */
  label: string;
}

export interface ScopeDomain {
  domain: string;
  label: string;
  scopes: ScopeCatalogItem[];
}

/** 权限域 + 当前租户是否可用（服务端权限目录下发，供角色编辑器分区） */
export interface ScopeDomainAvailability extends ScopeDomain {
  available: boolean;
}

/** 统计角色上当前不可用的权限数量（角色列表提示） */
export function countUnavailableScopes(
  scopes: readonly Scope[],
  domains: readonly ScopeDomainAvailability[],
): number {
  const granted = new Set(scopes);
  let count = 0;
  for (const domain of domains) {
    if (domain.available) {
      continue;
    }
    for (const item of domain.scopes) {
      if (granted.has(item.scope)) {
        count += 1;
      }
    }
  }
  return count;
}

// 权限目录（按领域分组，供角色编辑器与权限说明弹窗使用）
export const SCOPE_DOMAINS: readonly ScopeDomain[] = [
  {
    domain: 'order',
    label: '销售单',
    scopes: [
      { scope: 'order:view', label: '查看' },
      { scope: 'order:manage', label: '维护' },
    ],
  },
  {
    domain: 'customer',
    label: '客户档案',
    scopes: [
      { scope: 'customer:view', label: '查看' },
      { scope: 'customer:manage', label: '维护' },
    ],
  },
  {
    domain: 'purchase',
    label: '采购单',
    scopes: [
      { scope: 'purchase:view', label: '查看' },
      { scope: 'purchase:manage', label: '维护' },
    ],
  },
  {
    domain: 'supplier',
    label: '供应商',
    scopes: [
      { scope: 'supplier:view', label: '查看' },
      { scope: 'supplier:manage', label: '维护' },
    ],
  },
  {
    domain: 'production',
    label: '生产单据',
    scopes: [
      { scope: 'production:view', label: '查看' },
      { scope: 'production:manage', label: '维护' },
    ],
  },
  {
    domain: 'inventory',
    label: '库存',
    scopes: [
      { scope: 'inventory:view', label: '查看' },
      { scope: 'inventory:manage', label: '维护' },
    ],
  },
  {
    domain: 'finance',
    label: '财务',
    scopes: [
      { scope: 'finance:view', label: '查看' },
      { scope: 'finance:manage', label: '维护' },
    ],
  },
  {
    domain: 'packaging',
    label: '包装设计',
    scopes: [
      { scope: 'packaging:view', label: '查看' },
      { scope: 'packaging:manage', label: '维护' },
    ],
  },
  {
    domain: 'profit',
    label: '材料毛利',
    scopes: [{ scope: 'profit:view', label: '查看' }],
  },
  {
    domain: 'workbench',
    label: '经营工作台',
    scopes: [{ scope: 'workbench:view', label: '查看' }],
  },
  {
    domain: 'group_standard',
    label: '团标',
    scopes: [
      { scope: 'group_standard:dashboard:view', label: '数据看板' },
      { scope: 'group_standard:project:view', label: '项目查看' },
      { scope: 'group_standard:project:manage', label: '项目维护' },
      { scope: 'group_standard:project:import', label: '项目导入' },
      { scope: 'group_standard:project:export', label: '项目导出' },
      { scope: 'group_standard:topic:view', label: '选题查看' },
      { scope: 'group_standard:topic:manage', label: '选题维护' },
      { scope: 'group_standard:topic:approve', label: '批准立项' },
      { scope: 'group_standard:opinion:view', label: '意见查看' },
      { scope: 'group_standard:opinion:manage', label: '意见维护' },
      { scope: 'group_standard:opinion:import', label: '意见导入' },
      { scope: 'group_standard:opinion:export', label: '意见导出' },
      { scope: 'group_standard:member:view', label: '参编单位查看' },
      { scope: 'group_standard:member:manage', label: '参编单位维护' },
      { scope: 'group_standard:member:export', label: '参编单位导出' },
      { scope: 'group_standard:association:view', label: '归口协会查看' },
      { scope: 'group_standard:association:manage', label: '归口协会维护' },
      { scope: 'group_standard:document:upload', label: '附件上传' },
      { scope: 'group_standard:document:delete', label: '附件删除' },
    ],
  },
  {
    domain: 'account',
    label: '账号管理',
    scopes: [{ scope: 'account:manage', label: '全部' }],
  },
  {
    domain: 'audit',
    label: '审计日志',
    scopes: [{ scope: 'audit:view', label: '查看' }],
  },
];

// ── 系统角色 ────────────────────────────────────────────────────
// 系统角色仅 ADMIN：全局行（tenant_id 为空），不可编辑 / 删除，只能复制。
// id 为迁移写入的固定值（见 packages/db/prisma/migrations 的角色迁移）。
export const SYSTEM_ROLE_ID = '00000000-0000-4000-8000-0000000000ad';
export const SYSTEM_ROLE_CODE = 'ADMIN';
export const SYSTEM_ROLE_NAME = '管理员';
export const SYSTEM_ROLE_DESCRIPTION = '系统角色：全部权限，不可编辑';
export const SYSTEM_ROLE_SCOPES: readonly Scope[] = SCOPES;

/** 自定义角色不能包含的 scope：账号管理只归系统 ADMIN */
export const FORBIDDEN_CUSTOM_SCOPE: Scope = 'account:manage';

/** 可分配给自定义角色的 scope 目录 */
export const ASSIGNABLE_SCOPES: readonly Scope[] = SCOPES.filter(
  (scope) => scope !== FORBIDDEN_CUSTOM_SCOPE,
);

export interface RoleSummary {
  id: string;
  code: string;
  name: string;
  isSystem: boolean;
}

export interface RoleDetail extends RoleSummary {
  description: string;
  isActive: boolean;
  isMigration: boolean;
  scopes: Scope[];
}

// ── 旧角色迁移模板（仅现有租户回填使用；新租户不 seed）──────────
// 权限沿用旧四角色矩阵；迁移角色落库后是普通自定义角色，可编辑 / 删除。
export const LEGACY_ROLE_CODES = ['SALES', 'FINANCE', 'WORKER'] as const;
export type LegacyRoleCode = (typeof LEGACY_ROLE_CODES)[number];

export interface MigrationRoleTemplate {
  code: LegacyRoleCode;
  name: string;
  description: string;
  scopes: readonly Scope[];
}

export const MIGRATION_ROLE_TEMPLATES: readonly MigrationRoleTemplate[] = [
  {
    code: 'SALES',
    name: '销售',
    description: '由旧系统角色「销售」迁移生成',
    scopes: [
      'order:view',
      'order:manage',
      'customer:view',
      'customer:manage',
      'purchase:view',
      'purchase:manage',
      'supplier:view',
      'supplier:manage',
      'finance:view',
      'finance:manage',
      'production:view',
      'production:manage',
      'inventory:view',
      'inventory:manage',
      'packaging:view',
      'packaging:manage',
    ],
  },
  {
    code: 'FINANCE',
    name: '财务',
    description: '由旧系统角色「财务」迁移生成',
    scopes: [
      'order:view',
      'customer:view',
      'purchase:view',
      'supplier:view',
      'finance:view',
      'finance:manage',
      'production:view',
      'inventory:view',
      'packaging:view',
    ],
  },
  {
    code: 'WORKER',
    name: '工人',
    description: '由旧系统角色「工人」迁移生成',
    scopes: ['order:view'],
  },
];

// 旧角色 code → 显示名（仅用于审计日志等历史记录展示）
export const LEGACY_ROLE_LABELS: Record<string, string> = {
  ADMIN: '管理员',
  SALES: '销售',
  FINANCE: '财务',
  WORKER: '工人',
};

// ── 角色字段约束 ────────────────────────────────────────────────
export const ROLE_CODE_PATTERN = /^[A-Z][A-Z0-9_]{0,31}$/;
export const ROLE_NAME_MAX = 32;
export const ROLE_DESCRIPTION_MAX = 200;

export function isScope(value: unknown): value is Scope {
  return typeof value === 'string' && (SCOPES as readonly string[]).includes(value);
}

export function isAssignableScope(value: unknown): value is Scope {
  return isScope(value) && value !== FORBIDDEN_CUSTOM_SCOPE;
}

export function isReservedRoleCode(code: string): boolean {
  return code.trim().toUpperCase() === SYSTEM_ROLE_CODE;
}

/** 归一化权限列表：去重、过滤非法值，并按目录顺序排序 */
export function normalizeScopes(values: readonly unknown[]): Scope[] {
  const set = new Set(values.filter(isScope));
  return SCOPES.filter((scope) => set.has(scope));
}

/** manage 包含同域 view（技术方案 §8.2）：权限目录只列 manage 时也自动放开查看 */
export function scopeSatisfied(granted: readonly Scope[], required: Scope): boolean {
  // 未登记的 scope 一律拒绝：避免 account:manage 之类无 view 配对的域被包含规则误放开
  if (!(SCOPES as readonly string[]).includes(required)) {
    return false;
  }
  if (granted.includes(required)) {
    return true;
  }
  if (!required.endsWith(':view')) {
    return false;
  }
  const manage = `${required.slice(0, -':view'.length)}:manage` as Scope;
  return (SCOPES as readonly string[]).includes(manage) && granted.includes(manage);
}

/** 按服务端下发的有效权限判定；未知值忽略，安全边界仍在服务端 */
export function hasPermission(
  permissions: readonly string[] | null | undefined,
  scope: Scope,
): boolean {
  return scopeSatisfied(normalizeScopes(permissions ?? []), scope);
}

// ── 平台运营身份（design/账号与权限.md R-账号与权限-004）────────────
// 与租户角色是两套命名空间，互不授予；当前只有一个平台角色。

export const PLATFORM_ROLES = ['PLATFORM_ADMIN'] as const;
export type PlatformRole = (typeof PLATFORM_ROLES)[number];

export const PLATFORM_SCOPES = [
  'platform:tenant:view',
  'platform:tenant:manage',
  'platform:account:manage',
  'platform:audit:view',
] as const;
export type PlatformScope = (typeof PLATFORM_SCOPES)[number];

export const PLATFORM_ROLE_SCOPES: Record<PlatformRole, readonly PlatformScope[]> = {
  PLATFORM_ADMIN: PLATFORM_SCOPES,
};

export const PLATFORM_ROLE_LABELS: Record<PlatformRole, string> = {
  PLATFORM_ADMIN: '平台运营',
};

export function isPlatformRole(value: unknown): value is PlatformRole {
  return typeof value === 'string' && (PLATFORM_ROLES as readonly string[]).includes(value);
}

/** 平台 manage 包含同域 view（仅 platform:tenant 有 view/manage 配对） */
export function platformScopeSatisfied(
  granted: readonly PlatformScope[],
  required: PlatformScope,
): boolean {
  if (!(PLATFORM_SCOPES as readonly string[]).includes(required)) {
    return false;
  }
  if (granted.includes(required)) {
    return true;
  }
  if (!required.endsWith(':view')) {
    return false;
  }
  const manage = `${required.slice(0, -':view'.length)}:manage` as PlatformScope;
  return (PLATFORM_SCOPES as readonly string[]).includes(manage) && granted.includes(manage);
}

export function hasPlatformScope(
  role: string | null | undefined,
  scope: PlatformScope,
): boolean {
  return isPlatformRole(role) && platformScopeSatisfied(PLATFORM_ROLE_SCOPES[role], scope);
}
