import Image from 'next/image';
import Link from 'next/link';
import type { ServerTenantBranding } from '@/lib/tenant-branding-server';

// 租户公开页壳（product/落地页.md R-006 / design/落地页.md §1.1）：
// 只保留租户品牌、登录与固定技术支持入口；不使用平台导航、页脚与吸底 CTA。
function supportHref(): string {
  const publicBase = process.env.TENANT_PUBLIC_BASE_URL?.trim().replace(/\/$/, '');
  if (publicBase) {
    return `${publicBase}/`;
  }
  const baseDomain = process.env.TENANT_BASE_DOMAIN?.trim();
  return baseDomain ? `https://${baseDomain}/` : '/';
}

export function TenantLandingShell({
  brand,
  children,
}: {
  brand: ServerTenantBranding | null;
  children: React.ReactNode;
}): React.ReactElement {
  const displayName = brand?.displayName?.trim() || '企业空间';
  const support = supportHref();

  return (
    <div data-landing className="min-h-screen bg-background text-foreground">
      <header className="border-b border-landing-line/50 bg-background">
        <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between gap-4 px-5 md:px-8">
          <div className="flex min-w-0 items-center gap-2.5">
            {brand?.logoUrl ? (
              // 运营填写的受控路径 / URL，不走 next/image 域名白名单
              <img src={brand.logoUrl} alt="" className="size-8 shrink-0 rounded-md object-cover" />
            ) : (
              <Image src="/icon.svg" alt="" width={32} height={32} unoptimized className="size-8" />
            )}
            <span className="truncate text-sm font-semibold tracking-wide text-foreground">
              {displayName}
            </span>
          </div>
          <div className="flex shrink-0 items-center gap-4">
            <a
              href={support}
              target="_blank"
              rel="noreferrer"
              className="shrink-0 text-[11px] text-muted-foreground transition-colors hover:text-foreground sm:text-xs"
            >
              技术支持：合拍
            </a>
            <Link
              href="/login"
              className="inline-flex h-10 items-center rounded-md bg-primary px-5 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary-hover"
            >
              登录
            </Link>
          </div>
        </div>
      </header>
      <main>{children}</main>
      <footer className="border-t border-landing-line/40 bg-background">
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-3 px-5 py-10 text-xs text-muted-foreground/80 md:flex-row md:items-center md:justify-between md:px-8">
          <p>
            © {new Date().getFullYear()} {displayName}
          </p>
          <div className="flex flex-wrap items-center gap-4">
            <a
              href={support}
              target="_blank"
              rel="noreferrer"
              className="transition-colors hover:text-foreground"
            >
              技术支持：合拍
            </a>
            <Link href="/login" className="transition-colors hover:text-foreground">
              登录
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
