import { ApiProperty } from '@nestjs/swagger';

// 租户菜单设置契约（design/租户.md §6.5）：节点 key 取 NAV_GROUPS / NAV_ITEMS。
export class TenantMenuNodeSettingDto {
  @ApiProperty({ type: String })
  key!: string;

  @ApiProperty({ type: Number })
  sort!: number;

  @ApiProperty({ type: Boolean })
  visible!: boolean;
}

export class TenantMenuSettingsDto {
  @ApiProperty({ type: [TenantMenuNodeSettingDto] })
  groups!: TenantMenuNodeSettingDto[];

  @ApiProperty({ type: [TenantMenuNodeSettingDto] })
  items!: TenantMenuNodeSettingDto[];
}

export class TenantMenuSettingsBodyDto {
  @ApiProperty({ type: [TenantMenuNodeSettingDto] })
  groups!: TenantMenuNodeSettingDto[];

  @ApiProperty({ type: [TenantMenuNodeSettingDto] })
  items!: TenantMenuNodeSettingDto[];
}

export class TenantMenuItemViewDto {
  @ApiProperty({ type: String })
  key!: string;

  @ApiProperty({ type: String })
  title!: string;

  @ApiProperty({ type: String })
  moduleKey!: string;

  @ApiProperty({ type: Boolean })
  moduleActive!: boolean;

  @ApiProperty({ type: String })
  href!: string;

  @ApiProperty({ type: String })
  scope!: string;

  @ApiProperty({ type: Number })
  defaultSort!: number;

  @ApiProperty({ type: Number })
  sort!: number;

  @ApiProperty({ type: Boolean })
  visible!: boolean;
}

export class TenantMenuGroupViewDto {
  @ApiProperty({ type: String })
  key!: string;

  @ApiProperty({ type: String })
  label!: string;

  @ApiProperty({ type: Number })
  defaultSort!: number;

  @ApiProperty({ type: Number })
  sort!: number;

  @ApiProperty({ type: Boolean })
  visible!: boolean;

  @ApiProperty({ type: [TenantMenuItemViewDto] })
  items!: TenantMenuItemViewDto[];
}

export class TenantMenuSettingsViewDto {
  @ApiProperty({ type: [TenantMenuGroupViewDto] })
  groups!: TenantMenuGroupViewDto[];
}
