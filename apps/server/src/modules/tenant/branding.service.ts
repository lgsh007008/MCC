import { Injectable, Logger, type OnModuleInit } from '@nestjs/common';
import { mkdir, writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { join, resolve } from 'node:path';
import sharp from 'sharp';
import { Prisma } from '@mcc/db';
import {
  RESERVED_SUBDOMAINS,
  tenantBrandingUpdateSchema,
  tenantSubdomainSchema,
  type BrandingRightPanelModeValue,
  type PublicTenantBranding,
  type TenantBrandingUpdateInput,
  type TenantBrandingView,
} from '@mcc/shared';
import { problem } from '../../common/http-problem.js';
import { PrismaService } from '../../common/prisma.service.js';
import { RedisService } from '../../common/redis.service.js';

// 租户子域与品牌（R-租户-006 / ADR-019）：内核能力，不进扩展 / 行业包 / 套餐。
// - 租户只存子域前缀；完整地址由部署配置 TENANT_BASE_DOMAIN 拼出；
// - Host 只用于登录前的品牌渲染与登录边界，业务接口仍只认令牌中的租户；
// - 公开接口只返回展示字段，不泄露租户编号、套餐、扩展等内部信息。

const BRANDING_CACHE_TTL_SECONDS = 60;
const brandingCacheKey = (subdomain: string): string =>
  `tenant:branding:${subdomain.toLowerCase()}`;

// 基域只接受合法域名（可含子域层级），不能是 IP；本地用 lvh.me，测试用独立域名。
const DOMAIN_PATTERN = /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}$/;
const IPV4_PATTERN = /^\d{1,3}(?:\.\d{1,3}){3}$/;

type BrandingRow = {
  displayName: string;
  logoPath: string | null;
  loginTitle: string;
  loginSubtitle: string;
  rightPanelMode: string;
  rightPanelImagePath: string | null;
  featureBullets: Prisma.JsonValue;
  footerText: string;
  supportPhone: string;
  supportEmail: string;
  browserTitle: string;
  showJoinEntry: boolean;
};

export interface ResolvedTenantHost {
  tenantId: string;
  subdomain: string;
}

export interface UploadedBrandingAsset {
  buffer: Buffer;
  size: number;
  mimetype?: string;
  originalname?: string;
}

export type BrandingAssetKind = 'logo' | 'right-panel';

const LOGO_MAX_BYTES = 256 * 1024;
const PANEL_MAX_BYTES = 5 * 1024 * 1024;
const PANEL_MIN_WIDTH = 1200;
// 比例 / 方形判定容差 2%：容忍常规裁切与压缩误差，同时拦住明显不合规的图
const ASPECT_TOLERANCE = 0.02;
const ALLOWED_PANEL_RATIOS = [
  { label: '16:9', value: 16 / 9 },
  { label: '4:3', value: 4 / 3 },
] as const;

const isSquare = (width: number, height: number): boolean =>
  Math.abs(width - height) / Math.max(width, height) <= ASPECT_TOLERANCE;

const matchPanelRatio = (width: number, height: number): boolean =>
  ALLOWED_PANEL_RATIOS.some(
    (ratio) => Math.abs(width / height - ratio.value) / ratio.value <= ASPECT_TOLERANCE,
  );

const toRightPanelMode = (value: string): BrandingRightPanelModeValue =>
  value === 'IMAGE' ? 'image' : value === 'HIDDEN' ? 'hidden' : 'neutral';

const toRightPanelDb = (value: BrandingRightPanelModeValue): 'NEUTRAL' | 'IMAGE' | 'HIDDEN' =>
  value === 'image' ? 'IMAGE' : value === 'hidden' ? 'HIDDEN' : 'NEUTRAL';

// feature_bullets 存 JSON 字符串数组；脏数据按空数组回退，避免公开接口 500。
const readBullets = (value: Prisma.JsonValue): string[] =>
  Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];

const normalizeHost = (host: string | undefined): string | null => {
  const raw = (host ?? '').trim().toLowerCase();
  if (!raw) {
    return null;
  }
  // IPv6（[::1]）与带端口的 Host 统一去掉端口；IPv6 视为非法（基域 / 子域均不接受）
  if (raw.startsWith('[')) {
    return null;
  }
  const withoutPort = raw.split(':')[0] ?? '';
  return withoutPort || null;
};

@Injectable()
export class TenantBrandingService implements OnModuleInit {
  private readonly logger = new Logger(TenantBrandingService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
  ) {}

