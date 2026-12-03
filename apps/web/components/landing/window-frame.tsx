import * as React from 'react';

// macOS 风格窗口框：三圆点标准色 + 灰标题栏 + 圆角 16px
// 用于包裹截图，让截图看起来更像"产品"
export function WindowFrame({
  children,
  title,
  className = '',
}: {
  children: React.ReactNode;
  title?: string;
  className?: string;
}): React.ReactElement {
  return (
    <div className={`overflow-hidden rounded-card-lg border border-landing-line/40 bg-landing-card shadow-window ${className}`}>
      <div className="flex items-center gap-2 border-b border-landing-line/40 bg-landing-canvas px-4 py-2.5">
        <div className="flex gap-1.5">
          <span className="size-2.5 rounded-full bg-[#ff5f57]" aria-hidden="true" />
          <span className="size-2.5 rounded-full bg-[#febc2e]" aria-hidden="true" />
          <span className="size-2.5 rounded-full bg-[#28c840]" aria-hidden="true" />
        </div>
        {title ? (
          <span className="ml-2 text-landing-meta text-muted-foreground">{title}</span>
        ) : null}
      </div>
      <div className="relative">{children}</div>
    </div>
  );
}
