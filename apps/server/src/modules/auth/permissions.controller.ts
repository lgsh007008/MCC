import { Controller, Get } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { RequireScopes } from '../../common/decorators/require-scopes.decorator.js';
import { PermissionCatalogDto } from './dto/role.dto.js';
import { RolesService } from './roles.service.js';

// 权限目录（design/账号与权限.md §3）：角色编辑器按领域分组展示，并标注当前租户是否可用；
// 仅 account:manage；目录来自共享常量，保证与服务端守卫同一份事实源。
@ApiTags('permissions')
@Controller('permissions')
@RequireScopes('account:manage')
export class PermissionsController {
  constructor(private readonly rolesService: RolesService) {}

  @Get()
  @ApiOperation({ summary: '权限目录（按领域分组，含可用标记）' })
  @ApiOkResponse({ type: PermissionCatalogDto })
  async list(): Promise<PermissionCatalogDto> {
    return { groups: await this.rolesService.catalog() };
  }
}
