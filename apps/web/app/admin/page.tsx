'use client';

import Link from 'next/link';
import { hasPermission } from '@mcc/shared';
import {
  currentExtensions,
  currentFeatures,
  currentPermissions,
  currentUsername,
  useAuthSessionVersion,
} from '@/lib/auth/session';
import { platformNavItems, visibleNavGroups } from '@/lib/nav';

// 首页（product/平台布局.md R-平台布局-004）：
// 容器归内核、始终可用；内容按当前租户启用扩展与账号权限实时推导，不发请求。
// 登录落地由登录页按租户默认模块决定，本页不再跳转，点「首页」标签即可停留。
export default function AdminHomePage() {
  // 会话只存内存、整页加载后由壳层静默刷新恢复；订阅版本号，恢复后重新渲染。
  const sessionVersion = useAuthSessionVersion();
  void sessionVersion;

  const extensions = currentExtensions();
  const permissions = currentPermissions();
  const features = currentFeatures();
  const username = currentUsername();
  const loading = extensions === null;
  const groups = loading ? [] : visibleNavGroups(permissions, features, extensions);
  const platformItems = platformNavItems.filter(
    (item) =>
      (!item.scope || hasPermission(permissions, item.scope)) &&
      (!item.feature || features === null || features.includes(item.feature)),
  );

  return (
    <div className="flex flex-1 flex-col gap-6 p-7">
      <header>
        <h1 className="text-lg font-semibold">首页</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {username ? `${username}，欢迎回来` : '欢迎回来'}
        </p>
      </header>

      {loading ? (
        <p className="text-sm text-muted-foreground">正在加载…</p>
      ) : (
        <>
          {groups.length === 0 ? (
            <section className="rounded-lg border border-border bg-card p-6 text-center">
              <p className="text-base font-medium">尚未开通业务模块</p>
              <p className="mt-1 text-sm text-muted-foreground">
                请联系平台运营为您的企业开通所需模块；开通后重新登录即可使用。
              </p>
            </section>
          ) : (
            groups.map((group) => (
              <section
                key={group.label}
                className="rounded-lg border border-border bg-card p-4"
              >
                <h2 className="text-sm font-medium">{group.label}</h2>
                <div className="mt-3 flex flex-wrap gap-2">
                  {group.items.map((item) =>
                    item.href ? (
                      <Link
                        key={item.href}
                        href={item.href}
                        className="inline-flex items-center gap-2 rounded-md border border-border px-3 py-2 text-sm hover:bg-muted"
                      >
                        <item.icon className="size-4 text-muted-foreground" />
                        {item.title}
                      </Link>
                    ) : null,
                  )}
                </div>
              </section>
            ))
          )}

          {platformItems.length > 0 ? (
            <section className="rounded-lg border border-border bg-card p-4">
              <h2 className="text-sm font-medium">平台管理</h2>
              <div className="mt-3 flex flex-wrap gap-2">
                {platformItems.map((item) => (
                  <Link
                    key={item.title}
                    href={item.href ?? '/admin'}
                    className="inline-flex items-center gap-2 rounded-md border border-border px-3 py-2 text-sm hover:bg-muted"
                  >
                    <item.icon className="size-4 text-muted-foreground" />
                    {item.title}
                  </Link>
                ))}
              </div>
            </section>
          ) : null}
        </>
      )}
    </div>
  );
}
