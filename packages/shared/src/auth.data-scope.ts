// 角色级数据范围（ADR-021 / product/账号与权限.md R-账号与权限-008）：
// 数据范围按功能 scope 配置；资源登记表是前后端共用的事实源。
// 业务模块只登记 resource / scopeMode / ownerField / parentResource，具体 where 由服务端实现。

import type { Scope } from './auth.permissions';

export const DATA_SCOPE_TYPES = ['ALL', 'SELF', 'CUSTOM', 'INHERIT'] as const;
export type DataScopeType = (typeof DATA_SCOPE_TYPES)[number];

/** 解析后的数据范围不再包含 INHERIT */
export type ResolvedDataScopeType = Exclude<DataScopeType, 'INHERIT'>;

export const DATA_SCOPE_TYPE_LABELS: Record<DataScopeType, string> = {
  ALL: '全部',
  SELF: '仅本人',
  CUSTOM: '指定人员',
  INHERIT: '跟随查看',
};

/** 守卫解析后挂到当前用户上的数据范围；key 为 scope */
export interface ResolvedDataScope {
  type: ResolvedDataScopeType;
  /** ALL 为空；SELF 为当前用户；CUSTOM 为指定人员 */
  userIds: string[];
}

export type DataScopeMap = Record<string, ResolvedDataScope>;

export type DataScopeResourceMode = 'OWNED' | 'SHARED';

export interface DataScopeAction {
  scope: Scope;
  label: string;
  defaultType: DataScopeType;
  /** INHERIT 跟随的查看 scope */
  inheritScope?: Scope;
}

export interface DataScopeResource {
  resource: string;
  label: string;
  /** 所属权限域（SCOPE_DOMAINS.domain），非模块标识；库存 / 毛利等复用权限域名，经 SCOPE_DOMAIN_MODULE 归模块 */
  scopeDomain: string;
  scopeMode: DataScopeResourceMode;
  /** OWNED 必填；子表为空 */
  ownerField: string | null;
  /** 子表继承的父资源 */
  parentResource: string | null;
  actions: readonly DataScopeAction[];
}

const shared = (
  resource: string,
  label: string,
  scopeDomain: string,
  scopes: ReadonlyArray<[Scope, string]>,
): DataScopeResource => ({
  resource,
  label,
  scopeDomain,
  scopeMode: 'SHARED',
  ownerField: null,
  parentResource: null,
  actions: scopes.map(([scope, actionLabel]) => ({ scope, label: actionLabel, defaultType: 'ALL' })),
});

const child = (
  resource: string,
  label: string,
  scopeDomain: string,
  parentResource: string,
): DataScopeResource => ({
  resource,
  label,
  scopeDomain,
  scopeMode: 'OWNED',
  ownerField: null,
  parentResource,
  actions: [],
});

