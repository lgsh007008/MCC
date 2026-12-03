import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { normalizeTenantThemeKey } from '@mcc/shared';
import { TenantThemeScope } from '@/components/theme/tenant-theme';
import { TenantThemeScript } from '@/components/theme/tenant-theme-script';
import {
  resolveTenantBrandingByHost,
  tenantBrandingMetadata,
} from '@/lib/tenant-branding-server';

// 登录页主题与 metadata 首屏注入（R-租户-006）：仅租户子域生效，主站登录保持平台品牌。
// 服务端按 Host 取公开品牌（server 侧已有 60 秒缓存），避免客户端加载完才换色 / 换标题。
export async function generateMetadata(): Promise<Metadata> {
  return tenantBrandingMetadata(await resolveTenantBrandingByHost());
}

export default async function LoginLayout({
  children,
}: {
  children: ReactNode;
}): Promise<React.ReactElement> {
  const branding = await resolveTenantBrandingByHost();
  if (!branding) {
    return <>{children}</>;
  }
  const themePalette = normalizeTenantThemeKey(branding.themePalette);
  return (
    <>
      <TenantThemeScript palette={themePalette} />
      <TenantThemeScope palette={themePalette} />
      {children}
    </>
  );
}
