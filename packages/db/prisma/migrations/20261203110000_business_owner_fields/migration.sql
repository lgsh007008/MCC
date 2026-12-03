-- 业务主数据归属人（ADR-021 / design/账号与权限.md §11）：
-- customer / supplier / sale_orders / purchase_orders 增加 owner_id + owner_name；
-- finance_cash_entries 增加 created_by_id + created_by_name。
-- 存量回填：业务单据取租户管理员（无管理员取最早创建的启用账号）；
-- 财务流水优先取源单负责人，其余取租户管理员。

ALTER TABLE "customers"
  ADD COLUMN "owner_id" UUID,
  ADD COLUMN "owner_name" TEXT NOT NULL DEFAULT '';

ALTER TABLE "suppliers"
  ADD COLUMN "owner_id" UUID,
  ADD COLUMN "owner_name" TEXT NOT NULL DEFAULT '';

ALTER TABLE "sale_orders"
  ADD COLUMN "owner_id" UUID,
  ADD COLUMN "owner_name" TEXT NOT NULL DEFAULT '';

ALTER TABLE "purchase_orders"
  ADD COLUMN "owner_id" UUID,
  ADD COLUMN "owner_name" TEXT NOT NULL DEFAULT '';

ALTER TABLE "finance_cash_entries"
  ADD COLUMN "created_by_id" UUID,
  ADD COLUMN "created_by_name" TEXT NOT NULL DEFAULT '';

-- 按租户选择回填账号：系统管理员优先，否则最早创建的启用账号。
CREATE TEMP TABLE "_tenant_owner_backfill" ON COMMIT DROP AS
SELECT DISTINCT ON (u."tenant_id")
  u."tenant_id",
  u."id" AS "user_id",
  u."username"
FROM "users" u
LEFT JOIN "roles" r ON r."id" = u."role_id"
WHERE u."deleted_at" IS NULL AND u."status" = 'ACTIVE'
ORDER BY u."tenant_id", (r."code" = 'ADMIN') DESC, u."created_at" ASC;

UPDATE "customers" c
SET "owner_id" = b."user_id", "owner_name" = b."username"
FROM "_tenant_owner_backfill" b
WHERE c."tenant_id" = b."tenant_id" AND c."owner_id" IS NULL;

UPDATE "suppliers" s
SET "owner_id" = b."user_id", "owner_name" = b."username"
FROM "_tenant_owner_backfill" b
WHERE s."tenant_id" = b."tenant_id" AND s."owner_id" IS NULL;

UPDATE "sale_orders" o
SET "owner_id" = b."user_id", "owner_name" = b."username"
FROM "_tenant_owner_backfill" b
WHERE o."tenant_id" = b."tenant_id" AND o."owner_id" IS NULL;

UPDATE "purchase_orders" p
SET "owner_id" = b."user_id", "owner_name" = b."username"
FROM "_tenant_owner_backfill" b
WHERE p."tenant_id" = b."tenant_id" AND p."owner_id" IS NULL;

-- 财务流水：先按源单负责人回填，剩余手工流水取租户账号。
UPDATE "finance_cash_entries" e
SET "created_by_id" = o."owner_id", "created_by_name" = o."owner_name"
FROM "sale_orders" o
WHERE e."source_type" = 'sale_order'
  AND e."source_id" = o."id"
  AND e."created_by_id" IS NULL;

UPDATE "finance_cash_entries" e
SET "created_by_id" = p."owner_id", "created_by_name" = p."owner_name"
FROM "purchase_orders" p
WHERE e."source_type" = 'purchase_order'
  AND e."source_id" = p."id"
  AND e."created_by_id" IS NULL;

UPDATE "finance_cash_entries" e
SET "created_by_id" = b."user_id", "created_by_name" = b."username"
FROM "_tenant_owner_backfill" b
WHERE e."tenant_id" = b."tenant_id" AND e."created_by_id" IS NULL;

ALTER TABLE "customers" ALTER COLUMN "owner_id" SET NOT NULL;
ALTER TABLE "suppliers" ALTER COLUMN "owner_id" SET NOT NULL;
ALTER TABLE "sale_orders" ALTER COLUMN "owner_id" SET NOT NULL;
ALTER TABLE "purchase_orders" ALTER COLUMN "owner_id" SET NOT NULL;
ALTER TABLE "finance_cash_entries" ALTER COLUMN "created_by_id" SET NOT NULL;

CREATE INDEX "customers_tenant_id_owner_id_idx" ON "customers" ("tenant_id", "owner_id");
CREATE INDEX "suppliers_tenant_id_owner_id_idx" ON "suppliers" ("tenant_id", "owner_id");
CREATE INDEX "sale_orders_tenant_id_owner_id_idx" ON "sale_orders" ("tenant_id", "owner_id");
CREATE INDEX "purchase_orders_tenant_id_owner_id_idx" ON "purchase_orders" ("tenant_id", "owner_id");
CREATE INDEX "finance_cash_entries_tenant_id_created_by_id_idx"
  ON "finance_cash_entries" ("tenant_id", "created_by_id");
