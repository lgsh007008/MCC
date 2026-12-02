import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

// OpenAPI 契约形状（ADR-006）：审计日志只读响应；不暴露 payload 原文与敏感字段。

export class AuditLogItemDto {
  @ApiProperty({ type: String })
  id!: string;

  @ApiProperty({ type: String, description: 'ISO 时间' })
  createdAt!: string;

  @ApiPropertyOptional({ type: String, nullable: true })
  actorId?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  actorUsername?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  actorRole?: string | null;

  @ApiProperty({ type: String, description: '动作标识' })
  action!: string;

  @ApiPropertyOptional({ type: String, nullable: true, description: '中文动作名' })
  actionLabel?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  objectType?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  objectId?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true, description: '业务编号快照' })
  objectCode?: string | null;

  @ApiProperty({ type: String, description: 'ok / failed（旧记录可能为状态码）' })
  result!: string;

  @ApiPropertyOptional({ type: Number, nullable: true })
  statusCode?: number | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  errorCode?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  ip?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  userAgent?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  requestId?: string | null;
}

export class AuditLogListDto {
  @ApiProperty({ type: Number, description: '筛选后总数' })
  total!: number;

  @ApiProperty({ type: () => [AuditLogItemDto] })
  items!: AuditLogItemDto[];
}

// 功能与操作筛选选项（design/审计日志.md §6）：按功能分组，只来自真实审计记录。
export class AuditActionItemDto {
  @ApiProperty({ type: String, description: '操作组合键（领域:动作）' })
  value!: string;

  @ApiProperty({ type: String, description: '纯中文动作名' })
  label!: string;
}

export class AuditFeatureOptionDto {
  @ApiProperty({ type: String, description: '功能键（内部领域标识，仅用于筛选）' })
  key!: string;

  @ApiProperty({ type: String, description: '功能中文名' })
  label!: string;

  @ApiProperty({ type: () => [AuditActionItemDto] })
  actions!: AuditActionItemDto[];
}

export class AuditActionCatalogDto {
  @ApiProperty({ type: () => [AuditFeatureOptionDto] })
  features!: AuditFeatureOptionDto[];
}
