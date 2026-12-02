import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { TENANT_THEME_KEYS } from '@mcc/shared';

// 租户子域与品牌契约（R-租户-006 / ADR-019）：
// 由装饰器生成 OpenAPI（ADR-006）；运行时校验以 @mcc/shared 的 tenantBrandingUpdateSchema 为准。

export class TenantBrandingDto {
  @ApiProperty({
    type: String,
    nullable: true,
    description: '子域前缀（只存前缀，完整地址由平台基域拼出）；空表示未启用子域',
  })
  subdomain!: string | null;

  @ApiProperty({ type: String, description: '企业显示名；默认取租户名称' })
  displayName!: string;

  @ApiProperty({ type: String, nullable: true, description: 'Logo 路径（未配置为空）' })
  logoPath!: string | null;

  @ApiProperty({ type: String, description: '登录标题；默认「登录」' })
  loginTitle!: string;

  @ApiProperty({ type: String, description: '登录副标题；默认企业显示名' })
  loginSubtitle!: string;

  @ApiProperty({
    type: String,
    enum: ['neutral', 'image', 'hidden'],
    description: '右栏策略：中性品牌 / 自定义图片 / 隐藏',
  })
  rightPanelMode!: string;

  @ApiProperty({ type: String, nullable: true, description: '右栏图片路径（自定义图片时使用）' })
  rightPanelImagePath!: string | null;

  @ApiProperty({ type: [String], description: '登录页说明（0–3 条）' })
  featureBullets!: string[];

  @ApiProperty({ type: String, description: '页脚版权文本；默认空' })
  footerText!: string;

  @ApiProperty({ type: String, description: '客服电话' })
  supportPhone!: string;

  @ApiProperty({ type: String, description: '客服邮箱' })
  supportEmail!: string;

  @ApiProperty({ type: String, description: '浏览器标题；默认企业显示名' })
  browserTitle!: string;

  @ApiProperty({ type: Boolean, description: '加入企业入口显隐（只控制登录页按钮）' })
  showJoinEntry!: boolean;

  @ApiProperty({
    type: String,
    enum: [...TENANT_THEME_KEYS],
    description: '主题色板标识（只存 key，取值见 packages/tokens）',
  })
  themePalette!: string;
}

export class TenantBrandingUpdateBodyDto {
  @ApiPropertyOptional({
    type: String,
    nullable: true,
    description: '子域前缀：3–20 位小写字母 / 数字 / 连字符；空表示关闭子域',
  })
  subdomain?: string | null;

  @ApiPropertyOptional({ type: String, description: '企业显示名（≤60 字）' })
  displayName?: string;

  @ApiPropertyOptional({ type: String, nullable: true, description: 'Logo 路径' })
  logoPath?: string | null;

  @ApiPropertyOptional({ type: String, description: '登录标题（≤30 字）' })
  loginTitle?: string;

  @ApiPropertyOptional({ type: String, description: '登录副标题（≤60 字）' })
  loginSubtitle?: string;

  @ApiPropertyOptional({
    type: String,
    enum: ['neutral', 'image', 'hidden'],
    description: '右栏策略',
  })
  rightPanelMode?: string;

  @ApiPropertyOptional({ type: String, nullable: true, description: '右栏图片路径' })
  rightPanelImagePath?: string | null;

  @ApiPropertyOptional({ type: [String], description: '登录页说明（最多 3 条，每条≤40 字）' })
  featureBullets?: string[];

  @ApiPropertyOptional({ type: String, description: '页脚版权文本' })
  footerText?: string;

  @ApiPropertyOptional({ type: String, description: '客服电话' })
  supportPhone?: string;

  @ApiPropertyOptional({ type: String, description: '客服邮箱' })
  supportEmail?: string;

  @ApiPropertyOptional({ type: String, description: '浏览器标题（≤40 字）' })
  browserTitle?: string;

  @ApiPropertyOptional({ type: Boolean, description: '加入企业入口显隐' })
  showJoinEntry?: boolean;

  @ApiPropertyOptional({
    type: String,
    enum: [...TENANT_THEME_KEYS],
    description: '主题色板标识',
  })
  themePalette?: string;
}

export class TenantSubdomainCheckDto {
  @ApiProperty({ type: String, description: '待校验的子域前缀' })
  subdomain!: string;

  @ApiProperty({ type: Boolean, description: '是否可用（格式、保留词与唯一性均通过）' })
  available!: boolean;

  @ApiPropertyOptional({ type: String, description: '不可用原因' })
  reason?: string;
}

export class TenantBrandingAssetDto {
  @ApiProperty({ type: String, description: '可访问的图片路径（/uploads/...）' })
  path!: string;

  @ApiProperty({ type: String, enum: ['logo', 'right-panel'], description: '图片用途' })
  kind!: string;
}

export class PublicTenantHostDto {
  @ApiProperty({ type: Boolean, description: '当前 Host 是否命中租户子域' })
  isTenantHost!: boolean;

  @ApiProperty({ type: Boolean, description: '命中子域时，对应租户是否启用' })
  tenantActive!: boolean;

  @ApiPropertyOptional({
    type: String,
    nullable: true,
    description: '主站地址（基域或 TENANT_PUBLIC_BASE_URL 拼出）；未配置时为空',
  })
  mainSiteUrl?: string | null;
}

export class PublicTenantBrandingDto {
  @ApiProperty({ type: String, description: '子域前缀' })
  subdomain!: string;

  @ApiProperty({ type: String, description: '企业显示名' })
  displayName!: string;

  @ApiProperty({ type: String, nullable: true, description: 'Logo 地址（未配置为空）' })
  logoUrl!: string | null;

  @ApiProperty({ type: String, description: '登录标题' })
  loginTitle!: string;

  @ApiProperty({ type: String, description: '登录副标题' })
  loginSubtitle!: string;

  @ApiProperty({ type: String, enum: ['neutral', 'image', 'hidden'], description: '右栏策略' })
  rightPanelMode!: string;

  @ApiProperty({ type: String, nullable: true, description: '右栏图片地址' })
  rightPanelImageUrl!: string | null;

  @ApiProperty({ type: [String], description: '登录页说明' })
  featureBullets!: string[];

  @ApiProperty({ type: String, description: '页脚版权文本' })
  footerText!: string;

  @ApiProperty({ type: String, description: '客服电话' })
  supportPhone!: string;

  @ApiProperty({ type: String, description: '客服邮箱' })
  supportEmail!: string;

  @ApiProperty({ type: String, description: '浏览器标题' })
  browserTitle!: string;

  @ApiProperty({ type: Boolean, description: '登录页是否显示「加入企业」入口' })
  showJoinEntry!: boolean;

  @ApiProperty({
    type: String,
    enum: [...TENANT_THEME_KEYS],
    description: '主题色板标识',
  })
  themePalette!: string;
}
