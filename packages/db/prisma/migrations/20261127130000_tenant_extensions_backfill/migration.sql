-- 租户扩展批量迁移（design/租户.md §6.5）：按现有有效功能为存量租户回填扩展定义。
-- 有效功能 = 套餐功能 ∪ 租户加购 − 租户关闭；只补充缺失记录，不修改已有扩展、
-- 不改套餐 / 功能覆盖 / 业务表。TN-00001 的 tn00001_order 已存在，由唯一约束跳过。

WITH module_defaults(module_key, name, default_group, default_sort) AS (
  VALUES
    ('order', '销售单', 'sales', 10),
    ('customer', '客户档案', 'sales', 20),
    ('purchase', '采购单', 'purchase', 10),
    ('supplier', '供应商', 'purchase', 20),
    ('production', '生产与库存', 'production', 10),
    ('finance', '财务', 'finance', 10)
),
effective AS (
  SELECT
    t.id AS tenant_id,
    lower(regexp_replace(t.code, '[^a-zA-Z0-9]', '', 'g')) AS code_prefix,
    m.module_key,
    m.name,
    m.default_group,
    m.default_sort
  FROM tenants t
  CROSS JOIN module_defaults m
  WHERE (
      EXISTS (
        SELECT 1 FROM plan_features pf
        WHERE pf.plan_id = t.plan_id AND pf.feature_code = m.module_key
      )
      OR EXISTS (
        SELECT 1 FROM tenant_features tf
        WHERE tf.tenant_id = t.id AND tf.feature_code = m.module_key AND tf.enabled = true
      )
    )
    AND NOT EXISTS (
      SELECT 1 FROM tenant_features tf
      WHERE tf.tenant_id = t.id AND tf.feature_code = m.module_key AND tf.enabled = false
    )
)
INSERT INTO "tenant_feature_definitions"
  ("tenant_id", "extension_code", "module_key", "name", "status", "default_group", "default_sort", "note", "updated_at")
SELECT
  tenant_id,
  code_prefix || '_' || module_key,
  module_key,
  name,
  'ACTIVE',
  default_group,
  default_sort,
  '迁移回填：按有效功能自动开通',
  CURRENT_TIMESTAMP
FROM effective
ON CONFLICT ("tenant_id", "extension_code") DO NOTHING;
