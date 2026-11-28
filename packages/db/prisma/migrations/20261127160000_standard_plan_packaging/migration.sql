-- ADR-017：套餐只卖额度与基础服务，包装设计为过渡期例外（阶段 3 迁入租户扩展）。
-- 标准版是自助注册的固定套餐；必须包含 packaging_design，否则自助注册租户无法进入默认落地页。
INSERT INTO "plan_features" ("id", "created_at", "updated_at", "plan_id", "feature_code")
VALUES (
  gen_random_uuid(),
  CURRENT_TIMESTAMP,
  CURRENT_TIMESTAMP,
  '00000000-0000-4000-8000-000000000001',
  'packaging_design'
)
ON CONFLICT ("plan_id", "feature_code") DO NOTHING;
