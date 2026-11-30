﻿import 'dotenv/config';
import 'reflect-metadata';
import { resolve } from 'node:path';
import cookieParser from 'cookie-parser';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module.js';
import { API_PREFIX } from './common/api-prefix.js';
import { AppLogger } from './common/app.logger.js';
import { GlobalExceptionFilter } from './common/global-exception.filter.js';
import { requestIdMiddleware } from './common/request-id.middleware.js';
import { buildApiDocument } from './common/swagger.js';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    logger: new AppLogger(),
  });

  app.setGlobalPrefix(API_PREFIX);
  // 租户品牌图片（R-租户-006）：静态文件与 API 同源经 Next 重写访问；
  // 上传目录由 UPLOAD_DIR 指定，生产用持久卷，避免容器重建丢图。
  app.useStaticAssets(resolve(process.env.UPLOAD_DIR ?? 'uploads'), {
    prefix: '/uploads/',
    setHeaders: (res) => {
      res.setHeader('X-Content-Type-Options', 'nosniff');
    },
  });
  // 审计 IP 取 x-forwarded-for（design/审计日志.md §3）：生产经反向代理时信任一层代理头
  app.getHttpAdapter().getInstance().set('trust proxy', 1);
  // 刷新令牌走 httpOnly Cookie（design/账号与权限.md §4），需解析 Cookie 请求头
  app.use(cookieParser());

  // requestId 上下文（技术方案 §9.2）：需在路由与守卫之前注册
  app.use(requestIdMiddleware);

  // 全局异常兜底（技术方案 §6.4）：HttpException 保留原统一错误体，未预期异常收敛为 500 统一错误体
  app.useGlobalFilters(new GlobalExceptionFilter());

  // OpenAPI 契约由装饰器代码生成（ADR-006）；构建出口统一收敛在 common/swagger.ts，
  // openapi.json 导出见 scripts/gen-openapi.ts
  const document = buildApiDocument(app);
  SwaggerModule.setup('api/docs', app, document);

  const port = Number(process.env.PORT ?? 3001);
  await app.listen(port);
}

void bootstrap();