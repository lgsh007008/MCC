-- 菜单设置下沉到菜单项（product/租户.md R-租户-004 / design/租户.md §6.5）：
-- tenant_nav_settings 从「扩展级 item_key」改为「节点级 node_key + node_kind + parent_key」。
-- 旧数据按模块展开到该模块的全部菜单项：visible 继承，sort = 旧 sort + 菜单项序号 * 10。
-- 旧 group_key 删除；tenant_nav_settings 只存配置覆盖，不复制菜单目录。
-- 回滚：发布前备份 tenant_nav_settings 与 tenant_feature_definitions 即可恢复。

DO $$ BEGIN
  CREATE TYPE "tenant_nav_node_kind" AS ENUM ('GROUP', 'ITEM');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

CREATE TABLE "tenant_nav_settings_new" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL,
  "tenant_id" TEXT NOT NULL,
  "node_key" TEXT NOT NULL,
  "node_kind" "tenant_nav_node_kind" NOT NULL DEFAULT 'ITEM',
  "parent_key" TEXT,
  "sort" INTEGER NOT NULL DEFAULT 0,
  "visible" BOOLEAN NOT NULL DEFAULT true,
  CONSTRAINT "tenant_nav_settings_new_pkey" PRIMARY KEY ("id")
);

WITH menu_items(module_key, node_key, parent_key, item_order) AS (
  VALUES
    ('packaging', 'packaging.list', 'design', 0),
    ('order', 'order.list', 'sales', 0),
    ('customer', 'customer.list', 'sales', 1),
    ('purchase', 'purchase.list', 'purchase', 0),
    ('supplier', 'supplier.list', 'purchase', 1),
    ('production', 'production.batches', 'production', 0),
    ('production', 'production.issues', 'production', 1),
    ('production', 'production.outputs', 'production', 2),
    ('production', 'production.inventory', 'production', 3),
    ('production', 'production.inventory-counts', 'production', 4),
    ('finance', 'finance.cash', 'finance', 0),
    ('finance', 'finance.summary', 'finance', 1)
),
mapped AS (
  SELECT
    s."tenant_id",
    s."created_at",
    s."updated_at",
    d."module_key",
    s."sort",
    s."visible"
  FROM "tenant_nav_settings" s
  JOIN "tenant_feature_definitions" d
    ON d."tenant_id" = s."tenant_id"
   AND d."extension_code" = s."item_key"
)
INSERT INTO "tenant_nav_settings_new" (
  "id", "created_at", "updated_at", "tenant_id",
  "node_key", "node_kind", "parent_key", "sort", "visible"
)
SELECT DISTINCT ON (mapped."tenant_id", menu_items."node_key")
  gen_random_uuid(),
  mapped."created_at",
  mapped."updated_at",
  mapped."tenant_id",
  menu_items."node_key",
  'ITEM',
  menu_items."parent_key",
  mapped."sort" + menu_items."item_order" * 10,
  mapped."visible"
FROM mapped
JOIN menu_items ON menu_items."module_key" = mapped."module_key"
ORDER BY mapped."tenant_id", menu_items."node_key", mapped."updated_at" DESC;

DROP TABLE "tenant_nav_settings";

ALTER TABLE "tenant_nav_settings_new" RENAME TO "tenant_nav_settings";
ALTER TABLE "tenant_nav_settings" RENAME CONSTRAINT "tenant_nav_settings_new_pkey" TO "tenant_nav_settings_pkey";

CREATE UNIQUE INDEX "tenant_nav_settings_tenant_id_node_key_key"
  ON "tenant_nav_settings" ("tenant_id", "node_key");

CREATE INDEX "tenant_nav_settings_tenant_id_idx"
  ON "tenant_nav_settings" ("tenant_id");

ALTER TABLE "tenant_nav_settings"
  ADD CONSTRAINT "tenant_nav_settings_tenant_id_fkey"
  FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;
