-- 团标领域（group_standard，design/团标.md §2）：选题、项目、意见、参编单位、归口协会与项目附件。
-- 只新增表与枚举，不修改现有业务表；不写 seed，协会表初始为空。

CREATE TYPE "group_standard_dimension" AS ENUM (
  'BUSINESS_SCENARIO_EVALUATION',
  'AGENT_EVALUATION',
  'INDUSTRY_APPLICATION_GUIDE',
  'DATA_KNOWLEDGE_SYSTEM',
  'ETHICS_GOVERNANCE'
);

CREATE TYPE "group_standard_topic_status" AS ENUM (
  'RESEARCHING',
  'PENDING_REVIEW',
  'ON_HOLD',
  'CONVERTED'
);

CREATE TYPE "group_standard_priority" AS ENUM ('P0', 'P1', 'P2');

CREATE TYPE "group_standard_project_stage" AS ENUM (
  'TOPIC_PLANNING',
  'DIRECT_INVITATION',
  'DRAFTING',
  'FILING_REVIEW',
  'PUBLIC_INVITATION',
  'OPINION_COLLECTION',
  'SUBMISSION_REVIEW',
  'PUBLISHED'
);

CREATE TYPE "group_standard_opinion_status" AS ENUM (
  'PENDING',
  'ACCEPTED',
  'PARTIALLY_ACCEPTED',
  'REJECTED'
);

CREATE TYPE "group_standard_member_type" AS ENUM (
  'LAW_FIRM',
  'UNIVERSITY',
  'LEGAL',
  'OTHER'
);

CREATE TYPE "group_standard_member_source" AS ENUM (
  'DIRECT_INVITATION',
  'SELF_APPLICATION'
);

CREATE TYPE "group_standard_member_intention" AS ENUM (
  'COMMUNICATING',
  'CONFIRMED',
  'REJECTED'
);

CREATE TYPE "group_standard_member_role" AS ENUM ('DRAFTING', 'OPINION');

CREATE TYPE "group_standard_association_status" AS ENUM ('ACTIVE', 'INACTIVE');

CREATE TYPE "group_standard_document_category" AS ENUM (
  'PROJECT_MATERIAL',
  'FILING_MATERIAL',
  'OPINION_MATERIAL',
  'OPINION_SUMMARY',
  'OTHER'
);

