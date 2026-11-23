'use client';

import { createContext, useContext } from 'react';
import { hasPermission, type Scope } from '@mcc/shared';

// 权限上下文（design/账号与权限.md §7）：壳在登录态恢复后写入有效权限，
// 页面用它做菜单与入口裁剪；安全边界仍在服务端守卫。

const PermissionsContext = createContext<readonly Scope[] | null>(null);

export function PermissionsProvider({
  permissions,
  children,
}: {
  permissions: readonly Scope[] | null;
  children: React.ReactNode;
}): React.ReactElement {
  return (
    <PermissionsContext.Provider value={permissions}>{children}</PermissionsContext.Provider>
  );
}

export function usePermissions(): readonly Scope[] | null {
  return useContext(PermissionsContext);
}

export function useCan(scope: Scope): boolean {
  return hasPermission(useContext(PermissionsContext), scope);
}
