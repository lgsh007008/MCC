-- 租户子域与品牌（R-租户-006）＋ 员工邀请（R-账号与权限-007）

ALTER TABLE "tenants" ADD COLUMN "subdomain" TEXT;
CREATE UNIQUE INDEX "tenants_subdomain_key" ON "tenants"("subdomain");

CREATE TYPE "branding_right_panel_mode" AS ENUM ('NEUTRAL', 'IMAGE', 'HIDDEN');
CREATE TYPE "tenant_invite_status" AS ENUM ('ACTIVE', 'USED', 'REVOKED', 'EXPIRED');

CREATE TABLE "tenant_branding" (
  "tenant_id" TEXT NOT NULL,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "display_name" TEXT NOT NULL DEFAULT '',
  "logo_path" TEXT,
  "login_title" TEXT NOT NULL DEFAULT '登录',
  "login_subtitle" TEXT NOT NULL DEFAULT '',
  "right_panel_mode" "branding_right_panel_mode" NOT NULL DEFAULT 'NEUTRAL',
  "right_panel_image_path" TEXT,
  "feature_bullets" JSONB NOT NULL DEFAULT '[]',
  "footer_text" TEXT NOT NULL DEFAULT '',
  "support_phone" TEXT NOT NULL DEFAULT '',
  "support_email" TEXT NOT NULL DEFAULT '',
  "browser_title" TEXT NOT NULL DEFAULT '',
  "show_join_entry" BOOLEAN NOT NULL DEFAULT false,
  CONSTRAINT "tenant_branding_pkey" PRIMARY KEY ("tenant_id")
);

ALTER TABLE "tenant_branding"
  ADD CONSTRAINT "tenant_branding_tenant_id_fkey"
  FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "tenant_invites" (
  "id" UUID NOT NULL,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "tenant_id" TEXT NOT NULL,
  "token_hash" TEXT NOT NULL,
  "role_id" UUID NOT NULL,
  "expires_at" TIMESTAMPTZ(3) NOT NULL,
  "max_uses" INTEGER NOT NULL DEFAULT 1,
  "used_count" INTEGER NOT NULL DEFAULT 0,
  "status" "tenant_invite_status" NOT NULL DEFAULT 'ACTIVE',
  "created_by" UUID NOT NULL,
  "revoked_at" TIMESTAMPTZ(3),
  CONSTRAINT "tenant_invites_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "tenant_invites_token_hash_key" ON "tenant_invites"("token_hash");
CREATE INDEX "tenant_invites_tenant_id_status_idx" ON "tenant_invites"("tenant_id", "status");

ALTER TABLE "tenant_invites"
  ADD CONSTRAINT "tenant_invites_tenant_id_fkey"
  FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "tenant_invites"
  ADD CONSTRAINT "tenant_invites_role_id_fkey"
  FOREIGN KEY ("role_id") REFERENCES "roles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- 存量首个租户回填子域前缀与默认品牌；品牌字段留空，按租户名称与中性样式回退。
UPDATE "tenants" SET "subdomain" = 'meihao' WHERE "code" = 'TN-00001' AND "subdomain" IS NULL;

INSERT INTO "tenant_branding" ("tenant_id", "display_name", "login_subtitle", "browser_title")
SELECT "id", "name", "name", "name"
FROM "tenants"
WHERE "code" = 'TN-00001'
ON CONFLICT ("tenant_id") DO NOTHING;
