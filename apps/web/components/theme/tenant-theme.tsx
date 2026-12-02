'use client';

import * as React from 'react';
import type { TenantThemeKey } from '@mcc/shared';

// 租户主题作用域（R-租户-006）：
// 首屏由 tenant-theme-script 服务端注入；本组件在 SPA 切换时设置，并在卸载时清理，
// 避免主题串到非租户页面。属性挂 <html>：弹窗 / 下拉 portal 到 body，必须从根节点继承变量。

const ATTRIBUTE = 'data-tenant-theme';

export function TenantThemeScope({ palette }: { palette: TenantThemeKey }): null {
  React.useLayoutEffect(() => {
    const root = document.documentElement;
    root.setAttribute(ATTRIBUTE, palette);
    return () => {
      root.removeAttribute(ATTRIBUTE);
    };
  }, [palette]);
  return null;
}
