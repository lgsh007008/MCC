'use client';

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import type { ApiSchemas, Scope } from '@mcc/shared';
import { api } from '@/lib/api';
import { formatAmount, formatQuantity, formatVolume } from '@/lib/format';

// 经营工作台区块（product/workbench.md R-工作台-001 / design/workbench.md §4）：
// 每个区块独立请求、独立失败；数据全部来自既有模块公开接口，不在工作台直读表。

type FinanceSummary = ApiSchemas['FinanceSummaryDto'];
type InventorySummary = ApiSchemas['InventorySummaryDto'];
type ProductionBatchList = ApiSchemas['ProductionBatchListDto'];
type SaleOrderList = ApiSchemas['SaleOrderListDto'];
type PurchaseOrderList = ApiSchemas['PurchaseOrderListDto'];

const pad = (value: number): string => String(value).padStart(2, '0');
const today = (): string => {
  const now = new Date();
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
};
const monthStart = (): string => {
  const now = new Date();
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-01`;
};

const shortDate = (value: string): string => value.slice(0, 10);

export function WorkbenchBlock({
  title,
  description,
  href,
  children,
}: {
  title: string;
  description: string;
  href?: string;
  children: React.ReactNode;
}): React.ReactElement {
  return (
    <section className="rounded-lg border border-border bg-card p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-sm font-medium">{title}</h2>
          <p className="mt-1 text-xs text-muted-foreground">{description}</p>
        </div>
        {href ? (
          <Link href={href} className="shrink-0 text-xs text-link hover:underline">
            查看
          </Link>
        ) : null}
      </div>
      <div className="mt-4">{children}</div>
    </section>
  );
}

function BlockState({ text }: { text: string }): React.ReactElement {
  return <p className="text-sm text-muted-foreground">{text}</p>;
}

function Metric({ label, value }: { label: string; value: string }): React.ReactElement {
  return (
    <div>
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-1 text-xl font-semibold tabular-nums">{value}</p>
    </div>
  );
}

export function FinanceSummaryCard(): React.ReactElement {
  const dateFrom = monthStart();
  const dateTo = today();
  const query = useQuery({
    queryKey: ['finance-summary', dateFrom, dateTo],
    queryFn: async (): Promise<FinanceSummary> => {
      const { data, response } = await api.GET('/api/v1/finance/summary', {
        params: { query: { dateFrom, dateTo } },
      });
      if (!response.ok || !data) {
        throw new Error('经营概览加载失败');
      }
      return data;
    },
  });

  return (
    <WorkbenchBlock
      title="经营概览"
      description="本月销售收入、采购支出与净额"
      href="/admin/finance/summary"
    >
      {query.isPending ? (
        <BlockState text="加载中…" />
      ) : query.isError ? (
        <BlockState text="经营概览加载失败，请稍后重试" />
      ) : (
        <>
          <div className="grid grid-cols-3 gap-3">
            <Metric label="总收入" value={formatAmount(query.data.totalIncome)} />
            <Metric label="总支出" value={formatAmount(query.data.totalExpense)} />
            <Metric label="净额" value={formatAmount(query.data.netAmount)} />
          </div>
          <p className="mt-3 text-xs text-muted-foreground">
            本期 {query.data.orderCount} 张销售单、{query.data.purchaseCount} 张采购单、
            {query.data.cashEntryCount} 条收支流水
          </p>
        </>
      )}
    </WorkbenchBlock>
  );
}

export function ProductionBatchesCard(): React.ReactElement {
  const query = useQuery({
    queryKey: ['production-batches', 1, { status: 'open', pageSize: 5 }],
    queryFn: async (): Promise<ProductionBatchList> => {
      const { data, response } = await api.GET('/api/v1/production-batches', {
        params: { query: { page: 1, pageSize: 5, status: 'open' } },
      });
      if (!response.ok || !data) {
        throw new Error('生产批次加载失败');
      }
      return data;
    },
  });

  return (
    <WorkbenchBlock
      title="生产批次"
      description="进行中批次与待结转金额"
      href="/admin/production/batches"
    >
      {query.isPending ? (
        <BlockState text="加载中…" />
      ) : query.isError ? (
        <BlockState text="生产批次加载失败，请稍后重试" />
      ) : query.data.items.length === 0 ? (
        <BlockState text="暂无进行中的生产批次" />
      ) : (
        <div className="space-y-2">
          <p className="text-xs text-muted-foreground">共 {query.data.total} 个进行中批次</p>
          {query.data.items.map((batch) => (
            <div key={batch.id} className="flex items-center justify-between gap-3 text-sm">
              <div className="min-w-0">
                <p className="truncate font-medium">{batch.code}</p>
                <p className="text-xs text-muted-foreground">{shortDate(batch.batchDate)}</p>
              </div>
              <div className="shrink-0 text-right">
                <p className="tabular-nums">{formatVolume(batch.timberVolume)} m³</p>
                <p className="text-xs text-muted-foreground">
                  待结转 {formatAmount(batch.pendingAmount)}
                </p>
              </div>
            </div>
          ))}
        </div>
      )}
    </WorkbenchBlock>
  );
}

export function InventorySummaryCard(): React.ReactElement {
  const query = useQuery({
    queryKey: ['inventory-summary'],
    queryFn: async (): Promise<InventorySummary> => {
      const { data, response } = await api.GET('/api/v1/inventory/summary');
      if (!response.ok || !data) {
        throw new Error('库存概览加载失败');
      }
      return data;
    },
  });

  return (
    <WorkbenchBlock
      title="库存概览"
      description="原木 / 方木库存与负库存规格"
      href="/admin/production/inventory"
    >
      {query.isPending ? (
        <BlockState text="加载中…" />
      ) : query.isError ? (
        <BlockState text="库存概览加载失败，请稍后重试" />
      ) : query.data.needsOpening ? (
        <BlockState text="尚未设置期初库存" />
      ) : (
        <>
          <div className="grid grid-cols-3 gap-3">
            <Metric label="原木库存" value={`${formatQuantity(query.data.raw.quantity)} 吨`} />
            <Metric label="方木库存" value={`${formatVolume(query.data.timber.quantity)} m³`} />
            <Metric label="库存总值" value={formatAmount(query.data.totalAmount)} />
          </div>
          <p className="mt-3 text-xs text-muted-foreground">
            待结转 {formatAmount(query.data.pendingAmount)}；负库存规格 {query.data.negativeLineCount} 个
          </p>
        </>
      )}
    </WorkbenchBlock>
  );
}

export function RecentSaleOrdersCard(): React.ReactElement {
  const query = useQuery({
    queryKey: ['sale-orders', 1, { pageSize: 5 }],
    queryFn: async (): Promise<SaleOrderList> => {
      const { data, response } = await api.GET('/api/v1/sale-orders', {
        params: { query: { page: 1, pageSize: 5 } },
      });
      if (!response.ok || !data) {
        throw new Error('最近销售单加载失败');
      }
      return data;
    },
  });

  return (
    <WorkbenchBlock
      title="最近销售单"
      description="最近 5 张销售单"
      href="/admin/sale-orders"
    >
      {query.isPending ? (
        <BlockState text="加载中…" />
      ) : query.isError ? (
        <BlockState text="最近销售单加载失败，请稍后重试" />
      ) : query.data.items.length === 0 ? (
        <BlockState text="暂无销售单" />
      ) : (
        <div className="space-y-2">
          {query.data.items.map((order) => (
            <Link
              key={order.id}
              href={`/admin/sale-orders/${order.id}`}
              className="flex items-center justify-between gap-3 rounded-md px-1 py-1 text-sm hover:bg-muted"
            >
              <div className="min-w-0">
                <p className="truncate font-medium">{order.code}</p>
                <p className="text-xs text-muted-foreground">
                  {shortDate(order.saleDate)} · {order.customerName}
                </p>
              </div>
              <p className="shrink-0 tabular-nums">{formatAmount(order.totalAmount)}</p>
            </Link>
          ))}
        </div>
      )}
    </WorkbenchBlock>
  );
}

export function RecentPurchaseOrdersCard(): React.ReactElement {
  const query = useQuery({
    queryKey: ['purchase-orders', 1, { pageSize: 5 }],
    queryFn: async (): Promise<PurchaseOrderList> => {
      const { data, response } = await api.GET('/api/v1/purchase-orders', {
        params: { query: { page: 1, pageSize: 5 } },
      });
      if (!response.ok || !data) {
        throw new Error('最近采购单加载失败');
      }
      return data;
    },
  });

  return (
    <WorkbenchBlock
      title="最近采购单"
      description="最近 5 张采购单"
      href="/admin/purchases"
    >
      {query.isPending ? (
        <BlockState text="加载中…" />
      ) : query.isError ? (
        <BlockState text="最近采购单加载失败，请稍后重试" />
      ) : query.data.items.length === 0 ? (
        <BlockState text="暂无采购单" />
      ) : (
        <div className="space-y-2">
          {query.data.items.map((order) => (
            <Link
              key={order.id}
              href={`/admin/purchases/${order.id}`}
              className="flex items-center justify-between gap-3 rounded-md px-1 py-1 text-sm hover:bg-muted"
            >
              <div className="min-w-0">
                <p className="truncate font-medium">{order.code}</p>
                <p className="text-xs text-muted-foreground">
                  {shortDate(order.purchaseDate)} · {order.supplierName}
                </p>
              </div>
              <p className="shrink-0 tabular-nums">{formatAmount(order.totalAmount)}</p>
            </Link>
          ))}
        </div>
      )}
    </WorkbenchBlock>
  );
}

const QUICK_ACTIONS: ReadonlyArray<{ label: string; href: string; scope: Scope }> = [
  { label: '新建销售单', href: '/admin/sale-orders/new', scope: 'order:manage' },
  { label: '新建采购单', href: '/admin/purchases/new', scope: 'purchase:manage' },
  { label: '新建原木领用', href: '/admin/production/issues/new', scope: 'production:manage' },
  { label: '新建方木产出', href: '/admin/production/outputs/new', scope: 'production:manage' },
  { label: '登记资金流水', href: '/admin/finance/cash', scope: 'finance:manage' },
];

export function WorkbenchQuickActions({
  hasScope,
}: {
  hasScope: (scope: Scope) => boolean;
}): React.ReactElement | null {
  const actions = QUICK_ACTIONS.filter((action) => hasScope(action.scope));
  if (actions.length === 0) {
    return null;
  }
  return (
    <section className="rounded-lg border border-border bg-card p-4">
      <h2 className="text-sm font-medium">快捷入口</h2>
      <div className="mt-3 flex flex-wrap gap-2">
        {actions.map((action) => (
          <Link
            key={action.href}
            href={action.href}
            className="rounded-md border border-border px-3 py-2 text-sm hover:bg-muted"
          >
            {action.label}
          </Link>
        ))}
      </div>
    </section>
  );
}
