import { cache } from 'react';
import { headers } from 'next/headers';
import type { Metadata } from 'next';

// 服务端按 Host 读取租户公开品牌（design/租户.md §6.7）：
// 登录 / 加入 / 后台 / 移动布局共用同一实现，用于首屏标题、favicon 与主题。
// 公开品牌接口已有 60 秒缓存；cache() 只在单次请求内去重，避免 metadata 与布局重复请求。
export type ServerTenantBranding = {
  displayName?: string;
  browserTitle?: string;
  logoUrl?: string | null;
  themePalette?: string | null;
  loginSubtitle?: string;
  rightPanelMode?: string | null;
  rightPanelImageUrl?: string | null;
  featureBullets?: string[];
  footerText?: string;
  supportPhone?: string;
  supportEmail?: string;
};

export const resolveTenantBrandingByHost = cache(async (): Promise<ServerTenantBranding | null> => {
  const headerStore = await headers();
  const host = headerStore.get('x-forwarded-host') ?? headerStore.get('host') ?? '';
  const proto = headerStore.get('x-forwarded-proto') ?? 'https';
  const base = process.env.API_INTERNAL_URL ?? 'http://localhost:3001';
  try {
    const response = await fetch(`${base}/api/v1/public/tenant-branding`, {
      headers: { 'x-forwarded-host': host, 'x-forwarded-proto': proto },
      cache: 'no-store',
    });
    if (!response.ok) {
      return null;
    }
    return (await response.json()) as ServerTenantBranding;
  } catch {
    return null;
  }
});

// 首屏 metadata：租户显示名 / 浏览器标题 + logo；未配置品牌时保留平台默认（返回 fallback）。
export function tenantBrandingMetadata(
  branding: ServerTenantBranding | null,
  fallbackTitle?: string,
): Metadata {
  if (!branding) {
    return fallbackTitle ? { title: fallbackTitle } : {};
  }
  const title = branding.browserTitle?.trim() || branding.displayName?.trim();
  return {
    ...(title ? { title } : {}),
    ...(branding.logoUrl ? { icons: branding.logoUrl } : {}),
  };
}
