'use client';

import { useEffect } from 'react';

const TENANT_FAVICON_ID = 'tenant-favicon';

/**
 * 租户品牌 favicon（R-租户-006 / design/租户.md §6.7）：
 * 租户配置 logo 时，先移除平台默认的 `<link rel="icon">`，再挂租户 logo；
 * 未配置 logo 或离开租户页面时恢复平台图标，避免浏览器继续使用平台 favicon。
 */
export function useTenantFavicon(logoUrl?: string | null): void {
  useEffect(() => {
    if (!logoUrl) {
      return;
    }
    const existing = Array.from(
      document.head.querySelectorAll<HTMLLinkElement>('link[rel~="icon"]'),
    ).filter((link) => link.id !== TENANT_FAVICON_ID);
    const snapshots = existing.map((link) => ({
      link,
      parent: link.parentNode,
      next: link.nextSibling,
    }));
    for (const link of existing) {
      link.remove();
    }

    const link = document.createElement('link');
    link.id = TENANT_FAVICON_ID;
    link.rel = 'icon';
    link.href = logoUrl;
    link.type = /\.svg(\?|$)/i.test(logoUrl) ? 'image/svg+xml' : 'image/png';
    document.head.appendChild(link);

    return () => {
      link.remove();
      for (const snapshot of snapshots) {
        snapshot.parent?.insertBefore(snapshot.link, snapshot.next);
      }
    };
  }, [logoUrl]);
}
