import { HttpException } from '@nestjs/common';

// 统一错误体（技术方案 §6.4，RFC 7807 application/problem+json）：
// 标准字段 type / title / status / detail；扩展字段 code（机器可读）、details（字段级明细）。
// message 仅为旧前端保留的兼容别名，新代码读 detail。
const STATUS_TITLES: Record<number, string> = {
  400: 'Bad Request',
  401: 'Unauthorized',
  403: 'Forbidden',
  404: 'Not Found',
  405: 'Method Not Allowed',
  409: 'Conflict',
  413: 'Payload Too Large',
  415: 'Unsupported Media Type',
  422: 'Unprocessable Entity',
  429: 'Too Many Requests',
  500: 'Internal Server Error',
  503: 'Service Unavailable',
};

export function problemTitle(status: number): string {
  return STATUS_TITLES[status] ?? 'Error';
}

export function problemBody(
  status: number,
  code: string,
  message: string,
  details?: unknown,
): Record<string, unknown> {
  return {
    type: 'about:blank',
    title: problemTitle(status),
    status,
    detail: message,
    code,
    // 兼容扩展：旧页面与既有集成测试读取 message
    message,
    ...(details !== undefined ? { details } : {}),
  };
}

export function problem(
  status: number,
  code: string,
  message: string,
  details?: unknown,
): HttpException {
  return new HttpException(problemBody(status, code, message, details), status);
}
