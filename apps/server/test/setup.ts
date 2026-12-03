import 'dotenv/config';
import { PrismaClient } from '@mcc/db';
import Redis from 'ioredis';

// 集成测试夹具（技术方案 §10）：
// 1) 使用独立测试租户（TN-90001），与演示 / 正式数据隔离，避免库存期初、账号额度互相影响；
// 2) 每个测试文件启动前清空限流计数与该租户的业务数据，保证可重复；
// 3) 首次运行时创建测试租户与套餐（全局表，幂等）。

export const TEST_TENANT_ID = 'it-tenant';
export const TEST_TENANT_CODE = 'TN-90001';
const TEST_PLAN_ID = '00000000-0000-4000-8000-0000000000aa';
// 可售功能清单已清空（ADR-017）：套餐只承载账号额度，模块与包装设计均由租户扩展启用。
const SELLABLE_FEATURES: readonly string[] = [];

const prisma = new PrismaClient();

// 套餐：测试租户额度放宽，功能全开，保证账号与功能用例稳定
await prisma.plan.upsert({
  where: { id: TEST_PLAN_ID },
  update: { name: '集成测试套餐', maxAccounts: 1000, status: 'ACTIVE' },
  create: {
    id: TEST_PLAN_ID,
    name: '集成测试套餐',
    maxAccounts: 1000,
    status: 'ACTIVE',
  },
});
for (const featureCode of SELLABLE_FEATURES) {
  await prisma.planFeature.upsert({
    where: {
      planId_featureCode: { planId: TEST_PLAN_ID, featureCode },
    },
    update: {},
    create: { planId: TEST_PLAN_ID, featureCode },
  });
}
await prisma.tenant.upsert({
  where: { id: TEST_TENANT_ID },
  update: { status: 'ACTIVE', planId: TEST_PLAN_ID },
  create: {
    id: TEST_TENANT_ID,
    code: TEST_TENANT_CODE,
    name: '集成测试租户',
    planId: TEST_PLAN_ID,
    status: 'ACTIVE',
  },
});

// 清空测试租户的全部业务表数据（按 information_schema 动态发现带 tenant_id 的表）；
// 扩展定义与菜单设置是配置表，不随业务数据清空。
const CONFIG_TABLES = new Set(['tenant_feature_definitions', 'tenant_nav_settings']);
const tenantTables = await prisma.$queryRaw<Array<{ table_name: string }>>`
  SELECT table_name
  FROM information_schema.columns
  WHERE table_schema = 'public' AND column_name = 'tenant_id'
`;
for (const table of tenantTables) {
  if (CONFIG_TABLES.has(table.table_name)) {
    continue;
  }
  await prisma.$executeRawUnsafe(
    `DELETE FROM "${table.table_name}" WHERE tenant_id = $1`,
    TEST_TENANT_ID,
  );
}

// 业务模块与包装设计均已改为租户扩展：测试租户登记全部模块。
// packaging 在注册表归属 TN-00002，这里直接写库模拟该租户已完成手工登记。
const TEST_EXTENSION_MODULES = [
  { moduleKey: 'order', name: '销售单' },
  { moduleKey: 'customer', name: '客户档案' },
  { moduleKey: 'purchase', name: '采购单' },
  { moduleKey: 'supplier', name: '供应商' },
  { moduleKey: 'production', name: '生产与库存' },
  { moduleKey: 'finance', name: '财务' },
  { moduleKey: 'packaging', name: '包装设计' },
  { moduleKey: 'sawmill_workbench', name: '经营工作台' },
  { moduleKey: 'group_standard', name: '团标管理' },
] as const;
for (const moduleMeta of TEST_EXTENSION_MODULES) {
  await prisma.tenantFeatureDefinition.upsert({
    where: {
      tenantId_extensionCode: {
        tenantId: TEST_TENANT_ID,
        extensionCode: `tn90001_${moduleMeta.moduleKey}`,
      },
    },
    update: {
      status: 'ACTIVE',
      moduleKey: moduleMeta.moduleKey,
      name: moduleMeta.name,
    },
    create: {
      tenantId: TEST_TENANT_ID,
      extensionCode: `tn90001_${moduleMeta.moduleKey}`,
      moduleKey: moduleMeta.moduleKey,
      name: moduleMeta.name,
      status: 'ACTIVE',
    },
  });
}

// 测试账号由各 spec 自建；此处不做账号初始化。

await prisma.$disconnect();

// 清空本机 Redis 限流计数，避免多个 spec 的登录请求叠加触发 30 次/分钟限制
const redis = new Redis(process.env.REDIS_URL ?? 'redis://localhost:6379');
const keys = await redis.keys('rate:*');
if (keys.length > 0) {
  await redis.del(...keys);
}
await redis.quit();
