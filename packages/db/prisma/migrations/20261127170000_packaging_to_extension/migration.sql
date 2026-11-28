-- ADR-017 决策 6：包装设计从套餐可售功能迁入租户扩展（唯一启用源）。
-- 1) 为全部存量租户补 packaging 扩展，保留「开箱即用」的既得能力；新注册租户不补（走空态，等运营装包）。
-- 2) 清除 plan_features / tenant_features 中的 packaging_design 配置行；不删表、不改业务表。
-- 回滚：发布前备份 plan_features / tenant_features 与 tenant_feature_definitions 即可恢复。

INSERT INTO "tenant_feature_definitions" (
  "id", "created_at", "updated_at", "tenant_id",
  "extension_code", "module_key", "name", "status",
  "default_group", "default_sort", "note"
)
SELECT
  gen_random_uuid(),
  CURRENT_TIMESTAMP,
  CURRENT_TIMESTAMP,
  t."id",
  lower(regexp_replace(t."code", '[^a-zA-Z0-9]', '', 'g')) || '_packaging',
  'packaging',
  '包装设计',
  'ACTIVE',
  'design',
  10,
  '迁移：包装设计迁入扩展'
FROM "tenants" t
WHERE NOT EXISTS (
  SELECT 1
  FROM "tenant_feature_definitions" d
  WHERE d."tenant_id" = t."id"
    AND d."module_key" = 'packaging'
    AND d."status" = 'ACTIVE'
)
ON CONFLICT ("tenant_id", "extension_code") DO NOTHING;

DELETE FROM "plan_features" WHERE "feature_code" = 'packaging_design';
DELETE FROM "tenant_features" WHERE "feature_code" = 'packaging_design';
