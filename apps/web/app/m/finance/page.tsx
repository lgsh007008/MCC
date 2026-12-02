'use client';

import { ArrowLeftRightIcon, BarChart3Icon } from 'lucide-react';
import { MobileEntryCard } from '@/components/mobile/entry-card';
import { MobileHeader } from '@/components/mobile/mobile-shell';
import {
  currentExtensions,
  currentMenuSettings,
  currentPermissions,
  useAuthSessionVersion,
} from '@/lib/auth/session';
import { mobileEntryVisibility } from '@/lib/nav';

// 资金二级入口（product/finance.md 移动页）：与 /m 同形的卡片入口，
// 两项平级、不分主次；入口按「finance 扩展 ∩ finance:view」裁剪。
export default function MobileFinanceHomePage(): React.ReactElement {
  useAuthSessionVersion();
  const permissions = currentPermissions();
  const extensions = currentExtensions();
  const entries = mobileEntryVisibility(permissions, extensions, currentMenuSettings());
  const loaded = permissions !== null && extensions !== null;

  return (
    <div>
      <MobileHeader title="资金" backHref="/m" />
      <div className="space-y-4 p-4">
        {entries.finance ? (
          <>
            <MobileEntryCard
              href="/m/finance/cash"
              icon={ArrowLeftRightIcon}
              title="资金流水"
              description="按笔查看收付款"
            />
            <MobileEntryCard
              href="/m/finance/summary"
              icon={BarChart3Icon}
              title="收支汇总"
              description="按区间看收支与结余"
            />
          </>
        ) : null}
        {loaded && !entries.finance ? (
          <p className="rounded-xl border border-border bg-card p-5 text-mobile-body text-muted-foreground">
            暂未开通业务模块
          </p>
        ) : null}
      </div>
    </div>
  );
}