export const DATA_SCOPE_RESOURCES: readonly DataScopeResource[] = [
  {
    resource: 'group_standard:project',
    label: '团标项目',
    scopeDomain: 'group_standard',
    scopeMode: 'OWNED',
    ownerField: 'ownerId',
    parentResource: null,
    actions: [
      { scope: 'group_standard:project:view', label: '查看', defaultType: 'ALL' },
      { scope: 'group_standard:project:manage', label: '维护', defaultType: 'SELF' },
      {
        scope: 'group_standard:project:import',
        label: '导入',
        defaultType: 'INHERIT',
        inheritScope: 'group_standard:project:view',
      },
      {
        scope: 'group_standard:project:export',
        label: '导出',
        defaultType: 'INHERIT',
        inheritScope: 'group_standard:project:view',
      },
    ],
  },
  {
    resource: 'group_standard:topic',
    label: '团标选题',
    scopeDomain: 'group_standard',
    scopeMode: 'OWNED',
    ownerField: 'ownerId',
    parentResource: null,
    actions: [
      { scope: 'group_standard:topic:view', label: '查看', defaultType: 'ALL' },
      { scope: 'group_standard:topic:manage', label: '维护', defaultType: 'SELF' },
      {
        scope: 'group_standard:topic:approve',
        label: '批准',
        defaultType: 'INHERIT',
        inheritScope: 'group_standard:topic:view',
      },
    ],
  },
  {
    resource: 'group_standard:opinion',
    label: '团标意见',
    scopeDomain: 'group_standard',
    scopeMode: 'OWNED',
    ownerField: 'project.ownerId',
    parentResource: null,
    actions: [
      { scope: 'group_standard:opinion:view', label: '查看', defaultType: 'ALL' },
      { scope: 'group_standard:opinion:manage', label: '维护', defaultType: 'SELF' },
      {
        scope: 'group_standard:opinion:import',
        label: '导入',
        defaultType: 'INHERIT',
        inheritScope: 'group_standard:opinion:view',
      },
      {
        scope: 'group_standard:opinion:export',
        label: '导出',
        defaultType: 'INHERIT',
        inheritScope: 'group_standard:opinion:view',
      },
    ],
  },
  {
    resource: 'group_standard:member',
    label: '参编单位',
    scopeDomain: 'group_standard',
    scopeMode: 'OWNED',
    ownerField: 'projectLinks.project.ownerId',
    parentResource: null,
    actions: [
      { scope: 'group_standard:member:view', label: '查看', defaultType: 'ALL' },
      { scope: 'group_standard:member:manage', label: '维护', defaultType: 'SELF' },
      {
        scope: 'group_standard:member:export',
        label: '导出',
        defaultType: 'INHERIT',
        inheritScope: 'group_standard:member:view',
      },
    ],
  },
  shared('group_standard:association', '归口协会', 'group_standard', [
    ['group_standard:association:view', '查看'],
    ['group_standard:association:manage', '维护'],
  ]),
  {
    resource: 'group_standard:document',
    label: '项目附件',
    scopeDomain: 'group_standard',
    scopeMode: 'OWNED',
    ownerField: 'uploadedById',
    parentResource: null,
    actions: [
      {
        scope: 'group_standard:document:upload',
        label: '上传',
        defaultType: 'INHERIT',
        inheritScope: 'group_standard:project:view',
      },
      { scope: 'group_standard:document:delete', label: '删除', defaultType: 'SELF' },
    ],
  },

  // 业务主数据：P2 起按负责人收窄（ownerId）。
  {
    resource: 'order:sale_order',
    label: '销售单',
    scopeDomain: 'order',
    scopeMode: 'OWNED',
    ownerField: 'ownerId',
    parentResource: null,
    actions: [
      { scope: 'order:view', label: '查看', defaultType: 'ALL' },
      { scope: 'order:manage', label: '维护', defaultType: 'SELF' },
    ],
  },
  child('order:sale_order_item', '销售单明细', 'order', 'order:sale_order'),
  child('order:sale_order_cost_layer', '销售单成本层', 'order', 'order:sale_order'),
  {
    resource: 'customer:customer',
    label: '客户档案',
    scopeDomain: 'customer',
    scopeMode: 'OWNED',
    ownerField: 'ownerId',
    parentResource: null,
    actions: [
      { scope: 'customer:view', label: '查看', defaultType: 'ALL' },
      { scope: 'customer:manage', label: '维护', defaultType: 'SELF' },
    ],
  },
  {
    resource: 'purchase:purchase_order',
    label: '采购单',
    scopeDomain: 'purchase',
    scopeMode: 'OWNED',
    ownerField: 'ownerId',
    parentResource: null,
    actions: [
      { scope: 'purchase:view', label: '查看', defaultType: 'ALL' },
      { scope: 'purchase:manage', label: '维护', defaultType: 'SELF' },
    ],
  },
  {
    resource: 'supplier:supplier',
    label: '供应商',
    scopeDomain: 'supplier',
    scopeMode: 'OWNED',
    ownerField: 'ownerId',
    parentResource: null,
    actions: [
      { scope: 'supplier:view', label: '查看', defaultType: 'ALL' },
      { scope: 'supplier:manage', label: '维护', defaultType: 'SELF' },
    ],
  },
  {
    resource: 'finance:cash_entry',
    label: '资金流水',
    scopeDomain: 'finance',
    scopeMode: 'OWNED',
    ownerField: 'createdById',
    parentResource: null,
    actions: [
      { scope: 'finance:view', label: '查看', defaultType: 'ALL' },
      { scope: 'finance:manage', label: '维护', defaultType: 'SELF' },
    ],
  },
  // 资金账户与流水共用 finance:view / finance:manage，不重复登记动作
  shared('finance:account', '资金账户', 'finance', []),
  shared('production:production_batch', '生产批次', 'production', [
    ['production:view', '查看'],
    ['production:manage', '维护'],
  ]),
  child('production:material_issue', '原木领用', 'production', 'production:production_batch'),
  child('production:production_output', '方木产出', 'production', 'production:production_batch'),
  {
    resource: 'inventory:adjustment',
    label: '库存盘点',
    scopeDomain: 'inventory',
    scopeMode: 'OWNED',
    ownerField: 'createdBy',
    parentResource: null,
    actions: [
      { scope: 'inventory:view', label: '查看', defaultType: 'ALL' },
      { scope: 'inventory:manage', label: '维护', defaultType: 'SELF' },
    ],
  },
  {
    resource: 'packaging:packaging_project',
    label: '包装方案',
    scopeDomain: 'packaging',
    scopeMode: 'OWNED',
    ownerField: 'ownerId',
    parentResource: null,
    actions: [
      { scope: 'packaging:view', label: '查看', defaultType: 'ALL' },
      { scope: 'packaging:manage', label: '维护', defaultType: 'SELF' },
    ],
  },
  child('packaging:packaging_unit', '包装单元', 'packaging', 'packaging:packaging_project'),
  child('packaging:packaging_part', '包装构件', 'packaging', 'packaging:packaging_project'),
  // 模板库与材料库为租户共享主数据，与方案共用 packaging:view / manage
  shared('packaging:packaging_template', '模板库', 'packaging', []),
  shared('packaging:packaging_material', '材料库', 'packaging', []),
];

