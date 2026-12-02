-- 租户首页模式（R-平台布局-005 / R-租户-005）：
-- 首页标签不再固定 /admin，而是按租户配置指向通用首页或指定模块；
-- 登录落地与首页内容合并为同一配置，原 default_module_key 退场。

CREATE TYPE "tenant_home_mode" AS ENUM ('GENERIC', 'MODULE');

ALTER TABLE "tenants"
  ADD COLUMN "home_mode" "tenant_home_mode" NOT NULL DEFAULT 'GENERIC',
  ADD COLUMN "home_module_key" TEXT;

-- 旧默认落地模块且扩展仍启用的，迁移为模块首页，保留现有登录落点；
-- 扩展已停用的旧配置不迁移，避免指向不可用模块。
UPDATE "tenants" AS t
SET "home_mode" = 'MODULE',
    "home_module_key" = t."default_module_key"
WHERE t."default_module_key" IN (
    'order',
    'customer',
    'purchase',
    'supplier',
    'production',
    'finance',
    'packaging',
    'sawmill_workbench'
  )
  AND EXISTS (
    SELECT 1
    FROM "tenant_feature_definitions" AS e
    WHERE e."tenant_id" = t."id"
      AND e."module_key" = t."default_module_key"
      AND e."status" = 'ACTIVE'
  );

-- 样板租户固定进入经营工作台；即使旧默认落地是其他模块也以首页模式为准。
UPDATE "tenants" AS t
SET "home_mode" = 'MODULE',
    "home_module_key" = 'sawmill_workbench'
WHERE t."code" = 'TN-00001'
  AND EXISTS (
    SELECT 1
    FROM "tenant_feature_definitions" AS e
    WHERE e."tenant_id" = t."id"
      AND e."module_key" = 'sawmill_workbench'
      AND e."status" = 'ACTIVE'
  );

ALTER TABLE "tenants"
  ADD CONSTRAINT "tenants_home_mode_check"
  CHECK (
    ("home_mode" = 'GENERIC' AND "home_module_key" IS NULL)
    OR ("home_mode" = 'MODULE' AND "home_module_key" IS NOT NULL)
  );

ALTER TABLE "tenants" DROP COLUMN "default_module_key";
