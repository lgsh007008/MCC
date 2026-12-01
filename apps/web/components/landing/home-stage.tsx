'use client';

import * as React from 'react';
import { cn } from '@/lib/utils';

// 平台首页首屏舞台（product/落地页.md R-落地页-005 / design/落地页.md §2）：
// 通用业务界面的三态展示，纯 DOM 与令牌，不加载 three.js、不出现包装行业素材。
type ViewKey = 'order' | 'production' | 'finance';
type RowStatus = '待处理' | '进行中' | '已完成';

type MockView = {
  title: string;
  kpis: { label: string; value: string }[];
  columns: [string, string, string, string];
  rows: { id: string; target: string; amount: string; status: RowStatus }[];
};

const VIEWS: Record<ViewKey, MockView> = {
  order: {
    title: '销售订单',
    kpis: [
      { label: '本月订单', value: '128 单' },
      { label: '待发货', value: '12 单' },
      { label: '本月数量', value: '386' },
    ],
    columns: ['单号', '客户', '数量', '状态'],
    rows: [
      { id: 'SO-00128', target: '华东木业', amount: '42.5', status: '待处理' },
      { id: 'SO-00127', target: '恒信包装', amount: '28.0', status: '进行中' },
      { id: 'SO-00126', target: '金桥物流', amount: '63.2', status: '已完成' },
    ],
  },
  production: {
    title: '生产批次',
    kpis: [
      { label: '在产批次', value: '6 批' },
      { label: '今日报工', value: '24 条' },
      { label: '按期率', value: '96%' },
    ],
    columns: ['批次', '工单', '进度', '状态'],
    rows: [
      { id: 'BT-00042', target: 'WO-00128', amount: '68%', status: '进行中' },
      { id: 'BT-00041', target: 'WO-00127', amount: '92%', status: '进行中' },
      { id: 'BT-00040', target: 'WO-00126', amount: '100%', status: '已完成' },
    ],
  },
  finance: {
    title: '资金与往来',
    kpis: [
      { label: '本月收入', value: '86.4 万' },
      { label: '应收', value: '12.6 万' },
      { label: '应付', value: '8.2 万' },
    ],
    columns: ['单号', '对象', '金额', '状态'],
    rows: [
      { id: 'CF-00231', target: '客户回款', amount: '36.0 万', status: '已完成' },
      { id: 'CF-00230', target: '供应商付款', amount: '12.4 万', status: '已完成' },
      { id: 'CF-00229', target: '客户回款', amount: '28.6 万', status: '进行中' },
    ],
  },
};

const TABS: { key: ViewKey; label: string }[] = [
  { key: 'order', label: '订单' },
  { key: 'production', label: '生产' },
  { key: 'finance', label: '财务' },
];

function statusClass(status: RowStatus): string {
  return status === '已完成'
    ? 'bg-muted text-muted-foreground'
    : status === '进行中'
      ? 'bg-primary/10 text-primary'
      : 'bg-landing-canvas text-muted-foreground';
}

export function HomeStage(): React.ReactElement {
  const [active, setActive] = React.useState<ViewKey>('order');
  const view = VIEWS[active];

  return (
    <div data-testid="home-stage">
      <div className="overflow-hidden rounded-landing-card border border-landing-line bg-landing-card shadow-landing-stage">
        <div className="flex items-center gap-2 border-b border-landing-line px-4 py-3">
          <span aria-hidden="true" className="size-2 rounded-full bg-landing-line" />
          <span aria-hidden="true" className="size-2 rounded-full bg-landing-line" />
          <span aria-hidden="true" className="size-2 rounded-full bg-landing-line" />
          <p className="ml-2 text-landing-meta text-muted-foreground">{view.title}</p>
        </div>

        <div className="bg-landing-canvas p-4 md:p-5">
          <div
            key={active}
            id={`home-stage-panel-${active}`}
            role="tabpanel"
            aria-labelledby={`home-stage-tab-${active}`}
            className="landing-swap rounded-lg border border-landing-line bg-background p-4"
          >
            <dl className="grid grid-cols-3 gap-3">
              {view.kpis.map((kpi) => (
                <div key={kpi.label}>
                  <dt className="text-landing-meta text-muted-foreground">{kpi.label}</dt>
                  <dd className="mt-1 text-base font-semibold tabular-nums text-foreground">
                    {kpi.value}
                  </dd>
                </div>
              ))}
            </dl>

            <div className="mt-4 border-t border-landing-line">
              <div className="grid grid-cols-[1.2fr_1fr_0.7fr_0.7fr] gap-2 border-b border-landing-line py-2 text-landing-meta text-muted-foreground">
                {view.columns.map((column) => (
                  <span key={column}>{column}</span>
                ))}
              </div>
              {view.rows.map((row) => (
                <div
                  key={row.id}
                  className="grid grid-cols-[1.2fr_1fr_0.7fr_0.7fr] items-center gap-2 border-b border-landing-line py-2.5 text-xs last:border-b-0"
                >
                  <span className="tabular-nums text-muted-foreground">{row.id}</span>
                  <span className="truncate text-foreground">{row.target}</span>
                  <span className="tabular-nums text-foreground">{row.amount}</span>
                  <span
                    className={cn(
                      'inline-flex w-fit items-center rounded-full px-2 py-0.5 text-landing-meta',
                      statusClass(row.status),
                    )}
                  >
                    {row.status}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      <div role="tablist" aria-label="业务界面预览" className="mt-3 flex items-center gap-1">
        {TABS.map((tab) => (
          <button
            key={tab.key}
            id={`home-stage-tab-${tab.key}`}
            role="tab"
            type="button"
            aria-selected={active === tab.key}
            aria-controls={`home-stage-panel-${tab.key}`}
            onClick={() => setActive(tab.key)}
            className={cn(
              'rounded-md px-3 py-1.5 text-landing-nav transition-colors',
              active === tab.key
                ? 'bg-background text-foreground shadow-landing-nav'
                : 'text-muted-foreground hover:text-foreground',
            )}
          >
            {tab.label}
          </button>
        ))}
      </div>
    </div>
  );
}