CREATE TABLE "group_standard_associations" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "tenant_id" TEXT NOT NULL,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL,
  "deleted_at" TIMESTAMPTZ(3),
  "code" TEXT NOT NULL,
  "association_code" TEXT,
  "name" TEXT NOT NULL,
  "short_name" TEXT NOT NULL DEFAULT '',
  "status" "group_standard_association_status" NOT NULL DEFAULT 'ACTIVE',
  "sort" INTEGER NOT NULL DEFAULT 0,
  "note" TEXT NOT NULL DEFAULT '',
  CONSTRAINT "group_standard_associations_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "group_standard_topics" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "tenant_id" TEXT NOT NULL,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL,
  "deleted_at" TIMESTAMPTZ(3),
  "code" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "dimension" "group_standard_dimension" NOT NULL,
  "summary" TEXT NOT NULL,
  "recommendation" TEXT NOT NULL,
  "priority" "group_standard_priority" NOT NULL DEFAULT 'P1',
  "status" "group_standard_topic_status" NOT NULL DEFAULT 'RESEARCHING',
  "review_note" TEXT NOT NULL DEFAULT '',
  "owner_id" UUID NOT NULL,
  "owner_name" TEXT NOT NULL DEFAULT '',
  "proposed_association_id" UUID,
  "expected_start_date" DATE,
  CONSTRAINT "group_standard_topics_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "group_standard_projects" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "tenant_id" TEXT NOT NULL,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL,
  "deleted_at" TIMESTAMPTZ(3),
  "code" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "dimension" "group_standard_dimension" NOT NULL,
  "stage" "group_standard_project_stage" NOT NULL DEFAULT 'TOPIC_PLANNING',
  "stage_changed_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "standard_code" TEXT,
  "summary" TEXT NOT NULL DEFAULT '',
  "owner_id" UUID NOT NULL,
  "owner_name" TEXT NOT NULL DEFAULT '',
  "association_id" UUID,
  "filing_date" DATE,
  "opinion_deadline" DATE,
  "publish_date" DATE,
  "source_topic_id" UUID,
  CONSTRAINT "group_standard_projects_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "group_standard_members" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "tenant_id" TEXT NOT NULL,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL,
  "deleted_at" TIMESTAMPTZ(3),
  "code" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "type" "group_standard_member_type" NOT NULL,
  "contact" TEXT NOT NULL,
  "phone" TEXT NOT NULL,
  "source_channel" "group_standard_member_source" NOT NULL,
  "intention_status" "group_standard_member_intention" NOT NULL DEFAULT 'COMMUNICATING',
  "participation_role" "group_standard_member_role",
  "note" TEXT NOT NULL DEFAULT '',
  CONSTRAINT "group_standard_members_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "group_standard_project_members" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "tenant_id" TEXT NOT NULL,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL,
  "deleted_at" TIMESTAMPTZ(3),
  "project_id" UUID NOT NULL,
  "member_id" UUID NOT NULL,
  CONSTRAINT "group_standard_project_members_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "group_standard_opinions" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "tenant_id" TEXT NOT NULL,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL,
  "deleted_at" TIMESTAMPTZ(3),
  "code" TEXT NOT NULL,
  "project_id" UUID NOT NULL,
  "member_id" UUID NOT NULL,
  "member_name" TEXT NOT NULL,
  "contact_name" TEXT NOT NULL,
  "contact_phone" TEXT NOT NULL,
  "clause_no" TEXT NOT NULL,
  "current_text" TEXT NOT NULL,
  "suggestion" TEXT NOT NULL,
  "reason" TEXT NOT NULL,
  "submitted_at" DATE,
  "status" "group_standard_opinion_status" NOT NULL DEFAULT 'PENDING',
  "response_note" TEXT NOT NULL DEFAULT '',
  CONSTRAINT "group_standard_opinions_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "group_standard_documents" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "tenant_id" TEXT NOT NULL,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL,
  "deleted_at" TIMESTAMPTZ(3),
  "project_id" UUID NOT NULL,
  "category" "group_standard_document_category" NOT NULL,
  "file_name" TEXT NOT NULL,
  "file_size" INTEGER NOT NULL,
  "mime_type" TEXT NOT NULL,
  "storage_key" TEXT NOT NULL,
  "uploaded_by_id" UUID NOT NULL,
  "uploaded_by_name" TEXT NOT NULL,
  CONSTRAINT "group_standard_documents_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "group_standard_associations_tenant_id_code_key"
  ON "group_standard_associations" ("tenant_id", "code");
CREATE UNIQUE INDEX "group_standard_associations_tenant_id_association_code_key"
  ON "group_standard_associations" ("tenant_id", "association_code");
CREATE UNIQUE INDEX "group_standard_associations_tenant_id_name_key"
  ON "group_standard_associations" ("tenant_id", "name");
CREATE INDEX "group_standard_associations_tenant_id_status_sort_idx"
  ON "group_standard_associations" ("tenant_id", "status", "sort");

CREATE UNIQUE INDEX "group_standard_topics_tenant_id_code_key"
  ON "group_standard_topics" ("tenant_id", "code");
CREATE INDEX "group_standard_topics_tenant_id_status_idx"
  ON "group_standard_topics" ("tenant_id", "status");
CREATE INDEX "group_standard_topics_tenant_id_dimension_idx"
  ON "group_standard_topics" ("tenant_id", "dimension");
CREATE INDEX "group_standard_topics_tenant_id_proposed_association_id_idx"
  ON "group_standard_topics" ("tenant_id", "proposed_association_id");
CREATE INDEX "group_standard_topics_owner_id_idx" ON "group_standard_topics" ("owner_id");

CREATE UNIQUE INDEX "group_standard_projects_tenant_id_code_key"
  ON "group_standard_projects" ("tenant_id", "code");
CREATE UNIQUE INDEX "group_standard_projects_tenant_id_standard_code_key"
  ON "group_standard_projects" ("tenant_id", "standard_code");
CREATE UNIQUE INDEX "group_standard_projects_source_topic_id_key"
  ON "group_standard_projects" ("source_topic_id");
