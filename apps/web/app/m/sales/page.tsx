'use client';

import { ReceiptTextIcon, UsersIcon } from 'lucide-react';
import { MobileEntryCard } from '@/components/mobile/entry-card';
import { MobileHeader } from '@/components/mobile/mobile-shell';
import {
  currentExtensions,
  currentMenuSettings,
  currentPermissions,
  useAuthSessionVersion,
} from '@/lib/auth/session';
import { mobileEntryVisibility } from '@/lib/nav';

// 销售二级入口（product/平台布局.md 移动页 · 入口）：与采购、资金二级入口同形，整卡可点；
// 卡片按「扩展 ∩ scope」裁剪（order / customer 各自独立）。
export default function MobileSalesHomePage(): React.ReactElement {
  useAuthSessionVersion();
  const permissions = currentPermissions();
  const extensions = currentExtensions();
  const entries = mobileEntryVisibility(permissions, extensions, currentMenuSettings());
  const loaded = permissions !== null && extensions !== null;

  return (
    <div>
      <MobileHeader title="销售" backHref="/m" />
      <div className="space-y-4 p-4">
        {entries.salesOrder ? (
          <MobileEntryCard
            href="/m/sale-orders"
            icon={ReceiptTextIcon}
            title="销售单"
            description="开单 / 查单"
          />
        ) : null}
        {entries.salesCustomer ? (
          <MobileEntryCard
            href="/m/customers"
            icon={UsersIcon}
            title="客户档案"
            description="查客户 / 维护资料"
          />
        ) : null}
        {loaded && !entries.sales ? (
          <p className="rounded-xl border border-border bg-card p-5 text-mobile-body text-muted-foreground">
            暂未开通业务模块
          </p>
        ) : null}
      </div>
    </div>
  );
}
