-- 下线 wood_packaging（product/包装设计.md v20261201）：
-- 包装设计 packaging 回归单租户模块（{ scope: 'tenant', tenantCode: 'TN-00002' }），
-- 行业包表与机制保留；无租户安装记录需要迁移，仅删除包配置行。
-- 数据去向：发布前数据库备份可恢复。

DELETE FROM "industry_packages" WHERE "package_key" = 'wood_packaging';
