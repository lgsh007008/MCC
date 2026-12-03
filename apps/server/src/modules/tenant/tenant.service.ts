import { Injectable, Logger } from '@nestjs/common';
import { Prisma } from '@mcc/db';
import {
  BASE_FEATURES,
  NAV_GROUPS,
  NAV_ITEMS,
  diffFeatures,
  homePathForModule,
  isFeatureCode,
  normalizeOverrides,
  resolveEffectiveFeatures,
  type FeatureCode,
  type ModuleKey,
  type PackageCreateInput,
  type PackageStatusInput,
  type PackageUpdateInput,
  type PlanCreateInput,
  type PlanStatusInput,
  type PlanUpdateInput,
  type TenantCreateInput,
  type TenantExtensionCreateInput,
  type TenantExtensionStatus,
  type TenantExtensionStatusInput,
  type TenantExtensionSummary,
  type TenantExtensionUpdateInput,
  type TenantFeaturesInput,
  type TenantHomeInput,
  type TenantListQuery,
  type TenantMenuSettingsInput,
  type TenantPackageInstallInput,
  type TenantPlanInput,
  type TenantStatusInput,
  type TenantUpdateInput,
  tenantSubdomainSchema,
} from '@mcc/shared';
import { problem } from '../../common/http-problem.js';
import { PrismaService } from '../../common/prisma.service.js';
import { RedisService } from '../../common/redis.service.js';
import { checkAbilities } from './ability.js';
import type {
  TenantDetailDto,
  TenantListItemDto,
  TenantListDto,
  TenantPlanChangeDto,
} from './dto/tenant.dto.js';
import type { PlanDto, PlanListDto } from './dto/plan.dto.js';
import type {
  TenantMenuSettingsDto,
  TenantMenuSettingsViewDto,
} from './dto/menu.dto.js';
import type {
  PackageDto,
  PackageListDto,
  TenantPackageInstallResultDto,
} from './dto/package.dto.js';

// 租户领域服务（design/租户.md §1、§3–§6）：
// tenants / plans / plan_features / tenant_features 四张全局表归本模块；
// 不读写业务表、不导入 auth（账号数与管理员账号由前端经 auth 公开接口组合）。

const FEATURE_CACHE_TTL_SECONDS = 60;
const featureCacheKey = (tenantId: string): string => `tenant:features:${tenantId}`;
const extensionCacheKey = (tenantId: string): string => `tenant:extensions:${tenantId}`;
const menuSettingsCacheKey = (tenantId: string): string => `tenant:menu-settings:${tenantId}`;
// 可登记为租户扩展的代码模块（design/租户.md §6.5；ADR-017）：
// 模块需在服务端与 web 两侧有真实实现与菜单落点，避免运营误建空扩展；
// 名称仅作运营标识，默认分组与排序用于登记时的默认值。
// availability 声明模块可用范围（design/租户.md §6.5）：
// - tenant：绑定单一租户，只能由运营在该租户下手工登记；
// - package：只属于某个行业包，唯一入口是安装行业包，手工登记一律拒绝；
// - pending：模块已完成但无签约租户，对任何租户的登记都返回 MODULE_NOT_AVAILABLE。
type ExtensionAvailability =
  | { scope: 'tenant'; tenantCode: string }
  | { scope: 'package'; packageKey: string }
  | { scope: 'pending' };

const EXTENSION_MODULES: Record<
  ModuleKey,
  {
    name: string;
    availability: ExtensionAvailability;
    // 能力契约（ADR-018）：声明本模块提供 / 需要的能力名，不写 moduleKey。
    provides?: readonly string[];
    requires?: readonly string[];
  }
> = {
  // 订单建单必须选客户，属于硬依赖；客户目录能力由 customer 模块提供。
  order: { name: '销售单', availability: { scope: 'tenant', tenantCode: 'TN-00001' }, requires: ['customer_directory'] },
  customer: { name: '客户档案', availability: { scope: 'tenant', tenantCode: 'TN-00001' }, provides: ['customer_directory'] },
  purchase: { name: '采购单', availability: { scope: 'tenant', tenantCode: 'TN-00001' } },
  supplier: { name: '供应商', availability: { scope: 'tenant', tenantCode: 'TN-00001' } },
  production: { name: '生产与库存', availability: { scope: 'tenant', tenantCode: 'TN-00001' } },
  finance: { name: '财务', availability: { scope: 'tenant', tenantCode: 'TN-00001' } },
  packaging: { name: '包装设计', availability: { scope: 'tenant', tenantCode: 'TN-00002' } },
  sawmill_workbench: { name: '经营工作台', availability: { scope: 'tenant', tenantCode: 'TN-00001' } },
  group_standard: { name: '团标管理', availability: { scope: 'tenant', tenantCode: 'TN-00003' } },
};
type ExtensionModuleKey = keyof typeof EXTENSION_MODULES;
const isExtensionModuleKey = (value: string): value is ExtensionModuleKey =>
  value in EXTENSION_MODULES;
// 手工登记只接受 tenant 作用域；package 作用域模块只能经「安装行业包」启用。
const isModuleAvailableForTenant = (
  availability: ExtensionAvailability,
  tenant: { code: string },
): boolean =>
  availability.scope === 'tenant' && availability.tenantCode === tenant.code;
// 包成员 = 代码注册表中 availability.packageKey 等于该包的模块，不落库、不可在运营页编辑。
const packageModuleKeys = (packageKey: string): ExtensionModuleKey[] =>
  (Object.keys(EXTENSION_MODULES) as ExtensionModuleKey[]).filter((key) => {
    const availability = EXTENSION_MODULES[key]!.availability;
    return availability.scope === 'package' && availability.packageKey === packageKey;
  });
