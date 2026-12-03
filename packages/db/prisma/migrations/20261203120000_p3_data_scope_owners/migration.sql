-- P3 数据范围（ADR-021 / design/包装设计.md §2.1、design/生产与库存.md §2.2）：
-- 1) packaging_projects 增加负责人 owner_id / owner_name；
-- 2) inventory_adjustments 的存量空操作人按租户回填。
-- 回填口径：系统管理员优先，无管理员时取最早创建的启用账号。

ALTER TABLE "packaging_projects"
  ADD COLUMN "owner_id" UUID,
  ADD COLUMN "owner_name" TEXT NOT NULL DEFAULT '';

CREATE TEMP TABLE "_tenant_owner_backfill" ON COMMIT DROP AS
SELECT DISTINCT ON (u."tenant_id")
  u."tenant_id",
  u."id" AS "user_id",
  u."username"
FROM "users" u
LEFT JOIN "roles" r ON r."id" = u."role_id"
WHERE u."deleted_at" IS NULL AND u."status" = 'ACTIVE'
ORDER BY u."tenant_id", (r."code" = 'ADMIN') DESC, u."created_at" ASC;

UPDATE "packaging_projects" p
SET "owner_id" = b."user_id", "owner_name" = b."username"
FROM "_tenant_owner_backfill" b
WHERE p."tenant_id" = b."tenant_id" AND p."owner_id" IS NULL;

ALTER TABLE "packaging_projects" ALTER COLUMN "owner_id" SET NOT NULL;

CREATE INDEX "packaging_projects_tenant_id_owner_id_idx"
  ON "packaging_projects" ("tenant_id", "owner_id");

UPDATE "inventory_adjustments" a
SET "created_by" = b."user_id", "created_by_name" = b."username"
FROM "_tenant_owner_backfill" b
WHERE a."tenant_id" = b."tenant_id" AND a."created_by" IS NULL;
