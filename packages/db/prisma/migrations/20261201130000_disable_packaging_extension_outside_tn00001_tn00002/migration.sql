-- 清理包装设计扩展（product/包装设计.md v20261201）：
-- packaging 改为 TN-00002 单租户模块，仅该租户可手工登记；TN-00001 保留为开发/演示租户。
-- 其余历史租户（e2e 残留、旧测试租户等）的 packaging 扩展一律停用，并清空其默认落地，
-- 避免登录落到已停用模块。记录保留，可追溯、可恢复。

UPDATE "tenant_feature_definitions" AS d
SET "status" = 'DISABLED', "updated_at" = CURRENT_TIMESTAMP
WHERE d."module_key" = 'packaging'
  AND d."status" <> 'DISABLED'
  AND NOT EXISTS (
    SELECT 1
    FROM "tenants" t
    WHERE t."id" = d."tenant_id"
      AND t."code" IN ('TN-00001', 'TN-00002')
  );

UPDATE "tenants" AS t
SET "default_module_key" = NULL, "updated_at" = CURRENT_TIMESTAMP
WHERE t."default_module_key" = 'packaging'
  AND t."code" NOT IN ('TN-00001', 'TN-00002');