CREATE INDEX "group_standard_projects_tenant_id_stage_idx"
  ON "group_standard_projects" ("tenant_id", "stage");
CREATE INDEX "group_standard_projects_tenant_id_association_id_idx"
  ON "group_standard_projects" ("tenant_id", "association_id");
CREATE INDEX "group_standard_projects_tenant_id_owner_id_idx"
  ON "group_standard_projects" ("tenant_id", "owner_id");
CREATE INDEX "group_standard_projects_tenant_id_stage_changed_at_idx"
  ON "group_standard_projects" ("tenant_id", "stage_changed_at");
CREATE INDEX "group_standard_projects_tenant_id_updated_at_idx"
  ON "group_standard_projects" ("tenant_id", "updated_at");

CREATE UNIQUE INDEX "group_standard_members_tenant_id_code_key"
  ON "group_standard_members" ("tenant_id", "code");
CREATE INDEX "group_standard_members_tenant_id_intention_status_idx"
  ON "group_standard_members" ("tenant_id", "intention_status");
CREATE INDEX "group_standard_members_tenant_id_type_idx"
  ON "group_standard_members" ("tenant_id", "type");
CREATE INDEX "group_standard_members_name_idx" ON "group_standard_members" ("name");

CREATE UNIQUE INDEX "group_standard_project_members_project_id_member_id_key"
  ON "group_standard_project_members" ("project_id", "member_id");
CREATE INDEX "group_standard_project_members_tenant_id_member_id_idx"
  ON "group_standard_project_members" ("tenant_id", "member_id");
CREATE INDEX "group_standard_project_members_project_id_idx"
  ON "group_standard_project_members" ("project_id");

CREATE UNIQUE INDEX "group_standard_opinions_tenant_id_code_key"
  ON "group_standard_opinions" ("tenant_id", "code");
CREATE INDEX "group_standard_opinions_tenant_id_project_id_idx"
  ON "group_standard_opinions" ("tenant_id", "project_id");
CREATE INDEX "group_standard_opinions_tenant_id_status_idx"
  ON "group_standard_opinions" ("tenant_id", "status");
CREATE INDEX "group_standard_opinions_tenant_id_submitted_at_idx"
  ON "group_standard_opinions" ("tenant_id", "submitted_at");
CREATE INDEX "group_standard_opinions_member_id_idx" ON "group_standard_opinions" ("member_id");

CREATE INDEX "group_standard_documents_tenant_id_project_id_idx"
  ON "group_standard_documents" ("tenant_id", "project_id");

ALTER TABLE "group_standard_topics"
  ADD CONSTRAINT "group_standard_topics_proposed_association_id_fkey"
  FOREIGN KEY ("proposed_association_id") REFERENCES "group_standard_associations" ("id")
  ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "group_standard_projects"
  ADD CONSTRAINT "group_standard_projects_association_id_fkey"
  FOREIGN KEY ("association_id") REFERENCES "group_standard_associations" ("id")
  ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "group_standard_projects"
  ADD CONSTRAINT "group_standard_projects_source_topic_id_fkey"
  FOREIGN KEY ("source_topic_id") REFERENCES "group_standard_topics" ("id")
  ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "group_standard_project_members"
  ADD CONSTRAINT "group_standard_project_members_project_id_fkey"
  FOREIGN KEY ("project_id") REFERENCES "group_standard_projects" ("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "group_standard_project_members"
  ADD CONSTRAINT "group_standard_project_members_member_id_fkey"
  FOREIGN KEY ("member_id") REFERENCES "group_standard_members" ("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "group_standard_opinions"
  ADD CONSTRAINT "group_standard_opinions_project_id_fkey"
  FOREIGN KEY ("project_id") REFERENCES "group_standard_projects" ("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "group_standard_opinions"
  ADD CONSTRAINT "group_standard_opinions_member_id_fkey"
  FOREIGN KEY ("member_id") REFERENCES "group_standard_members" ("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "group_standard_documents"
  ADD CONSTRAINT "group_standard_documents_project_id_fkey"
  FOREIGN KEY ("project_id") REFERENCES "group_standard_projects" ("id")
  ON DELETE CASCADE ON UPDATE CASCADE;
