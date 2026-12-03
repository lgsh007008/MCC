import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/index.js';
import { GroupStandardController } from './group-standard.controller.js';
import { GroupStandardService } from './group-standard.service.js';

// 团标业务模块（ADR-017）：租户扩展是唯一启用源，接口以 module + scope 双闸门。
@Module({
  imports: [AuthModule],
  controllers: [GroupStandardController],
  providers: [GroupStandardService],
})
export class GroupStandardModule {}
