import type { Metadata, Viewport } from 'next';
import { cookies } from 'next/headers';
import { normalizeTenantThemeKey } from '@mcc/shared';
import { MobileShell } from '@/components/mobile/mobile-shell';
import { TenantThemeScope } from '@/components/theme/tenant-theme';
import { TenantThemeScript } from '@/components/theme/tenant-theme-script';
import {
  resolveTenantBrandingByHost,
  tenantBrandingMetadata,
} from '@/lib/tenant-branding-server';

// 移动 Web 路由组（design/平台布局.md §1.8；ADR-011）：
// 现场操作页（手机浏览器直接访问），独立壳、适老化基线；与 PC 后台共用 API 与令牌。
// 浏览器标题与 favicon 跟随租户品牌（R-租户-006），未配置时保留平台默认。
export async function generateMetadata(): Promise<Metadata> {
  return tenantBrandingMetadata(await resolveTenantBrandingByHost(), '合拍 · 手机开单');
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  // 不限制缩放：适老化场景允许用户双指放大（ADR-011）
};

export default async function MobileLayout({
  children,
}: {
  children: React.ReactNode;
}): Promise<React.ReactElement> {
  // 主题色（R-租户-006）：与后台同口径，读登录 / 刷新写入的 mcc_theme。
  const cookieStore = await cookies();
  const themePalette = normalizeTenantThemeKey(cookieStore.get('mcc_theme')?.value);
  return (
    <>
      <TenantThemeScript palette={themePalette} />
      <TenantThemeScope palette={themePalette} />
      <MobileShell>{children}</MobileShell>
    </>
  );
}
