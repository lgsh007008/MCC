import { NextResponse, type NextRequest } from 'next/server';

// 入口代理的 Host 透传（ADR-019 / 3-技术方案 §8.2）：
// Next 同源重写 /api/v1/* 与 /uploads/* 到 server 时，Node 代理会改写 Host 头，
// 导致服务端丢失租户子域信息（品牌接口 404、子域登录边界失效）。
// 这里把浏览器访问的原始 Host / 协议写入 X-Forwarded-Host / X-Forwarded-Proto，
// 服务端只读代理写入的这两个头；客户端自报的值会被这里覆盖。
export function middleware(request: NextRequest): NextResponse {
  const host = request.headers.get('host');
  const proto = request.headers.get('x-forwarded-proto') ?? request.nextUrl.protocol.replace(':', '');
  const headers = new Headers(request.headers);
  if (host) {
    headers.set('x-forwarded-host', host);
  }
  headers.set('x-forwarded-proto', proto);
  return NextResponse.next({ request: { headers } });
}

export const config = {
  matcher: ['/api/v1/:path*', '/uploads/:path*'],
};
