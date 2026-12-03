-- 首页标签名（R-租户-005 / R-平台布局-005）：
-- 顶部首页标签支持租户级自定义名称；空串表示自动（模块显示名 / 「首页」）。
-- 只加列、不回填，不改现有业务表与扩展启用记录。

ALTER TABLE "tenants"
  ADD COLUMN "home_tab_title" TEXT NOT NULL DEFAULT '';
