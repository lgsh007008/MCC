import type { ReactNode } from 'react';
import { headers } from 'next/headers';
import { extractTenantSubdomain, normalizeTenantThemeKey } from '@mcc/shared';
import { TenantThemeScope } from '@/components/theme/tenant-theme';
import { TenantThemeScript } from '@/components/theme/tenant-theme-script';

// 登录页主题首屏注入（R-租户-006）：仅租户子域生效，主站登录保持平台品牌。
// 服务端按 Host 取公开品牌（server 侧已有 60 秒缓存），避免客户端加载完才换色。
async function resolveSubdomainTheme(host: string, proto: string): Promise<string> {
  const base = process.env.API_INTERNAL_URL ?? 'http://localhost:3001';
  try {
    const response = await fetch(`${base}/api/v1/public/tenant-branding`, {
      headers: { 'x-forwarded-host': host, 'x-forwarded-proto': proto },
      cache: 'no-store',
    });
    if (!response.ok) {
      return 'forest';
    }
    const data = (await response.json()) as { themePalette?: string };
    return normalizeTenantThemeKey(data.themePalette);
  } catch {
    return 'forest';
  }
}

export default async function LoginLayout({
  children,
}: {
  children: ReactNode;
}): Promise<React.ReactElement> {
  const headerStore = await headers();
  const host = headerStore.get('x-forwarded-host') ?? headerStore.get('host') ?? '';
  const proto = headerStore.get('x-forwarded-proto') ?? 'https';
  const subdomain = extractTenantSubdomain(host, process.env.TENANT_BASE_DOMAIN);
  if (!subdomain) {
    return <>{children}</>;
  }
  const themePalette = normalizeTenantThemeKey(await resolveSubdomainTheme(host, proto));
  return (
    <>
      <TenantThemeScript palette={themePalette} />
      <TenantThemeScope palette={themePalette} />
      {children}
    </>
  );
}
