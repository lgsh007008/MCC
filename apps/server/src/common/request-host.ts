import type { IncomingHttpHeaders } from 'node:http';

// 原始 Host 解析（ADR-019）：同源部署下 /api/v1/* 由 Next 重写到 server，
// Node 代理会改写 Host 头，因此优先读代理写入的 X-Forwarded-Host；直连时回退 Host。
// 多级代理可能追加逗号分隔值，取第一个（最靠近客户端且由入口代理写入）。
export const resolveRequestHost = (headers: IncomingHttpHeaders): string | undefined => {
  const forwarded = headers['x-forwarded-host'];
  const forwardedValue = Array.isArray(forwarded) ? forwarded[0] : forwarded;
  const first = forwardedValue?.split(',')[0]?.trim();
  if (first) {
    return first;
  }
  return typeof headers.host === 'string' ? headers.host : undefined;
};

// 原始协议：代理写入的 X-Forwarded-Proto 优先，其次回退 https（同源部署对外均为 HTTPS）。
export const resolveRequestProto = (headers: IncomingHttpHeaders): string => {
  const forwarded = headers['x-forwarded-proto'];
  const forwardedValue = Array.isArray(forwarded) ? forwarded[0] : forwarded;
  const first = forwardedValue?.split(',')[0]?.trim();
  return first || 'https';
};
