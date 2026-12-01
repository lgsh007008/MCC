import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus, Logger } from '@nestjs/common';
import type { Response } from 'express';
import { problemBody } from './http-problem.js';

// 全局异常兜底（技术方案 §6.4 RFC 7807 统一错误体）：
// HttpException（含守卫、管道、控制器抛出的）统一输出 type / title / status / detail / code；
// 未预期的异常收敛为 500，堆栈与内部细节只进服务端日志，不下发客户端。
@Catch()
export class GlobalExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger('GlobalExceptionFilter');

  catch(exception: unknown, host: ArgumentsHost): void {
    const res = host.switchToHttp().getResponse<Response>();
    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const raw = exception.getResponse();
      const body = typeof raw === 'string' ? { message: raw } : (raw as Record<string, unknown>);
      const code =
        typeof body.code === 'string' ? body.code : status === 400 ? 'BAD_REQUEST' : 'HTTP_ERROR';
      const detail =
        typeof body.detail === 'string'
          ? body.detail
          : typeof body.message === 'string'
            ? body.message
            : Array.isArray(body.message)
              ? body.message.map(String).join('；')
              : '请求失败';
      res
        .status(status)
        .type('application/problem+json')
        .json(problemBody(status, code, detail, body.details));
      return;
    }
    this.logger.error(
      exception instanceof Error ? (exception.stack ?? exception.message) : String(exception),
    );
    res
      .status(HttpStatus.INTERNAL_SERVER_ERROR)
      .type('application/problem+json')
      .json(problemBody(500, 'INTERNAL_ERROR', '服务器内部错误'));
  }
}
