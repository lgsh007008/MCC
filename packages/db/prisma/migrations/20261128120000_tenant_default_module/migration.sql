-- R-租户-005：登录默认落地模块（平台运营统一配置）。
-- 1) 租户表增加 default_module_key；空 = 登录后进首页。
-- 2) 存量回填：已启用包装设计扩展的租户保持现有落地（包装设计），避免改变现网体验。

ALTER TABLE "tenants" ADD COLUMN "default_module_key" TEXT;

UPDATE "tenants" t
SET "default_module_key" = 'packaging'
WHERE EXISTS (
  SELECT 1
  FROM "tenant_feature_definitions" d
  WHERE d."tenant_id" = t."id"
    AND d."module_key" = 'packaging'
    AND d."status" = 'ACTIVE'
);
