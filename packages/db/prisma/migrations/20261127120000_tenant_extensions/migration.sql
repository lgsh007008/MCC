-- 租户扩展（design/租户.md §6.5）：TN-00001 订单试点
-- 只新增全局表与试点定义；不改业务表、不改平台功能/套餐/角色权限。

DO $$ BEGIN
  CREATE TYPE "tenant_extension_status" AS ENUM ('ACTIVE', 'DISABLED', 'ARCHIVED');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

CREATE TABLE IF NOT EXISTS "tenant_feature_definitions" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL,
  "tenant_id" TEXT NOT NULL,
  "extension_code" TEXT NOT NULL,
  "module_key" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "status" "tenant_extension_status" NOT NULL DEFAULT 'ACTIVE',
  "default_group" TEXT NOT NULL DEFAULT '',
  "default_sort" INTEGER NOT NULL DEFAULT 0,
  "note" TEXT NOT NULL DEFAULT '',
  CONSTRAINT "tenant_feature_definitions_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "tenant_feature_definitions_tenant_id_extension_code_key"
  ON "tenant_feature_definitions" ("tenant_id", "extension_code");
CREATE INDEX IF NOT EXISTS "tenant_feature_definitions_tenant_id_status_idx"
  ON "tenant_feature_definitions" ("tenant_id", "status");
CREATE INDEX IF NOT EXISTS "tenant_feature_definitions_tenant_id_module_key_idx"
  ON "tenant_feature_definitions" ("tenant_id", "module_key");

ALTER TABLE "tenant_feature_definitions"
  DROP CONSTRAINT IF EXISTS "tenant_feature_definitions_tenant_id_fkey";
ALTER TABLE "tenant_feature_definitions"
  ADD CONSTRAINT "tenant_feature_definitions_tenant_id_fkey"
  FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE IF NOT EXISTS "tenant_nav_settings" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL,
  "tenant_id" TEXT NOT NULL,
  "item_key" TEXT NOT NULL,
  "group_key" TEXT NOT NULL,
  "sort" INTEGER NOT NULL DEFAULT 0,
  "visible" BOOLEAN NOT NULL DEFAULT true,
  CONSTRAINT "tenant_nav_settings_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "tenant_nav_settings_tenant_id_item_key_key"
  ON "tenant_nav_settings" ("tenant_id", "item_key");
CREATE INDEX IF NOT EXISTS "tenant_nav_settings_tenant_id_idx"
  ON "tenant_nav_settings" ("tenant_id");

ALTER TABLE "tenant_nav_settings"
  DROP CONSTRAINT IF EXISTS "tenant_nav_settings_tenant_id_fkey";
ALTER TABLE "tenant_nav_settings"
  ADD CONSTRAINT "tenant_nav_settings_tenant_id_fkey"
  FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- TN-00001 订单试点：module_key = order，extension_code = tn00001_order
INSERT INTO "tenant_feature_definitions"
  ("tenant_id", "extension_code", "module_key", "name", "status", "default_group", "default_sort", "note", "updated_at")
VALUES
  ('default', 'tn00001_order', 'order', '销售单', 'ACTIVE', 'sales', 10, 'TN-00001 订单扩展试点', CURRENT_TIMESTAMP)
ON CONFLICT ("tenant_id", "extension_code") DO NOTHING;
