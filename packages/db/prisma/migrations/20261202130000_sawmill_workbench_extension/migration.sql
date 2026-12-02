-- 经营工作台扩展（R-工作台-001）：为 TN-00001 登记首个租户工作台模块。
-- 只写扩展记录，不改业务表；重复执行幂等（ON CONFLICT DO NOTHING）。
INSERT INTO "tenant_feature_definitions" (
  "tenant_id",
  "extension_code",
  "module_key",
  "name",
  "status",
  "updated_at"
)
SELECT
  t."id",
  'tn00001_sawmill_workbench',
  'sawmill_workbench',
  '经营工作台',
  'ACTIVE',
  CURRENT_TIMESTAMP
FROM "tenants" t
WHERE t."code" = 'TN-00001'
ON CONFLICT ("tenant_id", "extension_code") DO NOTHING;
