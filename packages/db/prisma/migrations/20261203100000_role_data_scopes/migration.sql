-- 角色级数据范围（ADR-021 / design/账号与权限.md §11）：
-- 按功能 scope 存范围类型；CUSTOM 的人员单独存表；系统 ADMIN 不落行。
-- 只新增枚举与两张表，并按默认值回填存量自定义角色的已授权 scope。

CREATE TYPE "data_scope_type" AS ENUM ('ALL', 'SELF', 'CUSTOM', 'INHERIT');

CREATE TABLE "role_data_scopes" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "tenant_id" TEXT NOT NULL,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL,
  "role_id" UUID NOT NULL,
  "scope" TEXT NOT NULL,
  "scope_type" "data_scope_type" NOT NULL,
  CONSTRAINT "role_data_scopes_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "role_data_scope_users" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "tenant_id" TEXT NOT NULL,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL,
  "role_data_scope_id" UUID NOT NULL,
  "user_id" UUID NOT NULL,
  CONSTRAINT "role_data_scope_users_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "role_data_scopes_role_id_scope_key" ON "role_data_scopes"("role_id", "scope");
CREATE INDEX "role_data_scopes_tenant_id_scope_idx" ON "role_data_scopes"("tenant_id", "scope");

CREATE UNIQUE INDEX "role_data_scope_users_role_data_scope_id_user_id_key" ON "role_data_scope_users"("role_data_scope_id", "user_id");
CREATE INDEX "role_data_scope_users_role_data_scope_id_idx" ON "role_data_scope_users"("role_data_scope_id");
CREATE INDEX "role_data_scope_users_user_id_idx" ON "role_data_scope_users"("user_id");

ALTER TABLE "role_data_scopes"
  ADD CONSTRAINT "role_data_scopes_role_id_fkey"
  FOREIGN KEY ("role_id") REFERENCES "roles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "role_data_scope_users"
  ADD CONSTRAINT "role_data_scope_users_role_data_scope_id_fkey"
  FOREIGN KEY ("role_data_scope_id") REFERENCES "role_data_scopes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "role_data_scope_users"
  ADD CONSTRAINT "role_data_scope_users_user_id_fkey"
  FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- 存量回填（默认值见 R-账号与权限-008）：
-- 共享资源只允许 ALL；维护 / 删除默认 SELF；导入 / 导出 / 批准 / 上传默认 INHERIT；其余查看默认 ALL。
INSERT INTO "role_data_scopes" ("tenant_id", "role_id", "scope", "scope_type", "updated_at")
SELECT
  r."tenant_id",
  rp."role_id",
  rp."scope",
  CASE
    WHEN rp."scope" IN (
      'order:view', 'order:manage',
      'customer:view', 'customer:manage',
      'purchase:view', 'purchase:manage',
      'supplier:view', 'supplier:manage',
      'production:view', 'production:manage',
      'inventory:view', 'inventory:manage',
      'finance:view', 'finance:manage',
      'packaging:view', 'packaging:manage',
      'group_standard:association:view', 'group_standard:association:manage'
    ) THEN 'ALL'::"data_scope_type"
    WHEN rp."scope" LIKE '%:manage' OR rp."scope" LIKE '%:delete' THEN 'SELF'::"data_scope_type"
    WHEN rp."scope" LIKE '%:import' OR rp."scope" LIKE '%:export'
      OR rp."scope" LIKE '%:approve' OR rp."scope" LIKE '%:upload'
      THEN 'INHERIT'::"data_scope_type"
    ELSE 'ALL'::"data_scope_type"
  END,
  CURRENT_TIMESTAMP
FROM "role_permissions" rp
JOIN "roles" r ON r."id" = rp."role_id"
WHERE r."is_system" = false AND r."deleted_at" IS NULL
ON CONFLICT ("role_id", "scope") DO NOTHING;