// 能力契约校验（ADR-018）：本次启用集合的 requires 须被已启用模块或集合自身覆盖，
// 且不得与已启用模块重复占用同一能力位；当前仅订单声明依赖客户目录能力。
const assertAbilities = (
  activeModuleKeys: readonly string[],
  candidateModuleKeys: readonly string[],
): void => {
  const declarations = (Object.keys(EXTENSION_MODULES) as ExtensionModuleKey[]).map(
    (moduleKey) => ({
      moduleKey,
      provides: EXTENSION_MODULES[moduleKey]!.provides,
      requires: EXTENSION_MODULES[moduleKey]!.requires,
    }),
  );
  const { missing, conflicts } = checkAbilities(
    declarations,
    activeModuleKeys,
    candidateModuleKeys,
  );
  if (missing.length > 0) {
    throw problem(400, 'ABILITY_MISSING', `缺少能力依赖：${missing.join('、')}`);
  }
  if (conflicts.length > 0) {
    throw problem(409, 'ABILITY_CONFLICT', `能力位已有其他提供者：${conflicts.join('、')}`);
  }
};
// 自助注册固定套餐：迁移写入的标准版（design/租户.md §6.4），按固定 id 取，避免套餐改名失效。
const SELF_REGISTER_PLAN_ID = '00000000-0000-4000-8000-000000000001';

export interface TenantSummary {
  id: string;
  code: string;
  name: string;
  planId: string;
  status: 'active' | 'suspended';
  sessionEpoch: number;
  maxAccounts: number;
  homeMode: 'generic' | 'module';
  homeModuleKey: string | null;
  homeTabTitle: string;
}

type TenantRow = {
  id: string;
  code: string;
  name: string;
  planId: string;
  status: string;
  source: string;
  sessionEpoch: number;
  note: string;
  homeMode: string;
  homeModuleKey: string | null;
  homeTabTitle: string;
  createdAt: Date;
  plan: { id: string; name: string; maxAccounts: number };
};

// 接口层枚举用可读小写（与 status 同口径），数据库枚举保持 OPS / SELF_REGISTER。
const toSourceDto = (source: string): 'ops' | 'self_register' =>
  source === 'SELF_REGISTER' ? 'self_register' : 'ops';

type PlanRow = {
  id: string;
  name: string;
  maxAccounts: number;
  status: string;
  note: string;
  createdAt: Date;
  features: { featureCode: string }[];
  _count?: { tenants: number };
};

const isUniqueViolation = (error: unknown): boolean =>
  error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';

const toPlanDto = (row: PlanRow): PlanDto => ({
  id: row.id,
  name: row.name,
  maxAccounts: row.maxAccounts,
  status: row.status === 'ACTIVE' ? 'active' : 'inactive',
  featureCodes: row.features.map((item) => item.featureCode),
  note: row.note,
  tenantCount: row._count?.tenants ?? 0,
  createdAt: row.createdAt.toISOString(),
});

@Injectable()
export class TenantService {
  private readonly logger = new Logger(TenantService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
  ) {}

  // ── 公开接口（供 auth 与平台守卫使用，design/租户.md §5）─────────────

  async findByCode(code: string): Promise<TenantSummary | null> {
    const row = await this.prisma.client.tenant.findUnique({
      where: { code },
      include: { plan: { select: { maxAccounts: true } } },
    });
    return row ? this.toSummary(row) : null;
  }

  async findById(id: string): Promise<TenantSummary | null> {
    const row = await this.prisma.client.tenant.findUnique({
      where: { id },
      include: { plan: { select: { maxAccounts: true } } },
    });
    return row ? this.toSummary(row) : null;
  }

  /** 校验租户存在且启用（AuthGuard 每次请求消费；停用即时拒绝） */
  async assertActiveById(id: string): Promise<TenantSummary> {
    const tenant = await this.findById(id);
    if (!tenant) {
      throw problem(401, 'TOKEN_INVALID', '登录状态已失效，请重新登录');
    }
    if (tenant.status !== 'active') {
      throw problem(401, 'TENANT_SUSPENDED', '租户已停用，请联系平台运营');
    }
    return tenant;
  }

  async getQuota(tenantId: string): Promise<number> {
    const tenant = await this.findById(tenantId);
    if (!tenant) {
      throw problem(404, 'NOT_FOUND', '租户不存在');
    }
    return tenant.maxAccounts;
  }

  /** 有效功能 = 基础功能 ∪ 套餐功能 + 租户加购 − 租户关闭；带 60 秒短缓存 */
  async getEffectiveFeatures(tenantId: string): Promise<FeatureCode[]> {
    const key = featureCacheKey(tenantId);
    const cached = await this.redis.get(key);
    if (cached) {
      try {
        const parsed: unknown = JSON.parse(cached);
        if (Array.isArray(parsed)) {
          return parsed.filter(isFeatureCode);
        }
      } catch {
        // 缓存损坏按未命中处理
      }
    }

    const tenant = await this.prisma.client.tenant.findUnique({
      where: { id: tenantId },
      include: {
        plan: { include: { features: { select: { featureCode: true } } } },
        featureOverrides: { select: { featureCode: true, enabled: true } },
      },
    });
    if (!tenant) {
      return [...BASE_FEATURES];
    }
    const effective = resolveEffectiveFeatures(
      tenant.plan.features.map((item) => item.featureCode),
      tenant.featureOverrides,
    );
    await this.redis.set(key, JSON.stringify(effective), 'EX', FEATURE_CACHE_TTL_SECONDS);
    return effective;
  }

  async assertFeature(tenantId: string, featureCode: FeatureCode): Promise<void> {
    const features = await this.getEffectiveFeatures(tenantId);
    if (!features.includes(featureCode)) {
      throw problem(403, 'FEATURE_DISABLED', '当前套餐未开通该功能，请联系平台运营');
    }
  }

  // ── 租户扩展（design/租户.md §6.5）────────────────────────────────
  // 试点：订单扩展使用 module_key = order；不进入平台 FEATURE_CODES / 套餐。

