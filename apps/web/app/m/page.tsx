'use client';

import { useState } from 'react';
import { FactoryIcon, LogOutIcon, ShoppingCartIcon, TruckIcon, WalletIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { MobileEntryCard } from '@/components/mobile/entry-card';
import { MobileHeader } from '@/components/mobile/mobile-shell';
import { api } from '@/lib/api';
import {
  authSession,
  currentExtensions,
  currentMenuSettings,
  currentPermissions,
  useAuthSessionVersion,
} from '@/lib/auth/session';
import { mobileEntryVisibility } from '@/lib/nav';

// 移动入口页（product/平台布局.md「移动页」）：入口 = 租户扩展启用 ∩ 角色 scope；
// 退出登录在标题行右侧动作槽（不弹确认）。

export default function MobileHomePage(): React.ReactElement {
  // 会话恢复后（权限与扩展随登录 / 刷新下发）重渲染，读取最新入口可见性
  useAuthSessionVersion();
  const permissions = currentPermissions();
  const extensions = currentExtensions();
  const entries = mobileEntryVisibility(permissions, extensions, currentMenuSettings());
  const loaded = permissions !== null && extensions !== null;
  const hasEntry = entries.sales || entries.purchase || entries.production || entries.finance;
  const [loggingOut, setLoggingOut] = useState(false);

  async function handleLogout(): Promise<void> {
    setLoggingOut(true);
    try {
      await api.POST('/api/v1/auth/logout', {});
    } catch {
      // 接口失败也清本地会话并回登录页，避免卡在移动端无法退出
    }
    authSession.clear();
    window.location.assign('/login');
  }

  return (
    <div>
      <MobileHeader
        title="手机开单"
        action={
          <Button
            type="button"
            variant="ghost"
            className="h-11 gap-1 px-2 text-mobile-label text-muted-foreground"
            aria-label="退出登录"
            title="退出登录"
            disabled={loggingOut}
            onClick={() => void handleLogout()}
          >
            <LogOutIcon className="size-4" />
            退出
          </Button>
        }
      />
      <div className="space-y-4 p-4">
        {entries.sales ? (
          <MobileEntryCard
            href="/m/sales"
            icon={ShoppingCartIcon}
            title="销售"
            description="销售单 / 客户档案"
          />
        ) : null}
        {entries.purchase ? (
          <MobileEntryCard
            href="/m/purchase"
            icon={TruckIcon}
            title="采购"
            description="采购单 / 供应商"
          />
        ) : null}
        {entries.production ? (
          <MobileEntryCard
            href="/m/production"
            icon={FactoryIcon}
            title="生产"
            description="原木领用 / 方木产出 / 库存 / 盘点"
          />
        ) : null}
        {entries.finance ? (
          <MobileEntryCard
            href="/m/finance"
            icon={WalletIcon}
            title="资金"
            description="查流水 / 收支汇总"
          />
        ) : null}
        {loaded && !hasEntry ? (
          <p className="rounded-xl border border-border bg-card p-5 text-mobile-body text-muted-foreground">
            暂未开通业务模块
          </p>
        ) : null}
      </div>
    </div>
  );
}
