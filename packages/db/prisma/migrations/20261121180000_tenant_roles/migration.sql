-- 租户自定义角色（product/账号与权限.md R-账号与权限-006 / ADR-016）
-- 系统角色仅 ADMIN（全局行，tenant_id 为空、is_system = true）；
-- 自定义角色按租户隔离；现有租户按实际使用的旧 SALES / FINANCE / WORKER 生成迁移角色；
-- 新租户不 seed 任何自定义角色。

-- CreateTable
CREATE TABLE "roles" (
    "id" UUID NOT NULL,
    "tenant_id" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "deleted_at" TIMESTAMPTZ(3),
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "is_system" BOOLEAN NOT NULL DEFAULT false,
    "is_migration" BOOLEAN NOT NULL DEFAULT false,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "version" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "roles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "role_permissions" (
    "id" UUID NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "role_id" UUID NOT NULL,
    "scope" TEXT NOT NULL,

    CONSTRAINT "role_permissions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "roles_tenant_id_code_key" ON "roles"("tenant_id", "code");
CREATE UNIQUE INDEX "roles_tenant_id_name_key" ON "roles"("tenant_id", "name");
CREATE INDEX "roles_tenant_id_is_active_idx" ON "roles"("tenant_id", "is_active");
-- 系统角色 tenant_id 为空，普通唯一索引允许多个 NULL，故用部分唯一索引兜底
CREATE UNIQUE INDEX "roles_system_code_key" ON "roles"("code") WHERE "tenant_id" IS NULL;
CREATE UNIQUE INDEX "roles_system_name_key" ON "roles"("name") WHERE "tenant_id" IS NULL;

CREATE UNIQUE INDEX "role_permissions_role_id_scope_key" ON "role_permissions"("role_id", "scope");
CREATE INDEX "role_permissions_role_id_idx" ON "role_permissions"("role_id");
CREATE INDEX "role_permissions_tenant_id_idx" ON "role_permissions"("tenant_id");

-- AddForeignKey
ALTER TABLE "role_permissions" ADD CONSTRAINT "role_permissions_role_id_fkey"
    FOREIGN KEY ("role_id") REFERENCES "roles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- 系统角色：全局唯一 ADMIN 行（id 与 packages/shared/src/auth.permissions.ts 的 SYSTEM_ROLE_ID 一致）
INSERT INTO "roles" ("id", "tenant_id", "created_at", "updated_at", "code", "name", "description", "is_system", "is_migration", "is_active", "version")
VALUES (
    '00000000-0000-4000-8000-0000000000ad',
    NULL,
    CURRENT_TIMESTAMP,
    CURRENT_TIMESTAMP,
    'ADMIN',
    '管理员',
    '系统角色：全部权限，不可编辑',
    true,
    false,
    true,
    1
);

-- 迁移角色：只给实际使用过旧角色的现有租户生成（包含已软删账号，避免回填遗漏）
INSERT INTO "roles" ("id", "tenant_id", "created_at", "updated_at", "code", "name", "description", "is_system", "is_migration", "is_active", "version")
SELECT
    gen_random_uuid(),
    u."tenant_id",
    CURRENT_TIMESTAMP,
    CURRENT_TIMESTAMP,
    t."code",
    t."name",
    t."description",
    false,
    true,
    true,
    1
FROM (
    SELECT DISTINCT "tenant_id", "role"::text AS "code"
    FROM "users"
    WHERE "role"::text IN ('SALES', 'FINANCE', 'WORKER')
) u
JOIN (
    VALUES
        ('SALES', '销售', '由旧系统角色「销售」迁移生成'),
        ('FINANCE', '财务', '由旧系统角色「财务」迁移生成'),
        ('WORKER', '工人', '由旧系统角色「工人」迁移生成')
) AS t("code", "name", "description") ON t."code" = u."code"
ON CONFLICT ("tenant_id", "code") DO NOTHING;

-- 迁移角色权限：沿用旧角色矩阵（与 shared 的 MIGRATION_ROLE_TEMPLATES 一致）
INSERT INTO "role_permissions" ("id", "tenant_id", "created_at", "updated_at", "role_id", "scope")
SELECT
    gen_random_uuid(),
    r."tenant_id",
    CURRENT_TIMESTAMP,
    CURRENT_TIMESTAMP,
    r."id",
    s."scope"
FROM "roles" r
JOIN (
    VALUES
        ('SALES', 'order:view'),
        ('SALES', 'order:manage'),
        ('SALES', 'customer:view'),
        ('SALES', 'customer:manage'),
        ('SALES', 'purchase:view'),
        ('SALES', 'purchase:manage'),
        ('SALES', 'supplier:view'),
        ('SALES', 'supplier:manage'),
        ('SALES', 'finance:view'),
        ('SALES', 'finance:manage'),
        ('SALES', 'production:view'),
        ('SALES', 'production:manage'),
        ('SALES', 'inventory:view'),
        ('SALES', 'inventory:manage'),
        ('SALES', 'packaging:view'),
        ('SALES', 'packaging:manage'),
        ('FINANCE', 'order:view'),
        ('FINANCE', 'customer:view'),
        ('FINANCE', 'purchase:view'),
        ('FINANCE', 'supplier:view'),
        ('FINANCE', 'finance:view'),
        ('FINANCE', 'finance:manage'),
        ('FINANCE', 'production:view'),
        ('FINANCE', 'inventory:view'),
        ('FINANCE', 'packaging:view'),
        ('WORKER', 'order:view')
) AS s("code", "scope") ON s."code" = r."code"
WHERE r."is_migration" = true
ON CONFLICT ("role_id", "scope") DO NOTHING;

-- 用户挂角色：ADMIN → 系统角色；旧三角色 → 本租户同名迁移角色
ALTER TABLE "users" ADD COLUMN "role_id" UUID;
ALTER TABLE "users" ADD COLUMN "permission_epoch" INTEGER NOT NULL DEFAULT 0;

UPDATE "users"
SET "role_id" = '00000000-0000-4000-8000-0000000000ad'
WHERE "role"::text = 'ADMIN';

UPDATE "users" u
SET "role_id" = r."id"
FROM "roles" r
WHERE u."role_id" IS NULL
  AND r."tenant_id" = u."tenant_id"
  AND r."code" = u."role"::text;

ALTER TABLE "users" ALTER COLUMN "role_id" SET NOT NULL;

CREATE INDEX "users_role_id_idx" ON "users"("role_id");

ALTER TABLE "users" ADD CONSTRAINT "users_role_id_fkey"
    FOREIGN KEY ("role_id") REFERENCES "roles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