  // 基域是部署配置（ADR-019）：非空但不是合法域名（含 IP）时启动即失败，
  // 不再静默关闭子域能力，避免线上出现「配了域名却全部回退主站」的隐性故障。
  onModuleInit(): void {
    const raw = (process.env.TENANT_BASE_DOMAIN ?? '').trim();
    if (raw && !this.baseDomain()) {
      throw new Error(`TENANT_BASE_DOMAIN 配置非法（必须是域名，不能是 IP）：${raw}`);
    }
  }

  // ── 运营配置（/ops/tenants/:id/branding）───────────────────────────

  async getBranding(tenantId: string): Promise<TenantBrandingView> {
    const row = await this.prisma.client.tenant.findUnique({
      where: { id: tenantId },
      include: { branding: true },
    });
    if (!row) {
      throw problem(404, 'NOT_FOUND', '租户不存在');
    }
    return this.toView(row.name, row.subdomain, row.branding);
  }

  async updateBranding(
    tenantId: string,
    input: TenantBrandingUpdateInput,
  ): Promise<TenantBrandingView> {
    // schema 已在管道内校验；这里只在内部调用时兜底
    const parsed = tenantBrandingUpdateSchema.parse(input);
    const tenant = await this.prisma.client.tenant.findUnique({
      where: { id: tenantId },
      select: { id: true, subdomain: true },
    });
    if (!tenant) {
      throw problem(404, 'NOT_FOUND', '租户不存在');
    }

    const nextSubdomain = await this.resolveSubdomain(tenantId, parsed.subdomain, tenant.subdomain);
    const data = {
      displayName: parsed.displayName,
      logoPath: parsed.logoPath,
      loginTitle: parsed.loginTitle || '登录',
      loginSubtitle: parsed.loginSubtitle,
      rightPanelMode: toRightPanelDb(parsed.rightPanelMode),
      rightPanelImagePath: parsed.rightPanelImagePath,
      featureBullets: parsed.featureBullets,
      footerText: parsed.footerText,
      supportPhone: parsed.supportPhone,
      supportEmail: parsed.supportEmail,
      browserTitle: parsed.browserTitle,
      showJoinEntry: parsed.showJoinEntry,
    };

    try {
      await this.prisma.client.$transaction(async (tx) => {
        await tx.tenant.update({
          where: { id: tenantId },
          data: { subdomain: nextSubdomain },
        });
        await tx.tenantBranding.upsert({
          where: { tenantId },
          update: data,
          create: { tenantId, ...data },
        });
      });
    } catch (error) {
      // 并发下同一前缀被抢占：唯一约束兜底
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw problem(409, 'SUBDOMAIN_TAKEN', '该子域前缀已被占用');
      }
      throw error;
    }

