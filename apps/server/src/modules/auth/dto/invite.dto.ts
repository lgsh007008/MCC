import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { PublicTenantBrandingDto } from '../../tenant/index.js';
import { RoleSummaryDto } from './role.dto.js';

// 员工邀请加入契约（R-账号与权限-007 / design/账号与权限.md §10）：
// 由装饰器生成 OpenAPI（ADR-006）；运行时校验以 @mcc/shared 的 inviteCreateSchema / joinSchema 为准。

export class TenantInviteDto {
  @ApiProperty({ type: String, description: '邀请 id' }) id!: string;

  @ApiProperty({ type: () => RoleSummaryDto, description: '绑定角色（本租户自定义角色）' })
  role!: RoleSummaryDto;

  @ApiProperty({ type: String, description: '创建人姓名' })
  createdByName!: string;

  @ApiProperty({ type: String, description: '过期时间（ISO）' })
  expiresAt!: string;

  @ApiProperty({
    type: String,
    enum: ['active', 'used', 'revoked', 'expired'],
    description: '状态（ACTIVE 但已过期按 expired 下发）',
  })
  status!: string;

  @ApiProperty({ type: Number, description: '已使用次数' })
  usedCount!: number;

  @ApiProperty({ type: Number, description: '最大使用次数' })
  maxUses!: number;

  @ApiProperty({ type: String, description: '创建时间（ISO）' })
  createdAt!: string;
}

export class TenantInviteListDto {
  @ApiProperty({ type: () => [TenantInviteDto] })
  items!: TenantInviteDto[];
}

export class TenantInviteCreateBodyDto {
  @ApiProperty({ type: String, description: '绑定角色 id（本租户自定义角色，不能是系统 ADMIN）' })
  roleId!: string;

  @ApiPropertyOptional({ type: Number, description: '有效期天数（1–30，默认 7）', default: 7 })
  expiresInDays?: number;
}

export class TenantInviteCreatedDto {
  @ApiProperty({ type: String, description: '邀请 id' })
  id!: string;

  @ApiProperty({
    type: String,
    description: '一次性邀请链接（仅本次返回；数据库只存令牌哈希）',
    example: 'https://meihao.example.com/join?token=...',
  })
  url!: string;

  @ApiProperty({ type: String, description: '过期时间（ISO）' })
  expiresAt!: string;

  @ApiProperty({ type: () => RoleSummaryDto, description: '绑定角色' })
  role!: RoleSummaryDto;
}

export class JoinBodyDto {
  @ApiProperty({ type: String, description: '邀请令牌（链接中的 token）' })
  token!: string;

  @ApiProperty({ type: String, description: '姓名/显示名（租户内唯一）', example: '张三' })
  username!: string;

  @ApiProperty({ type: String, description: '手机号（全局唯一，加入后的登录标识）' })
  phone!: string;

  @ApiProperty({ type: String, description: '密码（至少 8 位）' })
  password!: string;

  @ApiPropertyOptional({
    type: Boolean,
    description: '记住登录：默认 true，刷新令牌 30 天',
    default: true,
  })
  rememberMe?: boolean;
}

// 加入上下文 = 租户公开品牌 + 只读角色名与有效期（不含任何内部字段）。
export class JoinContextDto extends PublicTenantBrandingDto {
  @ApiProperty({ type: String, description: '绑定的角色名称（只读）' })
  roleName!: string;

  @ApiProperty({ type: String, description: '邀请过期时间（ISO）' })
  expiresAt!: string;
}
