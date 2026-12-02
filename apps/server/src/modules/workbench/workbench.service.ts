import { Injectable } from '@nestjs/common';
import { WORKBENCH_CARDS } from '@mcc/shared';
import type { WorkbenchCardDto, WorkbenchContextDto } from './dto/workbench.dto.js';

// 经营工作台只读页面模块（design/workbench.md §1）：
// 不拥有业务表、不导入业务模块、不聚合业务数据；只返回静态卡片目录，
// 由前端按当前租户扩展与账号 scope 裁剪后调用各模块公开接口。
@Injectable()
export class WorkbenchService {
  context(): WorkbenchContextDto {
    const cards: WorkbenchCardDto[] = WORKBENCH_CARDS.map((card) => ({
      key: card.key,
      title: card.title,
      description: card.description,
      moduleKey: card.moduleKey,
      scope: card.scope,
    }));
    return { cards };
  }
}
