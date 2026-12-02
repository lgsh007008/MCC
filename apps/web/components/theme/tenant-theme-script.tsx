import type { TenantThemeKey } from '@mcc/shared';

// 租户主题首屏注入（R-租户-006）：服务端渲染把色板写到 <html>，
// 浏览器解析 HTML 时即生效，避免先闪默认色。
// 值来自枚举，仍用 JSON.stringify 防止拼接注入。
const ATTRIBUTE = 'data-tenant-theme';

export function TenantThemeScript({
  palette,
}: {
  palette: TenantThemeKey;
}): React.ReactElement {
  return (
    <script
      dangerouslySetInnerHTML={{
        __html: `document.documentElement.setAttribute(${JSON.stringify(ATTRIBUTE)}, ${JSON.stringify(palette)});`,
      }}
    />
  );
}
