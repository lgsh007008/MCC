'use client';

import { ClipboardListIcon, Building2Icon } from 'lucide-react';
import { MobileEntryCard } from '@/components/mobile/entry-card';
import { MobileHeader } from '@/components/mobile/mobile-shell';
import {
  currentExtensions,
  currentMenuSettings,
  currentPermissions,
  useAuthSessionVersion,
} from '@/lib/auth/session';
import { mobileEntryVisibility } from '@/lib/nav';

// 采购二级入口（product/平台布局.md 移动页 · 入口）：与资金二级入口同形，整卡可点；
// 卡片按「扩展 ∩ scope」裁剪（purchase / supplier 各自独立）。
export default function MobilePurchaseHomePage(): React.ReactElement {
  useAuthSessionVersion();
  const permissions = currentPermissions();
  const extensions = currentExtensions();
  const entries = mobileEntryVisibility(permissions, extensions, currentMenuSettings());
  const loaded = permissions !== null && extensions !== null;

  return (
    <div>
      <MobileHeader title="采购" backHref="/m" />
      <div className="space-y-4 p-4">
        {entries.purchaseOrders ? (
          <MobileEntryCard
            href="/m/purchase/orders"
            icon={ClipboardListIcon}
            title="采购单"
            description="录入 / 查看原木采购"
          />
        ) : null}
        {entries.purchaseSuppliers ? (
          <MobileEntryCard
            href="/m/purchase/suppliers"
            icon={Building2Icon}
            title="供应商"
            description="查供应商 / 维护资料"
          />
        ) : null}
        {loaded && !entries.purchase ? (
          <p className="rounded-xl border border-border bg-card p-5 text-mobile-body text-muted-foreground">
            暂未开通业务模块
          </p>
        ) : null}
      </div>
    </div>
  );
}
