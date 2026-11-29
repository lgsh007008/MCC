import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

import { TenantExtensionDto } from './extension.dto.js';

// 行业包契约（design/租户.md §6.5）：只列形状，运行时校验由 @mcc/shared 的 zod schema 承担。
// 包成员由代码注册表 EXTENSION_MODULES.availability.packageKey 反推，接口只读下发。
export class PackageDto {
  @ApiProperty({ type: String })
  id!: string;

  @ApiProperty({ type: String, description: '包标识，与代码 availability.packageKey 对齐' })
  packageKey!: string;

  @ApiProperty({ type: String })
  name!: string;

  @ApiProperty({ enum: ['active', 'inactive'] })
  status!: 'active' | 'inactive';

  @ApiProperty({ type: [String], description: '成员模块（代码注册表反推，只读）' })
  moduleKeys!: string[];

  @ApiProperty({ type: String })
  note!: string;

  @ApiProperty({ type: String, description: '创建时间（ISO）' })
  createdAt!: string;
}

export class PackageListDto {
  @ApiProperty({ type: Number })
  total!: number;

  @ApiProperty({ type: () => [PackageDto] })
  items!: PackageDto[];
}

export class PackageCreateBodyDto {
  @ApiProperty({
    type: String,
    description: '包标识，须与代码注册表中的包作用域模块一致（当前仅 wood_packaging）',
  })
  packageKey!: string;

  @ApiProperty({ type: String })
  name!: string;

  @ApiPropertyOptional({ type: String, default: '' })
  note?: string;
}

export class PackageUpdateBodyDto {
  @ApiProperty({ type: String })
  name!: string;

  @ApiPropertyOptional({ type: String, default: '' })
  note?: string;
}

export class PackageStatusBodyDto {
  @ApiProperty({ enum: ['active', 'inactive'] })
  status!: 'active' | 'inactive';
}

export class TenantPackageInstallBodyDto {
  @ApiProperty({ type: String })
  packageKey!: string;

  @ApiPropertyOptional({
    type: [String],
    description: '只安装包内部分模块（须都是包成员）；缺省安装全部成员',
  })
  moduleKeys?: string[];
}

export class TenantPackageInstallResultDto {
  @ApiProperty({ type: String })
  packageKey!: string;

  @ApiProperty({ type: [String], description: '本次新登记为启用的模块' })
  installed!: string[];

  @ApiProperty({ type: [String], description: '已有启用中的扩展而跳过的模块' })
  skipped!: string[];

  @ApiProperty({ type: () => [TenantExtensionDto], description: '安装后该租户的全部扩展' })
  extensions!: TenantExtensionDto[];
}
