import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

// 租户扩展契约（design/租户.md §6.5）：只列形状，运行时校验由 @mcc/shared 的 zod schema 承担。
export class TenantExtensionDto {
  @ApiProperty({ type: String })
  id!: string;

  @ApiProperty({ type: String })
  extensionCode!: string;

  @ApiProperty({ type: String })
  moduleKey!: string;

  @ApiProperty({ type: String })
  name!: string;

  @ApiProperty({ enum: ['active', 'disabled', 'archived'] })
  status!: 'active' | 'disabled' | 'archived';

  @ApiProperty({ type: String })
  note!: string;
}

export class TenantExtensionListDto {
  @ApiProperty({ type: [TenantExtensionDto] })
  items!: TenantExtensionDto[];
}

export class TenantExtensionModuleDto {
  @ApiProperty({ type: String })
  moduleKey!: string;

  @ApiProperty({ type: String })
  name!: string;
}

export class TenantExtensionModuleListDto {
  @ApiProperty({ type: [TenantExtensionModuleDto] })
  items!: TenantExtensionModuleDto[];
}

export class TenantExtensionCreateBodyDto {
  @ApiProperty({ type: String })
  name!: string;

  @ApiProperty({ type: String, description: '代码模块标识：order / customer / purchase / supplier / production / finance / packaging / sawmill_workbench / group_standard' })
  moduleKey!: string;

  @ApiProperty({ type: String, description: '租户内唯一标识，如 tn00001_order' })
  extensionCode!: string;

  @ApiPropertyOptional({ type: String, default: '' })
  note?: string;
}

export class TenantExtensionUpdateBodyDto {
  @ApiProperty({ type: String })
  name!: string;

  @ApiPropertyOptional({ type: String, default: '' })
  note?: string;
}

export class TenantExtensionStatusBodyDto {
  @ApiProperty({ enum: ['active', 'disabled', 'archived'] })
  status!: 'active' | 'disabled' | 'archived';
}
