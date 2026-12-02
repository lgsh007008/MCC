import { ApiProperty } from '@nestjs/swagger';

// 角色管理契约（ADR-006：由装饰器生成 OpenAPI，不手写接口文档）。

export class RoleSummaryDto {
  @ApiProperty({ type: String, description: '角色 id' }) id!: string;
  @ApiProperty({ type: String, description: '角色 code（创建后不可改）' }) code!: string;
  @ApiProperty({ type: String, description: '角色名称' }) name!: string;
  @ApiProperty({ type: Boolean, description: '是否系统角色（仅 ADMIN）' }) isSystem!: boolean;
}

export class RoleDto extends RoleSummaryDto {
  @ApiProperty({ type: String, description: '角色描述' }) description!: string;
  @ApiProperty({ type: Boolean, description: '是否迁移角色（旧角色一次性生成）' })
  isMigration!: boolean;
  @ApiProperty({ type: Boolean, description: '是否启用；停用后不可分配' }) isActive!: boolean;
  @ApiProperty({ type: [String], description: '权限 scope 列表' }) scopes!: string[];
  @ApiProperty({ type: Number, description: '已分配账号数（未删除）' }) assignedUserCount!: number;
  @ApiProperty({ type: Number, description: '权限版本号（变更即递增）' }) version!: number;
  @ApiProperty({ type: String, description: '创建时间（ISO）' }) createdAt!: string;
  @ApiProperty({ type: String, description: '更新时间（ISO）' }) updatedAt!: string;
}

export class RoleListDto {
  @ApiProperty({ type: () => [RoleDto] }) items!: RoleDto[];
}

export class RoleCreateBodyDto {
  @ApiProperty({ type: String, description: '角色名称（租户内唯一，≤32 字）', example: '销售主管' })
  name!: string;

  @ApiProperty({
    type: String,
    description: '角色 code（大写字母 / 数字 / 下划线，创建后不可改；ADMIN 保留）',
    example: 'SALES_LEAD',
  })
  code!: string;

  @ApiProperty({ type: String, description: '角色描述（≤200 字）', required: false })
  description?: string;

  @ApiProperty({
    type: [String],
    description: '权限 scope；至少 1 个，不能包含 account:manage',
  })
  scopes!: string[];

  @ApiProperty({ type: Boolean, description: '是否启用，默认 true', required: false })
  isActive?: boolean;
}

export class RoleUpdateBodyDto {
  @ApiProperty({ type: String, description: '角色名称（租户内唯一，≤32 字）' })
  name!: string;

  @ApiProperty({ type: String, description: '角色描述（≤200 字）' })
  description!: string;

  @ApiProperty({ type: [String], description: '权限 scope；至少 1 个，不能包含 account:manage' })
  scopes!: string[];
}

export class RoleStatusBodyDto {
  @ApiProperty({ type: Boolean, description: '启用 / 停用；停用后不可分配' })
  isActive!: boolean;
}

export class RoleCloneBodyDto {
  @ApiProperty({ type: String, description: '新角色名称（租户内唯一）' })
  name!: string;

  @ApiProperty({ type: String, description: '新角色 code（创建后不可改）' })
  code!: string;
}

export class PermissionScopeDto {
  @ApiProperty({ type: String, description: 'scope 标识' }) scope!: string;
  @ApiProperty({ type: String, description: '页面级档位（查看 / 维护 / 全部）' }) label!: string;
}

export class PermissionDomainDto {
  @ApiProperty({ type: String, description: '领域标识' }) domain!: string;
  @ApiProperty({ type: String, description: '领域名称' }) label!: string;
  @ApiProperty({
    type: Boolean,
    description: '当前租户是否可用（内核域始终可用；业务域需已开通对应模块）',
  })
  available!: boolean;
  @ApiProperty({ type: () => [PermissionScopeDto] }) scopes!: PermissionScopeDto[];
}

export class PermissionCatalogDto {
  @ApiProperty({ type: () => [PermissionDomainDto] }) groups!: PermissionDomainDto[];
}
