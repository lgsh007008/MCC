-- 行业包（design/租户.md §6.6，ADR-017）：安装单元元数据表。
-- 包成员由代码 EXTENSION_MODULES.availability.packageKey 反推，不落库；
-- 安装 = 在租户下为包内模块登记扩展记录，不新增包实例表。

DO $$ BEGIN
  CREATE TYPE "package_status" AS ENUM ('ACTIVE', 'INACTIVE');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

CREATE TABLE IF NOT EXISTS "industry_packages" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL,
  "package_key" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "status" "package_status" NOT NULL DEFAULT 'ACTIVE',
  "note" TEXT NOT NULL DEFAULT '',
  CONSTRAINT "industry_packages_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "industry_packages_package_key_key"
  ON "industry_packages" ("package_key");

-- 第一个行业包：木包装全链路包（当前成员仅 packaging，见 EXTENSION_MODULES）。
INSERT INTO "industry_packages" ("package_key", "name", "status", "note", "updated_at")
VALUES ('wood_packaging', '木包装全链路包', 'ACTIVE', '木包装行业包：当前成员为包装设计模块', CURRENT_TIMESTAMP)
ON CONFLICT ("package_key") DO NOTHING;
