'use client';

import { useQuery } from '@tanstack/react-query';
import { hasPermission, resolveWorkbenchCards, type Scope } from '@mcc/shared';
import {
  currentExtensions,
  currentPermissions,
  currentUsername,
  useAuthSessionVersion,
} from '@/lib/auth/session';
import { api } from '@/lib/api';
import {
  FinanceSummaryCard,
  InventorySummaryCard,
  ProductionBatchesCard,
  RecentPurchaseOrdersCard,
  RecentSaleOrdersCard,
  WorkbenchQuickActions,
} from '@/components/workbench/workbench-cards';

// 经营工作台（product/workbench.md R-工作台-001 / design/workbench.md §4）：
// 首页模式可指向本页（R-平台布局-005）；工作台模块只做入口闸门，业务数据由各区块调用公开接口。
// `/admin` 仍是内核兜底首页；本页不改变首页标签语义。

function cardOf(key: string): React.ReactElement | null {
  switch (key) {
    case 'finance.summary':
      return <FinanceSummaryCard />;
    case 'production.batches':
      return <ProductionBatchesCard />;
    case 'inventory.summary':
      return <InventorySummaryCard />;
    case 'order.recent':
      return <RecentSaleOrdersCard />;
    case 'purchase.recent':
      return <RecentPurchaseOrdersCard />;
    default:
      return null;
  }
}

export default function WorkbenchPage(): React.ReactElement {
  const sessionVersion = useAuthSessionVersion();
  void sessionVersion;

  const extensions = currentExtensions();
  const permissions = currentPermissions();
  const username = currentUsername();

  const contextQuery = useQuery({
    queryKey: ['workbench-context'],
    queryFn: async (): Promise<{ cards: Array<{ key: string }> }> => {
      const { data, response } = await api.GET('/api/v1/workbench/context');
      if (!response.ok || !data) {
        throw new Error('工作台未开通或当前账号无权限');
      }
      return data;
    },
  });

  if (extensions === null || permissions === null || contextQuery.isPending) {
    return (
      <div className="flex flex-1 items-center justify-center p-7 text-sm text-muted-foreground">
        正在加载工作台…
      </div>
    );
  }

  if (contextQuery.isError) {
    return (
      <div className="flex flex-1 items-center justify-center p-7">
        <div className="rounded-lg border border-border bg-card p-6 text-center">
          <p className="text-base font-medium">工作台暂不可用</p>
          <p className="mt-1 text-sm text-muted-foreground">
            {contextQuery.error instanceof Error
              ? contextQuery.error.message
              : '请联系平台运营确认工作台是否已开通'}
          </p>
        </div>
      </div>
    );
  }

  const activeModuleKeys = extensions.map((extension) => extension.moduleKey);
  const cards = resolveWorkbenchCards(activeModuleKeys, permissions);
  const hasScope = (scope: Scope): boolean => hasPermission(permissions, scope);
  const date = new Intl.DateTimeFormat('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());

  return (
    <div className="flex flex-1 flex-col gap-6 p-7" data-testid="workbench-page">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold">经营工作台</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {username ? `${username}，` : ''}
            今天要看的内容都在这里
          </p>
        </div>
        <p className="text-xs text-muted-foreground">{date}</p>
      </header>

      {cards.length === 0 ? (
        <section className="rounded-lg border border-border bg-card p-6 text-center">
          <p className="text-base font-medium">当前账号暂无可用工作台内容</p>
          <p className="mt-1 text-sm text-muted-foreground">
            请联系管理员确认模块与权限配置。
          </p>
        </section>
      ) : (
        <div className="grid gap-4 xl:grid-cols-2">
          {cards.map((card) => (
            <div key={card.key}>{cardOf(card.key)}</div>
          ))}
        </div>
      )}

      <WorkbenchQuickActions hasScope={hasScope} />
    </div>
  );
}
