import { cookies } from 'next/headers';
import type { Metadata } from 'next';
import { normalizeTenantThemeKey } from '@mcc/shared';
import { AdminShell } from '@/components/admin/admin-shell';
import { TenantThemeScope } from '@/components/theme/tenant-theme';
import { TenantThemeScript } from '@/components/theme/tenant-theme-script';
import {
  resolveTenantBrandingByHost,
  tenantBrandingMetadata,
} from '@/lib/tenant-branding-server';

// 后台浏览器标题与 favicon（R-租户-006）：租户子域首屏即按品牌输出；
// 主站 / 未配置品牌时保留平台默认。客户端壳加载品牌后会再次校准标题与图标。
export async function generateMetadata(): Promise<Metadata> {
  return tenantBrandingMetadata(await resolveTenantBrandingByHost());
}

// 后台路由组（鉴权后进入）。前端路由分组不构成安全边界，权限由服务端统一拦截；
// 布局壳与登录态守卫见 design/平台布局.md（三区壳由共享 layout 承载，页面只实现主内容区）。
// 侧栏折叠状态由组件库写入 sidebar_state cookie，这里读取并作为初始状态（刷新保持）。
// 主题色（R-租户-006）：登录 / 刷新写入 mcc_theme，本布局首屏注入，刷新不闪。
export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}): Promise<React.ReactElement> {
  const cookieStore = await cookies();
  const sidebarOpen = cookieStore.get('sidebar_state')?.value !== 'false';
  const themePalette = normalizeTenantThemeKey(cookieStore.get('mcc_theme')?.value);
  return (
    <>
      <TenantThemeScript palette={themePalette} />
      <TenantThemeScope palette={themePalette} />
      <AdminShell defaultSidebarOpen={sidebarOpen}>{children}</AdminShell>
    </>
  );
}