    await this.invalidateBrandingCache(tenant.subdomain);
    await this.invalidateBrandingCache(nextSubdomain);
    return this.getBranding(tenantId);
  }

  async checkSubdomain(raw: string): Promise<{
    subdomain: string;
    available: boolean;
    reason?: string;
  }> {
    const value = (raw ?? '').trim();
    const parsed = tenantSubdomainSchema.safeParse(value);
    if (!parsed.success) {
      return {
        subdomain: value,
        available: false,
        reason: parsed.error.issues[0]?.message ?? '子域前缀不合法',
      };
    }
    const conflict = await this.prisma.client.tenant.findFirst({
      where: { subdomain: { equals: parsed.data, mode: 'insensitive' } },
      select: { id: true },
    });
    return conflict
      ? { subdomain: parsed.data, available: false, reason: '该前缀已被占用' }
      : { subdomain: parsed.data, available: true };
  }

  // ── 公开品牌（GET /public/tenant-branding，@Public）────────────────

  async uploadAsset(
    tenantId: string,
    kind: BrandingAssetKind,
    file: UploadedBrandingAsset | undefined,
  ): Promise<{ path: string; kind: BrandingAssetKind }> {
    if (kind !== 'logo' && kind !== 'right-panel') {
      throw problem(400, 'ASSET_KIND_INVALID', '图片类型必须是 logo 或 right-panel');
    }
    if (!file?.buffer?.length) {
      throw problem(400, 'ASSET_REQUIRED', '请选择要上传的图片');
    }
    const tenant = await this.prisma.client.tenant.findUnique({
      where: { id: tenantId },
      select: { id: true },
    });
    if (!tenant) {
      throw problem(404, 'NOT_FOUND', '租户不存在');
    }

    // 先按上传字节数拦截，避免解码超大文件
    if (kind === 'logo' && file.size > LOGO_MAX_BYTES) {
      throw problem(400, 'ASSET_TOO_LARGE', 'Logo 不能超过 256KB');
    }
    if (kind === 'right-panel' && file.size > PANEL_MAX_BYTES) {
      throw problem(400, 'ASSET_TOO_LARGE', '右栏图片不能超过 5MB');
    }

    const meta = await this.readImageMeta(file.buffer);
    let output: Buffer;
    let ext: string;

    if (kind === 'logo') {
      if (meta.format !== 'png') {
        throw problem(400, 'ASSET_TYPE_INVALID', 'Logo 只支持 PNG');
      }
      if (!isSquare(meta.width, meta.height)) {
        throw problem(400, 'ASSET_ASPECT_INVALID', 'Logo 必须为方形图片（宽高相等）');
      }
      output = await sharp(file.buffer).rotate().png({ compressionLevel: 9 }).toBuffer();
      ext = 'png';
    } else {
      if (meta.format !== 'png' && meta.format !== 'jpeg' && meta.format !== 'webp') {
        throw problem(400, 'ASSET_TYPE_INVALID', '右栏图片只支持 JPG / PNG / WebP');
      }
      if (meta.width < PANEL_MIN_WIDTH) {
        throw problem(400, 'ASSET_WIDTH_TOO_SMALL', `右栏图片宽度不能小于 ${PANEL_MIN_WIDTH}px`);
      }
      if (!matchPanelRatio(meta.width, meta.height)) {
        throw problem(400, 'ASSET_ASPECT_INVALID', '右栏图片只支持 16:9 或 4:3 比例');
      }
      const pipeline = sharp(file.buffer).rotate();
      output =
        meta.format === 'png'
          ? await pipeline.png({ compressionLevel: 9 }).toBuffer()
          : meta.format === 'webp'
            ? await pipeline.webp({ quality: 86 }).toBuffer()
            : await pipeline.jpeg({ quality: 86, mozjpeg: true }).toBuffer();
      ext = meta.format === 'jpeg' ? 'jpg' : meta.format;
    }

    // 重新编码后仍须满足大小上限（原图压缩率极低时体积可能反弹）
    const limit = kind === 'logo' ? LOGO_MAX_BYTES : PANEL_MAX_BYTES;
    if (output.length > limit) {
      throw problem(
        400,
        'ASSET_TOO_LARGE',
        kind === 'logo' ? 'Logo 不能超过 256KB' : '右栏图片不能超过 5MB',
      );
    }

    const root = resolve(process.env.UPLOAD_DIR ?? 'uploads');
    const dir = join(root, 'tenant-branding', tenantId);
    await mkdir(dir, { recursive: true });
    const filename = `${randomUUID()}.${ext}`;
    await writeFile(join(dir, filename), output);
    return {
      path: `/uploads/tenant-branding/${tenantId}/${filename}`,
      kind,
    };
  }

  /** 读取图片真实元数据；非图片或无法解析统一报类型错误（不信任客户端声明的 MIME）。 */
  private async readImageMeta(
    buffer: Buffer,
  ): Promise<{ width: number; height: number; format: string }> {
    try {
      const meta = await sharp(buffer, { limitInputPixels: 100_000_000 }).metadata();
      if (!meta.format || !meta.width || !meta.height) {
        throw new Error('缺少图片元数据');
      }
      return { width: meta.width, height: meta.height, format: meta.format };
    } catch {
      throw problem(400, 'ASSET_TYPE_INVALID', '图片无法解析，请上传有效的图片文件');
    }
  }

  async getPublicBranding(host: string | undefined): Promise<PublicTenantBranding> {
    const resolved = await this.resolveTenantByHost(host);
    if (!resolved) {
      throw problem(404, 'NOT_FOUND', '该企业不存在或已停用');
    }

    const cacheKey = brandingCacheKey(resolved.subdomain);
    const cached = await this.redis.get(cacheKey).catch(() => null);
    if (cached) {
      try {
        const parsed: unknown = JSON.parse(cached);
        if (isPublicBranding(parsed)) {
          return parsed;
        }
      } catch {
        // 缓存损坏按未命中处理
      }
    }

    const row = await this.prisma.client.tenant.findUnique({
      where: { id: resolved.tenantId },
      include: { branding: true },
    });
    if (!row || row.status !== 'ACTIVE' || !row.subdomain) {
      throw problem(404, 'NOT_FOUND', '该企业不存在或已停用');
    }
    const view = this.toPublicView(row.name, row.subdomain, row.branding);
    await this.redis
      .set(cacheKey, JSON.stringify(view), 'EX', BRANDING_CACHE_TTL_SECONDS)
      .catch(() => undefined);
    return view;
  }

  /** 供邀请加入上下文按租户 id 取公开品牌（R-账号与权限-007） */
  async getPublicBrandingById(tenantId: string): Promise<PublicTenantBranding> {
    const row = await this.prisma.client.tenant.findUnique({
      where: { id: tenantId },
      include: { branding: true },
    });
    if (!row) {
      throw problem(404, 'NOT_FOUND', '该企业不存在或已停用');
    }
    return this.toPublicView(row.name, row.subdomain ?? '', row.branding);
  }

  // ── Host 解析（登录边界与公开品牌共用）────────────────────────────

  /**
   * 解析 Host 为 `<subdomain>.<TENANT_BASE_DOMAIN>` 的子域前缀。
   * 基域为空 / 非法、Host 不是子域、多级前缀均返回 null；不信任 X-Forwarded-Host。
   */
  extractSubdomain(host: string | undefined): string | null {
    const base = this.baseDomain();
    if (!base) {
      return null;
    }
    const normalized = normalizeHost(host);
    if (!normalized || !normalized.endsWith(`.${base}`)) {
      return null;
    }
    const prefix = normalized.slice(0, -(base.length + 1));
    if (!prefix || prefix.includes('.')) {
      return null;
    }
    // 主站 / 运营 / 接口等保留前缀属于平台自身，不能当作租户子域
    if (RESERVED_SUBDOMAINS.includes(prefix as (typeof RESERVED_SUBDOMAINS)[number])) {
      return null;
    }
    return prefix;
  }

  /** 按 Host 定位启用中的租户；未知 / 停用 / 非子域统一返回 null（不区分原因）。 */
  async resolveTenantByHost(host: string | undefined): Promise<ResolvedTenantHost | null> {
    const prefix = this.extractSubdomain(host);
    if (!prefix) {
      return null;
    }
    const row = await this.prisma.client.tenant.findFirst({
      where: { subdomain: { equals: prefix, mode: 'insensitive' } },
      select: { id: true, subdomain: true, status: true },
    });
    if (!row || row.status !== 'ACTIVE' || !row.subdomain) {
      return null;
    }
    return { tenantId: row.id, subdomain: row.subdomain };
  }

  /** 供登录页判断当前 Host 是否为租户子域，以及该子域是否对应启用中的租户。
   *  主站 / 未配置基域返回 { isTenantHost:false }；未知 / 停用子域返回 isTenantHost:true + tenantActive:false。 */
  async getHostContext(
    host: string | undefined,
  ): Promise<{ isTenantHost: boolean; tenantActive: boolean; mainSiteUrl: string | null }> {
    const mainSiteUrl = this.mainSiteUrl();
    const prefix = this.extractSubdomain(host);
    if (!prefix) {
      return { isTenantHost: false, tenantActive: false, mainSiteUrl };
    }
    const row = await this.prisma.client.tenant.findFirst({
      where: { subdomain: { equals: prefix, mode: 'insensitive' } },
      select: { status: true },
    });
    return { isTenantHost: true, tenantActive: row?.status === 'ACTIVE', mainSiteUrl };
  }

  /** 主站地址：优先 TENANT_PUBLIC_BASE_URL（含协议 / 端口），否则按基域拼 https。 */
  private mainSiteUrl(): string | null {
    const publicBase = (process.env.TENANT_PUBLIC_BASE_URL ?? '').trim();
    if (publicBase) {
      try {
        return new URL(publicBase).origin;
      } catch {
        return null;
      }
    }
    const base = this.baseDomain();
    return base ? `https://${base}` : null;
  }

  /** 部署基域（已校验）；为空或非法时子域能力整体关闭。 */
  baseDomain(): string | null {
    const raw = (process.env.TENANT_BASE_DOMAIN ?? '').trim().toLowerCase();
    if (!raw) {
      return null;
    }
    const candidate = raw.replace(/^\.+/, '').replace(/\.+$/, '');
    if (!candidate || IPV4_PATTERN.test(candidate) || !DOMAIN_PATTERN.test(candidate)) {
      return null;
    }
    return candidate;
  }

  /** 拼出租户完整源站；基域或子域为空时返回 null（不生成坏链接）。
   *  TENANT_PUBLIC_BASE_URL 用于本地 / 测试指定协议与端口（如 http://lvh.me:3000）；
   *  未配置时按生产默认 https://<subdomain>.<基域> 拼。 */
  buildTenantOrigin(subdomain: string | null | undefined): string | null {
    const base = this.baseDomain();
    if (!base || !subdomain) {
      return null;
    }
    const publicBase = (process.env.TENANT_PUBLIC_BASE_URL ?? '').trim();
    if (publicBase) {
      try {
        const url = new URL(publicBase);
        url.hostname = `${subdomain}.${url.hostname}`;
        return url.origin;
      } catch {
        return null;
      }
    }
    return `https://${subdomain}.${base}`;
  }

  // ── 内部 ───────────────────────────────────────────────────────────

  private async resolveSubdomain(
    tenantId: string,
    raw: string | null,
    currentSubdomain: string | null,
  ): Promise<string | null> {
    const value = (raw ?? '').trim();
    // 子域前缀创建后锁定（R-租户-006）：已设置时只允许原值提交，不支持清空或改前缀。
    if (currentSubdomain) {
      if (value !== currentSubdomain) {
        throw problem(400, 'SUBDOMAIN_LOCKED', '子域前缀创建后不可修改');
      }
      return currentSubdomain;
    }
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
      where: {
        subdomain: { equals: parsed.data, mode: 'insensitive' },
        id: { not: tenantId },
      },
      select: { id: true },
    });
    if (conflict) {
      throw problem(409, 'SUBDOMAIN_TAKEN', '该子域前缀已被占用');
    }
    return parsed.data;
  }

  private toView(
    tenantName: string,
    subdomain: string | null,
    branding: BrandingRow | null,
  ): TenantBrandingView {
    const displayName = branding?.displayName.trim() || tenantName;
    return {
      subdomain,
      displayName,
      logoPath: branding?.logoPath ?? null,
      loginTitle: branding?.loginTitle.trim() || '登录',
      loginSubtitle: branding?.loginSubtitle.trim() || displayName,
      rightPanelMode: branding ? toRightPanelMode(branding.rightPanelMode) : 'neutral',
      rightPanelImagePath: branding?.rightPanelImagePath ?? null,
      featureBullets: branding ? readBullets(branding.featureBullets) : [],
      footerText: branding?.footerText ?? '',
      supportPhone: branding?.supportPhone ?? '',
      supportEmail: branding?.supportEmail ?? '',
      browserTitle: branding?.browserTitle.trim() || displayName,
      showJoinEntry: branding?.showJoinEntry ?? false,
    };
  }

  // 公开视图直接返回库里的路径 / URL；文件由上传接口写入 UPLOAD_DIR 并经 /uploads/* 访问。
  private toPublicView(
    tenantName: string,
    subdomain: string,
    branding: BrandingRow | null,
  ): PublicTenantBranding {
    const view = this.toView(tenantName, subdomain, branding);
    return {
      subdomain,
      displayName: view.displayName,
      logoUrl: view.logoPath,
      loginTitle: view.loginTitle,
      loginSubtitle: view.loginSubtitle,
      rightPanelMode: view.rightPanelMode,
      rightPanelImageUrl: view.rightPanelImagePath,
      featureBullets: view.featureBullets,
      footerText: view.footerText,
      supportPhone: view.supportPhone,
      supportEmail: view.supportEmail,
      browserTitle: view.browserTitle,
      showJoinEntry: view.showJoinEntry,
    };
  }

  private async invalidateBrandingCache(subdomain: string | null): Promise<void> {
    if (!subdomain) {
      return;
    }
    try {
      await this.redis.del(brandingCacheKey(subdomain));
    } catch (error) {
      // 缓存失效失败由 TTL 兜底，不影响主流程
      this.logger.warn(
        `租户品牌缓存失效失败 ${subdomain}：${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }
  }
}

const isPublicBranding = (value: unknown): value is PublicTenantBranding =>
  typeof value === 'object' &&
  value !== null &&
  typeof (value as { displayName?: unknown }).displayName === 'string' &&
  typeof (value as { subdomain?: unknown }).subdomain === 'string';
