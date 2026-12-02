import { Controller, Get } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { RequireModule } from '../../common/decorators/require-module.decorator.js';
import { RequireScopes } from '../../common/decorators/require-scopes.decorator.js';
import { WorkbenchContextDto } from './dto/workbench.dto.js';
import { WorkbenchService } from './workbench.service.js';

// 工作台上下文（design/workbench.md §3）：确认扩展已启用与 workbench:view 已具备，
// 返回卡片目录元数据；业务数据由前端调用各模块公开接口。
@ApiTags('workbench')
@Controller('workbench')
@RequireModule('sawmill_workbench')
export class WorkbenchController {
  constructor(private readonly workbenchService: WorkbenchService) {}

  @Get('context')
  @RequireScopes('workbench:view')
  @ApiOperation({ summary: '经营工作台上下文：卡片目录与模块启用确认' })
  @ApiOkResponse({ type: WorkbenchContextDto })
  context(): WorkbenchContextDto {
    return this.workbenchService.context();
  }
}