  private toExtensionDto(row: {
    id: string;
    extensionCode: string;
    moduleKey: string;
    name: string;
    status: string;
    note: string;
  }): TenantExtensionSummary {
    const status: TenantExtensionStatus =
      row.status === 'DISABLED' ? 'disabled' : row.status === 'ARCHIVED' ? 'archived' : 'active';
    return {
      id: row.id,
      extensionCode: row.extensionCode,
      moduleKey: row.moduleKey,
      name: row.name,
      status,
      note: row.note,
    };
  }

  /** 当前租户启用的扩展；带 60 秒短缓存，变更即时失效 */
  async getActiveExtensions(tenantId: string): Promise<TenantExtensionSummary[]> {
    const key = extensionCacheKey(tenantId);
    const cached = await this.redis.get(key);
    if (cached) {
      try {
        const parsed: unknown = JSON.parse(cached);
        if (Array.isArray(parsed)) {
          return parsed as TenantExtensionSummary[];
        }
      } catch {
        // 缓存损坏按未命中处理
      }
    }

    const rows = await this.prisma.client.tenantFeatureDefinition.findMany({
      where: { tenantId, status: 'ACTIVE' },
      orderBy: [{ createdAt: 'asc' }, { name: 'asc' }],
    });
    const result = rows.map((row) => this.toExtensionDto(row));
    await this.redis.set(key, JSON.stringify(result), 'EX', FEATURE_CACHE_TTL_SECONDS);
    return result;
  }

  /** 模块闸门：当前租户是否存在启用中的 module_key 扩展 */
  async assertModule(tenantId: string, moduleKey: string): Promise<TenantExtensionSummary> {
    const extensions = await this.getActiveExtensions(tenantId);
    const found = extensions.find((item) => item.moduleKey === moduleKey);
    if (!found) {
      throw problem(403, 'FEATURE_DISABLED', '当前租户未开通该扩展模块，请联系平台运营');
    }
    return found;
  }

  /**
   * 客户端（登录 / 刷新）用的扩展清单：只含启用中的扩展，不再叠加菜单设置。
   * 菜单显隐与排序由 menuSettings 单独下发，前端用共享目录合并。
   */
  async getClientExtensions(tenantId: string): Promise<TenantExtensionSummary[]> {
    return this.getActiveExtensions(tenantId);
  }

  /** 运营视角：列出全部状态的扩展 */
  async listExtensions(tenantId: string): Promise<TenantExtensionSummary[]> {
    const rows = await this.prisma.client.tenantFeatureDefinition.findMany({
      where: { tenantId },
      orderBy: [{ createdAt: 'asc' }, { name: 'asc' }],
    });
    return rows.map((row) => this.toExtensionDto(row));
  }

  /** 登记弹窗的模块选项：只返回可用性匹配当前租户的注册表模块 */
  async listRegisterableModules(tenantId: string): Promise<
    Array<{ moduleKey: string; name: string }>
  > {
    const tenant = await this.findById(tenantId);
    if (!tenant) {
      throw problem(404, 'NOT_FOUND', '租户不存在');
    }
    return (Object.keys(EXTENSION_MODULES) as ExtensionModuleKey[])
      .filter((moduleKey) =>
        isModuleAvailableForTenant(EXTENSION_MODULES[moduleKey]!.availability, tenant),
      )
      .map((moduleKey) => ({
        moduleKey,
        name: EXTENSION_MODULES[moduleKey]!.name,
      }));
  }

