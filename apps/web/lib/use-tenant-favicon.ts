'use client';

import { useEffect } from 'react';

const TENANT_FAVICON_ID = 'tenant-favicon';

/**
 * 租户品牌 favicon（R-租户-006 / design/租户.md §6.7）：
 * 仅在租户配置了 logo 时，把浏览器标签图标指向租户 logo；
 * 未配置或离开租户页面时移除，平台 app/icon.svg 继续作为默认图标。
 */
export function useTenantFavicon(logoUrl?: string | null): void {
  useEffect(() => {
    if (!logoUrl) {
      return;
    }
    const link = document.createElement('link');
    link.id = TENANT_FAVICON_ID;
    link.rel = 'icon';
    link.href = logoUrl;
    link.type = /\.svg(\?|$)/i.test(logoUrl) ? 'image/svg+xml' : 'image/png';
    document.head.appendChild(link);

    return () => {
      link.remove();
    };
  }, [logoUrl]);
}
