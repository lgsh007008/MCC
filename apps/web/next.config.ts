import path from 'node:path';
import type { NextConfig } from 'next';

// 同源部署形态（技术方案 §1.3：人类流量走统一业务 API）：
// 浏览器请求走 /api/v1/* 由本代理转发到 server，与后端同源，
// 刷新令牌的 httpOnly Cookie（design/账号与权限.md §4）随之同域生效，无需跨域配置。
// 部署形态（staging / prod 反向代理）见技术方案 §9。
const API_INTERNAL_URL = process.env.API_INTERNAL_URL ?? 'http://localhost:3001';

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // 关闭左下角开发指示器：它悬浮在侧边栏底部，会遮挡折叠按钮并拦截点击（仅 dev 生效）
  devIndicators: false,
  // 本地租户子域测试：允许 meihao.lvh.me 等来源访问 dev server 资源
  allowedDevOrigins: ['*.lvh.me'],
  // workspace 内的 TS 源码包（exports 指向 .ts）需列入转译清单
  transpilePackages: ['@mcc/shared'],
  // 生产镜像只带 standalone 产物（技术方案 §9.5）；monorepo 下需把 trace 根指到仓库根
  output: 'standalone',
  outputFileTracingRoot: path.join(process.cwd(), '../../'),
  async rewrites() {
    return [
      { source: '/api/v1/:path*', destination: `${API_INTERNAL_URL}/api/v1/:path*` },
      // 租户品牌图片与 API 同源：浏览器访问 /uploads/* 由 Next 转发到 server 静态目录
      { source: '/uploads/:path*', destination: `${API_INTERNAL_URL}/uploads/:path*` },
    ];
  },
  // 旧托盘设计路由保留一跳，避免内部书签 404（design/包装设计.md §10）
  async redirects() {
    return [
      { source: '/admin/pallet-design', destination: '/admin/packaging-design', permanent: false },
      { source: '/admin/pallet-design/:path*', destination: '/admin/packaging-design/:path*', permanent: false },
    ];
  },
};

export default nextConfig;