  async createExtension(
    tenantId: string,
    input: TenantExtensionCreateInput,
  ): Promise<TenantExtensionSummary> {
    if (!isExtensionModuleKey(input.moduleKey)) {
      throw problem(400, 'UNSUPPORTED_MODULE', '不支持的扩展模块');
    }
    const moduleMeta = EXTENSION_MODULES[input.moduleKey]!;
    const tenant = await this.findById(tenantId);
    if (!tenant) {
      throw problem(404, 'NOT_FOUND', '租户不存在');
    }
    if (!isModuleAvailableForTenant(moduleMeta.availability, tenant)) {
      throw problem(400, 'MODULE_NOT_AVAILABLE', '该模块不适用于此租户');
    }
    const active = await this.prisma.client.tenantFeatureDefinition.findFirst({
      where: { tenantId, moduleKey: input.moduleKey, status: 'ACTIVE' },
      select: { id: true },
    });
    if (active) {
      throw problem(409, 'EXTENSION_MODULE_ACTIVE', '该模块已有启用中的扩展，请先停用');
    }
    const activeModules = await this.prisma.client.tenantFeatureDefinition.findMany({
      where: { tenantId, status: 'ACTIVE' },
      select: { moduleKey: true },
    });
    assertAbilities(
      activeModules.map((item) => item.moduleKey),
      [input.moduleKey],
    );
    try {
      const row = await this.prisma.client.tenantFeatureDefinition.create({
        data: {
          tenantId,
          extensionCode: input.extensionCode,
          moduleKey: input.moduleKey,
          name: input.name,
          note: input.note,
        },
      });
      await this.invalidateExtensionCache(tenantId);
      return this.toExtensionDto(row);
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw problem(409, 'EXTENSION_CODE_EXISTS', '扩展标识已存在');
      }
      throw error;
    }
  }

  async updateExtension(
    tenantId: string,
    extensionId: string,
    input: TenantExtensionUpdateInput,
  ): Promise<TenantExtensionSummary> {
    const existing = await this.prisma.client.tenantFeatureDefinition.findFirst({
      where: { id: extensionId, tenantId },
      select: { id: true },
    });
    if (!existing) {
      throw problem(404, 'NOT_FOUND', '扩展不存在');
    }
    const row = await this.prisma.client.tenantFeatureDefinition.update({
      where: { id: extensionId },
      data: {
        name: input.name,
        note: input.note,
      },
    });
    await this.invalidateExtensionCache(tenantId);
    return this.toExtensionDto(row);
  }

  async setExtensionStatus(
    tenantId: string,
    extensionId: string,
    input: TenantExtensionStatusInput,
  ): Promise<TenantExtensionSummary> {
    const existing = await this.prisma.client.tenantFeatureDefinition.findFirst({
      where: { id: extensionId, tenantId },
      select: { id: true, moduleKey: true },
    });
    if (!existing) {
      throw problem(404, 'NOT_FOUND', '扩展不存在');
    }
    if (input.status === 'active') {
      const active = await this.prisma.client.tenantFeatureDefinition.findFirst({
        where: {
          tenantId,
          moduleKey: existing.moduleKey,
          status: 'ACTIVE',
          id: { not: extensionId },
        },
        select: { id: true },
      });
      if (active) {
        throw problem(409, 'EXTENSION_MODULE_ACTIVE', '该模块已有启用中的扩展，请先停用');
      }
      const activeModules = await this.prisma.client.tenantFeatureDefinition.findMany({
        where: { tenantId, status: 'ACTIVE', id: { not: extensionId } },
        select: { moduleKey: true },
      });
      assertAbilities(
        activeModules.map((item) => item.moduleKey),
        [existing.moduleKey],
      );
    }
    const row = await this.prisma.client.tenantFeatureDefinition.update({
      where: { id: extensionId },
      data: { status: input.status.toUpperCase() as 'ACTIVE' | 'DISABLED' | 'ARCHIVED' },
    });
    // 停用 / 归档首页模块时同步回退通用首页，并清空自定义标签名（R-平台布局-005）
    if (input.status !== 'active') {
      await this.prisma.client.tenant.updateMany({
        where: { id: tenantId, homeMode: 'MODULE', homeModuleKey: existing.moduleKey },
        data: { homeMode: 'GENERIC', homeModuleKey: null, homeTabTitle: '' },
      });
    }
    await this.invalidateExtensionCache(tenantId);
    return this.toExtensionDto(row);
  }

  /** 设置租户首页模式（R-平台布局-005 / R-租户-005）：模块首页只接受启用中的模块 */
  async setHomeMode(tenantId: string, input: TenantHomeInput): Promise<TenantDetailDto> {
    const tenant = await this.prisma.client.tenant.findUnique({
      where: { id: tenantId },
      select: { id: true },
    });
    if (!tenant) {
      throw problem(404, 'NOT_FOUND', '租户不存在');
    }
    let moduleKey: string | null = null;
    if (input.mode === 'module') {
      moduleKey = input.moduleKey;
      if (!moduleKey || !isExtensionModuleKey(moduleKey)) {
        throw problem(400, 'UNSUPPORTED_MODULE', '不支持的扩展模块');
      }
      if (!homePathForModule(moduleKey)) {
        throw problem(400, 'HOME_UNSUPPORTED', '该模块没有可用的首页页面');
      }
      const active = await this.prisma.client.tenantFeatureDefinition.findFirst({
        where: { tenantId, moduleKey, status: 'ACTIVE' },
        select: { id: true },
      });
      if (!active) {
        throw problem(400, 'MODULE_NOT_ACTIVE', '该模块未启用，不能设为首页');
      }
    }
    await this.prisma.client.tenant.update({
      where: { id: tenantId },
      data: {
        homeMode: input.mode === 'module' ? 'MODULE' : 'GENERIC',
        homeModuleKey: moduleKey,
        homeTabTitle: input.homeTabTitle.trim(),
      },
    });
    return this.detailOf(tenantId);
  }

  /** 租户菜单覆盖项（分组 / 菜单项的排序与显隐），带 60 秒短缓存。 */
  async getMenuSettings(tenantId: string): Promise<TenantMenuSettingsDto> {
    const cacheKey = menuSettingsCacheKey(tenantId);
    const cached = await this.redis.get(cacheKey);
    if (cached) {
      try {
        return JSON.parse(cached) as TenantMenuSettingsDto;
      } catch {
        // 缓存损坏按未命中处理
      }
    }
    const rows = await this.prisma.client.tenantNavSetting.findMany({
      where: { tenantId },
      orderBy: [{ sort: 'asc' }, { nodeKey: 'asc' }],
    });
    const result: TenantMenuSettingsDto = {
      groups: rows
        .filter((row) => row.nodeKind === 'GROUP')
        .map((row) => ({ key: row.nodeKey, sort: row.sort, visible: row.visible })),
      items: rows
        .filter((row) => row.nodeKind === 'ITEM')
        .map((row) => ({ key: row.nodeKey, sort: row.sort, visible: row.visible })),
    };
    await this.redis.set(cacheKey, JSON.stringify(result), 'EX', FEATURE_CACHE_TTL_SECONDS);
    return result;
  }

  /** 运营菜单设置视图：目录 + 当前覆盖 + 模块启用状态。 */
  async getMenuSettingsView(tenantId: string): Promise<TenantMenuSettingsViewDto> {
    const [settings, extensions] = await Promise.all([
      this.getMenuSettings(tenantId),
      this.getActiveExtensions(tenantId),
    ]);
    const activeModules = new Set(extensions.map((item) => item.moduleKey));
    const extensionNames = new Map(extensions.map((item) => [item.moduleKey, item.name] as const));
    const groupSettings = new Map(settings.groups.map((item) => [item.key, item] as const));
    const itemSettings = new Map(settings.items.map((item) => [item.key, item] as const));

    return {
      groups: NAV_GROUPS.map((group) => {
        const groupSetting = groupSettings.get(group.key);
        return {
          key: group.key,
          label: group.label,
          defaultSort: group.defaultSort,
          sort: groupSetting?.sort ?? group.defaultSort,
          visible: groupSetting?.visible ?? true,
          items: NAV_ITEMS.filter((item) => item.groupKey === group.key).map((item) => {
            const itemSetting = itemSettings.get(item.key);
            const extensionName = extensionNames.get(item.moduleKey);
            return {
              key: item.key,
              title: item.useExtensionName && extensionName ? extensionName : item.title,
              moduleKey: item.moduleKey,
              moduleActive: activeModules.has(item.moduleKey),
              href: item.href,
              scope: item.scope,
              defaultSort: item.defaultSort,
              sort: itemSetting?.sort ?? item.defaultSort,
              visible: itemSetting?.visible ?? true,
            };
          }),
        };
      }),
    };
  }

  /** 全量覆盖菜单设置；key 必须存在于共享菜单目录。 */
  async putMenuSettings(
    tenantId: string,
    input: TenantMenuSettingsInput,
  ): Promise<TenantMenuSettingsDto> {
    const groupKeys = new Set(NAV_GROUPS.map((group) => group.key));
    const itemKeys = new Map(NAV_ITEMS.map((item) => [item.key, item] as const));
    const invalidGroup = input.groups.find((item) => !groupKeys.has(item.key));
    const invalidItem = input.items.find((item) => !itemKeys.has(item.key));
    const groupKeysInput = input.groups.map((item) => item.key);
    const itemKeysInput = input.items.map((item) => item.key);
    const duplicated =
      new Set(groupKeysInput).size !== groupKeysInput.length ||
      new Set(itemKeysInput).size !== itemKeysInput.length ||
      input.groups.some((item) => itemKeys.has(item.key)) ||
      input.items.some((item) => groupKeys.has(item.key));
    if (invalidGroup || invalidItem || duplicated) {
      throw problem(400, 'INVALID_MENU_NODE', '菜单节点不存在或重复');
    }

    await this.prisma.client.$transaction([
      this.prisma.client.tenantNavSetting.deleteMany({ where: { tenantId } }),
      this.prisma.client.tenantNavSetting.createMany({
        data: [
          ...input.groups.map((item) => ({
            tenantId,
            nodeKey: item.key,
            nodeKind: 'GROUP' as const,
            parentKey: null,
            sort: item.sort,
            visible: item.visible,
          })),
          ...input.items.map((item) => ({
            tenantId,
            nodeKey: item.key,
            nodeKind: 'ITEM' as const,
            parentKey: itemKeys.get(item.key)!.groupKey,
            sort: item.sort,
            visible: item.visible,
          })),
        ],
      }),
    ]);
    await this.invalidateMenuSettingsCache(tenantId);
    return this.getMenuSettings(tenantId);
  }

  private async invalidateExtensionCache(tenantId: string): Promise<void> {
    await this.redis.del(extensionCacheKey(tenantId));
  }

  private async invalidateMenuSettingsCache(tenantId: string): Promise<void> {
    await this.redis.del(menuSettingsCacheKey(tenantId));
  }

  // ── 行业包（design/租户.md §6.5）────────────────────────────────────
  // 包只存元数据（名称 / 状态 / 备注）；成员由代码注册表反推，运营页面只读；
  // 安装 = 在租户下为包内模块登记扩展记录，与手工登记同构，无包实例表。

  private toPackageDto(row: {
    id: string;
    packageKey: string;
    name: string;
    status: string;
    note: string;
    createdAt: Date;
  }): PackageDto {
    return {
      id: row.id,
      packageKey: row.packageKey,
      name: row.name,
      status: row.status === 'ACTIVE' ? 'active' : 'inactive',
      moduleKeys: packageModuleKeys(row.packageKey),
      note: row.note,
      createdAt: row.createdAt.toISOString(),
    };
  }

  async listPackages(): Promise<PackageListDto> {
    const [total, rows] = await Promise.all([
      this.prisma.client.industryPackage.count(),
      this.prisma.client.industryPackage.findMany({ orderBy: { createdAt: 'asc' } }),
    ]);
    return { total, items: rows.map((row) => this.toPackageDto(row)) };
  }

  /** 自助注册可选行业包：只下发启用且有成员模块的包（标识 + 名称） */
  async listRegistrationPackages(): Promise<Array<{ packageKey: string; name: string }>> {
    const rows = await this.prisma.client.industryPackage.findMany({
      where: { status: 'ACTIVE' },
      orderBy: { createdAt: 'asc' },
    });
    return rows
      .filter((row) => packageModuleKeys(row.packageKey).length > 0)
      .map((row) => ({ packageKey: row.packageKey, name: row.name }));
  }

  async createPackage(input: PackageCreateInput): Promise<PackageDto> {
    // 成员来自代码注册表：没有任何成员的包不可创建，避免运营建出空包
    if (packageModuleKeys(input.packageKey).length === 0) {
      throw problem(400, 'PACKAGE_EMPTY', '代码注册表中没有该包的成员模块，不能创建');
    }
    try {
      const row = await this.prisma.client.industryPackage.create({
        data: { packageKey: input.packageKey, name: input.name, note: input.note },
      });
      return this.toPackageDto(row);
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw problem(409, 'PACKAGE_KEY_EXISTS', '包标识已存在');
      }
      throw error;
    }
  }

  async updatePackage(id: string, input: PackageUpdateInput): Promise<PackageDto> {
    await this.requirePackage(id);
    const row = await this.prisma.client.industryPackage.update({
      where: { id },
      data: { name: input.name, note: input.note },
    });
    return this.toPackageDto(row);
  }

  // 停用只影响新安装；已安装的扩展保持原状（不做卸载，卸载复用「停用扩展」）。
  async setPackageStatus(id: string, input: PackageStatusInput): Promise<PackageDto> {
    await this.requirePackage(id);
    const row = await this.prisma.client.industryPackage.update({
      where: { id },
      data: { status: input.status === 'active' ? 'ACTIVE' : 'INACTIVE' },
    });
    return this.toPackageDto(row);
  }

  /** 安装行业包：事务内逐个登记扩展，已有启用中的同模块扩展跳过；结束后失效扩展缓存 */
  async installPackage(
    tenantId: string,
    input: TenantPackageInstallInput,
  ): Promise<TenantPackageInstallResultDto> {
    const pkg = await this.prisma.client.industryPackage.findUnique({
      where: { packageKey: input.packageKey },
    });
    if (!pkg) {
      throw problem(404, 'NOT_FOUND', '行业包不存在');
    }
    if (pkg.status !== 'ACTIVE') {
      throw problem(400, 'PACKAGE_INACTIVE', '行业包已停用，不能安装');
    }
    const tenant = await this.requireTenant(tenantId);
    const members = packageModuleKeys(pkg.packageKey);
    const selected = input.moduleKeys ?? members;
    const invalid = selected.find((key) => !members.includes(key as ExtensionModuleKey));
    if (invalid) {
      throw problem(400, 'MODULE_NOT_IN_PACKAGE', `模块 ${invalid} 不属于该行业包`);
    }
    // 整包能力校验先于落库：任意模块缺依赖或能力位冲突即拒绝，不产生半装状态
    const activeModules = await this.prisma.client.tenantFeatureDefinition.findMany({
      where: { tenantId, status: 'ACTIVE' },
      select: { moduleKey: true },
    });
    assertAbilities(
      activeModules.map((item) => item.moduleKey),
      selected,
    );

    const prefix = tenant.code.toLowerCase().replace(/[^a-z0-9]/g, '');
    const installed: string[] = [];
    const skipped: string[] = [];
    await this.prisma.client.$transaction(async (tx) => {
      for (const moduleKey of selected) {
        const meta = EXTENSION_MODULES[moduleKey as ExtensionModuleKey]!;
        const active = await tx.tenantFeatureDefinition.findFirst({
          where: { tenantId, moduleKey, status: 'ACTIVE' },
          select: { id: true },
        });
        if (active) {
          skipped.push(moduleKey);
          continue;
        }
        await tx.tenantFeatureDefinition.upsert({
          where: {
            tenantId_extensionCode: { tenantId, extensionCode: `${prefix}_${moduleKey}` },
          },
          update: {
            status: 'ACTIVE',
            moduleKey,
            name: meta.name,
          },
          create: {
            tenantId,
            extensionCode: `${prefix}_${moduleKey}`,
            moduleKey,
            name: meta.name,
            status: 'ACTIVE',
          },
        });
        installed.push(moduleKey);
      }
    });
    await this.invalidateExtensionCache(tenantId);
    return {
      packageKey: pkg.packageKey,
      installed,
      skipped,
      extensions: await this.listExtensions(tenantId),
    };
  }

  // ── 租户管理（/ops/tenants）────────────────────────────────────────

  async list(query: TenantListQuery): Promise<TenantListDto> {
    const where: Prisma.TenantWhereInput = {};
    if (query.code) {
      where.code = { contains: query.code, mode: 'insensitive' };
    }
    if (query.name) {
      where.name = { contains: query.name, mode: 'insensitive' };
    }
    if (query.status) {
      where.status = query.status === 'active' ? 'ACTIVE' : 'SUSPENDED';
    }
    if (query.planId) {
      where.planId = query.planId;
    }
    if (query.source) {
      where.source = query.source === 'self_register' ? 'SELF_REGISTER' : 'OPS';
    }

    const [total, rows] = await Promise.all([
      this.prisma.client.tenant.count({ where }),
      this.prisma.client.tenant.findMany({
        where,
        include: { plan: { select: { id: true, name: true, maxAccounts: true } } },
        orderBy: { createdAt: 'desc' },
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
    ]);

    return {
      total,
      items: rows.map((row): TenantListItemDto => ({
        id: row.id,
        code: row.code,
        name: row.name,
        planId: row.planId,
        planName: row.plan.name,
        status: row.status === 'ACTIVE' ? 'active' : 'suspended',
        source: toSourceDto(row.source),
        maxAccounts: row.plan.maxAccounts,
        note: row.note,
        createdAt: row.createdAt.toISOString(),
      })),
    };
  }

  async detail(id: string): Promise<TenantDetailDto> {
    return this.detailOf(id);
  }

  async create(input: TenantCreateInput): Promise<TenantDetailDto> {
    const plan = await this.prisma.client.plan.findUnique({ where: { id: input.planId } });
    if (!plan) {
      throw problem(400, 'PLAN_NOT_FOUND', '套餐不存在');
    }
    if (plan.status !== 'ACTIVE') {
      throw problem(400, 'PLAN_INACTIVE', '套餐已停用，不能用于开通租户');
    }

    const subdomain = await this.resolveCreateSubdomain(input.subdomain);
    const id = await this.insertTenant({
      name: input.name,
      planId: input.planId,
      note: input.note,
      source: 'OPS',
      subdomain,
    });
    return this.detailOf(id);
  }

  // 自助注册专用开通（design/租户.md §6.4）：套餐固定标准版、来源自助注册、状态启用。
  // 首管理员由 auth 在本租户作用域内创建；任一步失败由 auth 置停用，本方法不感知账号。
  async createSelfRegistered(name: string): Promise<TenantSummary> {
    const plan = await this.prisma.client.plan.findUnique({
      where: { id: SELF_REGISTER_PLAN_ID },
    });
    if (!plan || plan.status !== 'ACTIVE') {
      throw problem(503, 'REGISTRATION_UNAVAILABLE', '自助注册暂不可用，请联系平台运营');
    }
    const id = await this.insertTenant({
      name,
      planId: plan.id,
      note: '',
      source: 'SELF_REGISTER',
    });
    const tenant = await this.findById(id);
    if (!tenant) {
      throw problem(500, 'REGISTRATION_FAILED', '注册失败，请稍后重试');
    }
    return tenant;
  }

  async update(id: string, input: TenantUpdateInput): Promise<TenantDetailDto> {
    await this.requireTenant(id);
    await this.prisma.client.tenant.update({
      where: { id },
      data: { name: input.name, note: input.note },
    });
    return this.detailOf(id);
  }

  // 停用：epoch + 1，旧访问 / 刷新令牌立即失效；启用不重置 epoch，账号需重新登录。
  async setStatus(id: string, input: TenantStatusInput): Promise<TenantDetailDto> {
    const tenant = await this.requireTenant(id);
    const target = input.status === 'active' ? 'ACTIVE' : 'SUSPENDED';
    if (tenant.status !== target) {
      await this.prisma.client.tenant.update({
        where: { id },
        data:
          target === 'SUSPENDED'
            ? { status: 'SUSPENDED', sessionEpoch: { increment: 1 } }
            : { status: 'ACTIVE' },
      });
      await this.invalidateFeatureCache(id);
    }
    return this.detailOf(id);
  }

  async changePlan(id: string, input: TenantPlanInput): Promise<TenantPlanChangeDto> {
    await this.requireTenant(id);
    const plan = await this.prisma.client.plan.findUnique({ where: { id: input.planId } });
    if (!plan) {
      throw problem(400, 'PLAN_NOT_FOUND', '套餐不存在');
    }
    if (plan.status !== 'ACTIVE') {
      throw problem(400, 'PLAN_INACTIVE', '套餐已停用，不能切换');
    }

    const before = await this.getEffectiveFeatures(id);
    await this.prisma.client.tenant.update({ where: { id }, data: { planId: input.planId } });
    await this.invalidateFeatureCache(id);
    const after = await this.getEffectiveFeatures(id);
    const diff = diffFeatures(before, after);

    return {
      planId: plan.id,
      planName: plan.name,
      maxAccounts: plan.maxAccounts,
      effectiveFeatures: after,
      added: diff.added,
      removed: diff.removed,
    };
  }

  // 全量提交覆盖项：只存与套餐不同的偏差（normalizeOverrides），保存后失效缓存。
  async setFeatures(id: string, input: TenantFeaturesInput): Promise<TenantDetailDto> {
    const tenant = await this.requireTenant(id);
    const planFeatures = await this.prisma.client.planFeature.findMany({
      where: { planId: tenant.planId },
      select: { featureCode: true },
    });
    const normalized = normalizeOverrides(
      planFeatures.map((item) => item.featureCode),
      input.overrides,
    );

    await this.prisma.client.$transaction(async (tx) => {
      await tx.tenantFeature.deleteMany({ where: { tenantId: id } });
      if (normalized.length > 0) {
        await tx.tenantFeature.createMany({
          data: normalized.map((item) => ({
            tenantId: id,
            featureCode: item.featureCode,
            enabled: item.enabled,
          })),
        });
      }
    });

    await this.invalidateFeatureCache(id);
    return this.detailOf(id);
  }

  // ── 套餐管理（/ops/plans）──────────────────────────────────────────

  async listPlans(): Promise<PlanListDto> {
    const [total, rows] = await Promise.all([
      this.prisma.client.plan.count(),
      this.prisma.client.plan.findMany({
        include: {
          features: { select: { featureCode: true }, orderBy: { featureCode: 'asc' } },
          _count: { select: { tenants: true } },
        },
        orderBy: { createdAt: 'asc' },
      }),
    ]);
    return { total, items: rows.map(toPlanDto) };
  }

  async createPlan(input: PlanCreateInput): Promise<PlanDto> {
    try {
      const created = await this.prisma.client.$transaction(async (tx) => {
        const plan = await tx.plan.create({
          data: {
            name: input.name,
            maxAccounts: input.maxAccounts,
            note: input.note,
          },
        });
        if (input.featureCodes.length > 0) {
          await tx.planFeature.createMany({
            data: input.featureCodes.map((code) => ({ planId: plan.id, featureCode: code })),
          });
        }
        return plan;
      });
      return this.planDto(created.id);
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw problem(409, 'PLAN_NAME_TAKEN', '套餐名称已存在');
      }
      throw error;
    }
  }

  async updatePlan(id: string, input: PlanUpdateInput): Promise<PlanDto> {
    await this.requirePlan(id);
    try {
      await this.prisma.client.$transaction(async (tx) => {
        await tx.plan.update({
          where: { id },
          data: { name: input.name, maxAccounts: input.maxAccounts, note: input.note },
        });
        await tx.planFeature.deleteMany({ where: { planId: id } });
        if (input.featureCodes.length > 0) {
          await tx.planFeature.createMany({
            data: input.featureCodes.map((code) => ({ planId: id, featureCode: code })),
          });
        }
      });
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw problem(409, 'PLAN_NAME_TAKEN', '套餐名称已存在');
      }
      throw error;
    }

    // 套餐功能变化影响该套餐下全部租户的有效功能
    await this.invalidatePlanFeatureCache(id);
    return this.planDto(id);
  }

  async setPlanStatus(id: string, input: PlanStatusInput): Promise<PlanDto> {
    await this.requirePlan(id);
    await this.prisma.client.plan.update({
      where: { id },
      data: { status: input.status === 'active' ? 'ACTIVE' : 'INACTIVE' },
    });
    return this.planDto(id);
  }

  // ── 内部 ───────────────────────────────────────────────────────────

  // 编号生成：事务内取 TN- 前缀最大流水 + 1，唯一约束兜底并发冲突（design/租户.md §4）。
  // 运营开通与自助注册共用；source 只在此处按入口写入，创建后不可编辑。
  // 开通时的子域前缀（R-租户-006）：可选、需过格式 / 保留词 / 唯一性校验；创建后锁定。
  private async resolveCreateSubdomain(raw: string | null): Promise<string | null> {
    const value = (raw ?? '').trim();
    if (!value) {
      return null;
    }
    const parsed = tenantSubdomainSchema.safeParse(value);
    if (!parsed.success) {
      throw problem(
        400,
        'SUBDOMAIN_INVALID',
        parsed.error.issues[0]?.message ?? '子域前缀不合法',
      );
    }
    const conflict = await this.prisma.client.tenant.findFirst({
      where: { subdomain: { equals: parsed.data, mode: 'insensitive' } },
      select: { id: true },
    });
    if (conflict) {
      throw problem(409, 'SUBDOMAIN_TAKEN', '该子域前缀已被占用');
    }
    return parsed.data;
  }

  private async insertTenant(input: {
    name: string;
    planId: string;
    note: string;
    source: 'OPS' | 'SELF_REGISTER';
    subdomain?: string | null;
  }): Promise<string> {
    const maxAttempts = 3;
    for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
      try {
        const created = await this.prisma.client.$transaction(async (tx) => {
          // 按数字后缀取最大值：字符串排序在 TN-99999 → TN-100000 时会退化，
          // 导致每次生成同一个已存在编号而永久冲突。
          // 只统计业务段（TN-00001–TN-90000）；TN-90001+ 是自动化测试夹具段，不参与业务编号生成。
          const [latest] = await tx.$queryRaw<Array<{ max: number | null }>>`
            SELECT MAX(CAST(SUBSTRING("code" FROM 4) AS INTEGER)) AS "max"
            FROM "tenants"
            WHERE "code" ~ '^TN-[0-9]+$'
              AND CAST(SUBSTRING("code" FROM 4) AS INTEGER) < 90001
          `;
          const nextNumber = Number(latest?.max ?? 0) + 1;
          if (nextNumber >= 90001) {
            throw problem(409, 'TENANT_CODE_EXHAUSTED', '业务租户编号已用尽');
          }
          return tx.tenant.create({
            data: {
              code: `TN-${String(nextNumber).padStart(5, '0')}`,
              name: input.name,
              planId: input.planId,
              note: input.note,
              source: input.source,
              subdomain: input.subdomain ?? null,
            },
          });
        });
        return created.id;
      } catch (error) {
        if (isUniqueViolation(error)) {
          if (attempt < maxAttempts - 1) {
            continue;
          }
          throw problem(409, 'TENANT_CODE_CONFLICT', '租户编号生成冲突，请重试');
        }
        throw error;
      }
    }
    throw problem(409, 'TENANT_CODE_CONFLICT', '租户编号生成冲突，请重试');
  }

  private toSummary(row: {
    id: string;
    code: string;
    name: string;
    planId: string;
    status: string;
    sessionEpoch: number;
    homeMode: string;
    homeModuleKey: string | null;
    homeTabTitle: string;
    plan: { maxAccounts: number };
  }): TenantSummary {
    return {
      id: row.id,
      code: row.code,
      name: row.name,
      planId: row.planId,
      status: row.status === 'ACTIVE' ? 'active' : 'suspended',
      sessionEpoch: row.sessionEpoch,
      maxAccounts: row.plan.maxAccounts,
      homeMode: row.homeMode === 'MODULE' ? 'module' : 'generic',
      homeModuleKey: row.homeModuleKey,
      homeTabTitle: row.homeTabTitle,
    };
  }

  private async requireTenant(id: string): Promise<TenantRow> {
    const row = await this.prisma.client.tenant.findUnique({
      where: { id },
      include: { plan: { select: { id: true, name: true, maxAccounts: true } } },
    });
    if (!row) {
      throw problem(404, 'NOT_FOUND', '租户不存在');
    }
    return row;
  }

  private async requirePlan(id: string): Promise<{ id: string }> {
    const plan = await this.prisma.client.plan.findUnique({ where: { id }, select: { id: true } });
    if (!plan) {
      throw problem(404, 'NOT_FOUND', '套餐不存在');
    }
    return plan;
  }

  private async requirePackage(id: string): Promise<{ id: string }> {
    const pkg = await this.prisma.client.industryPackage.findUnique({
      where: { id },
      select: { id: true },
    });
    if (!pkg) {
      throw problem(404, 'NOT_FOUND', '行业包不存在');
    }
    return pkg;
  }

  private async detailOf(id: string): Promise<TenantDetailDto> {
    const row = await this.prisma.client.tenant.findUnique({
      where: { id },
      include: {
        plan: { include: { features: { select: { featureCode: true } } } },
        featureOverrides: { orderBy: { featureCode: 'asc' } },
      },
    });
    if (!row) {
      throw problem(404, 'NOT_FOUND', '租户不存在');
    }
    const overrides = row.featureOverrides.map((item) => ({
      featureCode: item.featureCode,
      enabled: item.enabled,
    }));
    return {
      id: row.id,
      code: row.code,
      name: row.name,
      subdomain: row.subdomain,
      planId: row.planId,
      planName: row.plan.name,
      status: row.status === 'ACTIVE' ? 'active' : 'suspended',
      source: toSourceDto(row.source),
      maxAccounts: row.plan.maxAccounts,
      note: row.note,
      createdAt: row.createdAt.toISOString(),
      effectiveFeatures: resolveEffectiveFeatures(
        row.plan.features.map((item) => item.featureCode),
        overrides,
      ),
      overrides,
      homeMode: row.homeMode === 'MODULE' ? 'module' : 'generic',
      homeModuleKey: row.homeModuleKey,
      homeTabTitle: row.homeTabTitle,
    };
  }

  private async planDto(id: string): Promise<PlanDto> {
    const row = await this.prisma.client.plan.findUnique({
      where: { id },
      include: {
        features: { select: { featureCode: true }, orderBy: { featureCode: 'asc' } },
        _count: { select: { tenants: true } },
      },
    });
    if (!row) {
      throw problem(404, 'NOT_FOUND', '套餐不存在');
    }
    return toPlanDto(row);
  }

  private async invalidateFeatureCache(tenantId: string): Promise<void> {
    try {
      await this.redis.del(featureCacheKey(tenantId));
    } catch (error) {
      // 缓存失效失败由 TTL 兜底，不影响主流程
      this.logger.warn(
        `租户功能缓存失效失败 ${tenantId}：${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  private async invalidatePlanFeatureCache(planId: string): Promise<void> {
    const tenants = await this.prisma.client.tenant.findMany({
      where: { planId },
      select: { id: true },
    });
    if (tenants.length === 0) {
      return;
    }
    try {
      await this.redis.del(...tenants.map((tenant) => featureCacheKey(tenant.id)));
    } catch (error) {
      this.logger.warn(
        `套餐功能缓存失效失败 ${planId}：${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }
}
