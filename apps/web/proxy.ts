import { NextResponse, type NextRequest } from 'next/server';
import { extractTenantSubdomain } from '@mcc/shared';
import { getTenantLanding } from '@/lib/landing/tenant-landings';

// Host 语义统一入口（ADR-019 / design/租户.md §6.7 / design/落地页.md §1.1）：
// 1) 子域根命中租户落地页注册表时重写到内部渲染路由，未命中 302 到登录页；
// 2) 子域页面响应 noindex，且缓存键区分 Host，避免主站与子域串页；
// 3) 同源重写 /api/v1/* 与 /uploads/* 时保留浏览器原始 Host 给 server。
// Next 16 起 middleware 更名为 Proxy（默认 Node.js runtime），基域可运行时读取。
export function proxy(request: NextRequest): NextResponse {
  const host = request.headers.get('host');
  const proto = request.headers.get('x-forwarded-proto') ?? request.nextUrl.protocol.replace(':', '');
  const subdomain = extractTenantSubdomain(host, process.env.TENANT_BASE_DOMAIN);
  const pathname = request.nextUrl.pathname;
  const isRoot = pathname === '/';

  if (subdomain && isRoot) {
    if (getTenantLanding(subdomain)) {
      const url = request.nextUrl.clone();
      url.pathname = '/tenant-landing';
      url.search = '';
      const response = NextResponse.rewrite(url);
      response.headers.set('Cache-Control', 'no-store');
      return response;
    }

    const url = request.nextUrl.clone();
    url.pathname = '/login';
    url.search = '?from=tenant-root';
    const response = NextResponse.redirect(url, 302);
    response.headers.set('Cache-Control', 'no-store');
    response.headers.append('Vary', 'Host');
    return response;
  }

  // 主域不暴露租户落地页的内部渲染路由；子域访问自身渲染路由直接放行。
  if (!subdomain && pathname === '/tenant-landing') {
    return new NextResponse(null, { status: 404 });
  }

  const headers = new Headers(request.headers);
  if (host) {
    headers.set('x-forwarded-host', host);
  }
  headers.set('x-forwarded-proto', proto);
  const response = NextResponse.next({ request: { headers } });
  if (subdomain) {
    // 子域页面不参与索引，也不进入共享缓存：品牌与 Host 边界随子域变化，
    // 缓存键必须按 Host 隔离。Next 会覆盖页面响应的 Vary，故直接用 no-store 退出共享缓存。
    response.headers.set('X-Robots-Tag', 'noindex, nofollow');
    response.headers.set('Cache-Control', 'no-store');
  }
  return response;
}

export const config = {
  // 覆盖公开页与业务页（排除带扩展名的静态资源），以及需要 Host 透传的 API / 上传路径。
  matcher: [
    '/api/v1/:path*',
    '/uploads/:path*',
    '/((?!_next/static|_next/image|favicon.ico|.*\\..*).*)',
  ],
};
