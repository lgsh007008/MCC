import { hasPermission, type Scope } from './auth.permissions';
import type { ModuleKey } from './module-keys';

// 经营工作台卡片目录（product/workbench.md R-工作台-001 / design/workbench.md §4）：
// 卡片只声明元数据与数据来源，不承载业务数值；前端按「模块已启用 + scope」裁剪后
// 分别调用各模块公开接口，工作台服务端不聚合业务数据，也不直读其他模块表。
export interface WorkbenchCardDefinition {
  key: string;
  title: string;
  description: string;
  moduleKey: ModuleKey;
  scope: Scope;
}

export const WORKBENCH_CARDS: readonly WorkbenchCardDefinition[] = [
  {
    key: 'finance.summary',
    title: '经营概览',
    description: '本月销售收入、采购支出与净额',
    moduleKey: 'finance',
    scope: 'finance:view',
  },
  {
    key: 'production.batches',
    title: '生产批次',
    description: '进行中批次与待结转金额',
    moduleKey: 'production',
    scope: 'production:view',
  },
  {
    key: 'inventory.summary',
    title: '库存概览',
    description: '原木 / 方木库存与负库存规格',
    moduleKey: 'production',
    scope: 'inventory:view',
  },
  {
    key: 'order.recent',
    title: '最近销售单',
    description: '最近 5 张销售单',
    moduleKey: 'order',
    scope: 'order:view',
  },
  {
    key: 'purchase.recent',
    title: '最近采购单',
    description: '最近 5 张采购单',
    moduleKey: 'purchase',
    scope: 'purchase:view',
  },
] as const;

/** 当前账号可见的卡片：租户已启用对应模块，且角色具备数据源 scope。 */
export function resolveWorkbenchCards(
  activeModuleKeys: readonly string[],
  permissions: readonly Scope[] | null,
): WorkbenchCardDefinition[] {
  if (permissions === null) {
    return [];
  }
  return WORKBENCH_CARDS.filter(
    (card) =>
      activeModuleKeys.includes(card.moduleKey) && hasPermission(permissions, card.scope),
  );
}
