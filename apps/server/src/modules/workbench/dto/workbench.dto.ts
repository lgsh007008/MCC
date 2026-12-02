import { ApiProperty } from '@nestjs/swagger';

// 经营工作台契约（design/workbench.md §3）：只返回卡片目录元数据，不返回业务数据。
export class WorkbenchCardDto {
  @ApiProperty({ type: String, description: '卡片标识，如 finance.summary' })
  key!: string;

  @ApiProperty({ type: String, description: '卡片标题' })
  title!: string;

  @ApiProperty({ type: String, description: '卡片说明' })
  description!: string;

  @ApiProperty({ type: String, description: '卡片所属业务模块' })
  moduleKey!: string;

  @ApiProperty({ type: String, description: '查看该卡片所需的数据源 scope' })
  scope!: string;
}

export class WorkbenchContextDto {
  @ApiProperty({ type: [WorkbenchCardDto], description: '当前工作台可用的卡片目录' })
  cards!: WorkbenchCardDto[];
}
