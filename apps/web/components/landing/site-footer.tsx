import Image from 'next/image';
import Link from 'next/link';

// 主域落地页页脚（product/落地页.md R-005 / design/落地页.md §2）：
// 只保留登录与免费评估；租户落地页使用 TenantLandingShell 的租户页脚。
export function SiteFooter(): React.ReactElement {
  return (
    <footer className="border-t border-landing-line/40 bg-background">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-4 px-5 py-10 text-xs text-muted-foreground/80 md:flex-row md:items-center md:justify-between md:px-8">
        <div className="flex items-center gap-2.5">
          <Image
            src="/icon.svg"
            alt=""
            width={32}
            height={32}
            unoptimized
            className="size-8"
          />
          <p>© 2026 合拍</p>
        </div>
        <nav aria-label="页脚导航" className="flex items-center gap-5">
          <Link href="/login" className="transition-colors hover:text-foreground">
            登录
          </Link>
          <Link href="#contact" className="transition-colors hover:text-foreground">
            免费评估
          </Link>
        </nav>
      </div>
    </footer>
  );
}
