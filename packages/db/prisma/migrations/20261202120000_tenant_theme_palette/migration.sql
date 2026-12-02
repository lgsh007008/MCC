-- 租户主题色板（R-租户-006）：只加列，不回填、不改存量数据。
ALTER TABLE "tenant_branding"
ADD COLUMN "theme_palette" VARCHAR(32) NOT NULL DEFAULT 'forest';
