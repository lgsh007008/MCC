'use client';

import * as React from 'react';
import { Input } from '@/components/ui/input';
import type { BrandingPreviewModel } from '@/lib/branding-form';

// 后台壳 / 移动壳只读示意（design/租户.md §7）：
// 不引入真实壳与会话逻辑，只用同一批令牌类，展示品牌在壳层的落点。

const ADMIN_NAV = [
  { group: '销售', items: ['销售单', '客户档案'], active: '销售单' },
  { group: '生产', items: ['生产批次', '原木领用', '库存'], active: null },
  { group: '财务', items: ['资金流水', '收支汇总'], active: null },
];

function ShellMark({ model }: { model: BrandingPreviewModel }): React.ReactElement {
  if (model.logoUrl) {
    return <img src={model.logoUrl} alt="" className="size-7 rounded object-contain" />;
  }
  return (
    <span className="grid size-7 shrink-0 place-items-center rounded bg-primary/10 text-xs font-semibold text-link">
      {model.displayName.slice(0, 1) || '企'}
    </span>
  );
}

export function AdminPreview({ model }: { model: BrandingPreviewModel }): React.ReactElement {
  return (
    <div data-testid="branding-preview-admin" inert={true}>
      <div className="overflow-hidden rounded-lg border border-border bg-background">
        <div className="flex min-h-[420px]">
          <aside className="w-56 shrink-0 border-r border-border bg-sidebar p-3 text-sidebar-foreground">
            <div className="flex items-center gap-2 px-1 pb-3">
              <ShellMark model={model} />
              <span className="truncate text-sm font-medium">{model.displayName}</span>
            </div>
            {ADMIN_NAV.map((group) => (
              <div key={group.group} className="mt-2">
                <p className="px-1 text-[11px] font-medium text-muted-foreground">{group.group}</p>
                <div className="mt-1 space-y-0.5">
                  {group.items.map((item) => {
                    const selected = group.active === item;
                    const hoverSample = !selected && group.group === '销售' && item === '客户档案';
                    return (
                      <div
                        key={item}
                        className={
                          selected
                            ? 'rounded-md bg-sidebar-accent px-2 py-1.5 text-sm font-semibold text-sidebar-accent-foreground'
                            : hoverSample
                              ? 'rounded-md bg-sidebar-accent/60 px-2 py-1.5 text-sm text-sidebar-foreground'
                              : 'rounded-md px-2 py-1.5 text-sm text-sidebar-foreground/75'
                        }
                      >
                        {item}
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </aside>

          <div className="flex min-w-0 flex-1 flex-col">
            <div className="flex h-12 shrink-0 items-center gap-1 border-b border-border px-3">
              <span className="rounded-md bg-sidebar-accent px-2.5 py-1 text-xs font-medium text-sidebar-accent-foreground">
                销售单
              </span>
              <span className="rounded-md px-2.5 py-1 text-xs text-muted-foreground">客户档案</span>
            </div>

            <div className="min-w-0 flex-1 p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h3 className="text-sm font-semibold">销售单</h3>
                <div className="flex items-center gap-3">
                  <span className="rounded-md bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground">
                    新建销售单
                  </span>
                  <span className="text-xs font-medium text-link">查看全部</span>
                </div>
              </div>

              <div className="mt-4 max-w-sm">
                <Input
                  readOnly
                  tabIndex={-1}
                  placeholder="聚焦态：输入关键字筛选"
                  className="h-9 ring-2 ring-ring"
                />
              </div>

              <div className="mt-4 overflow-hidden rounded-md border border-border">
                <div className="grid grid-cols-4 gap-2 border-b border-border bg-muted/40 px-3 py-2 text-[11px] text-muted-foreground">
                  <span>编号</span>
                  <span>客户</span>
                  <span>金额</span>
                  <span>状态</span>
                </div>
                {['SO-00094', 'SO-00093', 'SO-00092'].map((code) => (
                  <div
                    key={code}
                    className="grid grid-cols-4 gap-2 border-b border-border px-3 py-2 text-xs last:border-b-0"
                  >
                    <span className="font-mono">{code}</span>
                    <span>示例客户</span>
                    <span>¥ 1,200.00</span>
                    <span className="text-muted-foreground">已确认</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function MobilePreview({ model }: { model: BrandingPreviewModel }): React.ReactElement {
  return (
    <div data-testid="branding-preview-mobile" inert={true} className="mx-auto w-[390px] max-w-full">
      <div className="overflow-hidden rounded-[28px] border border-border bg-background">
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <div className="flex items-center gap-2">
            <ShellMark model={model} />
            <span className="text-sm font-medium">{model.displayName}</span>
          </div>
          <span className="size-7 rounded-full bg-muted" aria-hidden />
        </div>

        <div className="space-y-3 bg-muted/30 p-4">
          <div className="rounded-lg border border-border bg-background p-3">
            <p className="text-xs text-muted-foreground">今日待办</p>
            <p className="mt-1 text-base font-semibold">3 张销售单待确认</p>
            <span className="mt-3 inline-flex rounded-md bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground">
              去处理
            </span>
            <span className="ml-3 text-xs font-medium text-link">查看全部</span>
          </div>

          <div className="rounded-lg border border-border bg-background p-3">
            <div className="flex items-center justify-between">
              <p className="text-sm font-medium">原木领用</p>
              <span className="rounded-full bg-sidebar-accent px-2 py-0.5 text-[11px] font-medium text-sidebar-accent-foreground">
                进行中
              </span>
            </div>
            <p className="mt-1 text-xs text-muted-foreground">批次 PB-00021 · 已领用 12 根</p>
          </div>
        </div>

        <div className="border-t border-border bg-background p-3">
          <span className="flex h-11 items-center justify-center rounded-md bg-primary text-sm font-medium text-primary-foreground">
            新建领用
          </span>
        </div>
      </div>
    </div>
  );
}
