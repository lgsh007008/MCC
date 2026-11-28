-- 移除发布与版本：历史已发布 / 已归档方案统一回到草稿
UPDATE "packaging_projects" SET "status" = 'DRAFT' WHERE "status" IN ('ISSUED', 'ARCHIVED');

-- DropForeignKey
ALTER TABLE "packaging_revisions" DROP CONSTRAINT "packaging_revisions_project_id_fkey";

-- DropIndex
DROP INDEX "packaging_projects_tenant_id_status_idx";

-- AlterTable
ALTER TABLE "packaging_projects" DROP COLUMN "current_revision";

-- DropTable
DROP TABLE "packaging_revisions";
