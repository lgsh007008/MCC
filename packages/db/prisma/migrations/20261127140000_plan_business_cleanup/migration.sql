-- 方案 B（ADR-017）：业务模块退出套餐与功能覆盖，扩展成为唯一启用源。
-- 只清理 plan_features / tenant_features 中的业务模块与审计（审计移入内核基础功能）；
-- 扩展记录（tenant_feature_definitions）原样保留，成为业务模块启用的唯一权威。
-- 不修改业务表、不修改角色权限。包装设计（packaging_design）过渡期保留在可售清单。

DELETE FROM "plan_features"
WHERE "feature_code" IN ('order', 'customer', 'purchase', 'supplier', 'production', 'finance', 'audit');

DELETE FROM "tenant_features"
WHERE "feature_code" IN ('order', 'customer', 'purchase', 'supplier', 'production', 'finance', 'audit');