export interface DataScopeScopeMeta {
  resource: DataScopeResource;
  action: DataScopeAction;
}

const scopeMeta = new Map<Scope, DataScopeScopeMeta>();
for (const resource of DATA_SCOPE_RESOURCES) {
  for (const action of resource.actions) {
    scopeMeta.set(action.scope, { resource, action });
  }
}

/** 按功能 scope 查所属资源与动作；未登记返回 undefined（数据范围不生效） */
export function dataScopeMetaForScope(scope: Scope): DataScopeScopeMeta | undefined {
  return scopeMeta.get(scope);
}

export function dataScopeResourceForScope(scope: Scope): DataScopeResource | undefined {
  return scopeMeta.get(scope)?.resource;
}

/** 未配置时的默认范围：查看 ALL、维护 / 删除 SELF、导入 / 导出 / 批准 / 上传 INHERIT。 */
export function defaultDataScopeType(scope: Scope): DataScopeType {
  return scopeMeta.get(scope)?.action.defaultType ?? 'ALL';
}

export function isDataScopeType(value: unknown): value is DataScopeType {
  return typeof value === 'string' && (DATA_SCOPE_TYPES as readonly string[]).includes(value);
}

/** 共享资源只允许 ALL；INHERIT 只对导入 / 导出 / 批准 / 上传等动作开放。 */
export function normalizeScopeType(
  resource: DataScopeResource,
  action: DataScopeAction,
  scopeType: DataScopeType,
): DataScopeType {
  if (resource.scopeMode === 'SHARED') {
    return 'ALL';
  }
  if (scopeType === 'INHERIT' && action.inheritScope === undefined) {
    return action.defaultType === 'INHERIT' ? 'INHERIT' : action.defaultType;
  }
  return scopeType;
}

/** 当前登录人是否落在解析后的数据范围内 */
export function isInResolvedDataScope(
  value: ResolvedDataScope | undefined,
  ownerId: string | null | undefined,
): boolean {
  if (!value || value.type === 'ALL') {
    return true;
  }
  if (!ownerId) {
    return false;
  }
  return value.userIds.includes(ownerId);
}
