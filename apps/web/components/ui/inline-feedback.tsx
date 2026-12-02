'use client';

import { cn } from '@/lib/utils';

// 统一的操作反馈文本（design/平台布局.md §1.5 操作反馈）：
// 页面级提示与弹窗内错误共用同一视觉；错误用 alert 语义，成功用 status。
// compact 供弹窗内使用（字号更小、与表单字段同密）。
export function InlineFeedback({
  text,
  tone = 'success',
  variant = 'default',
  className,
}: {
  text: string | null;
  tone?: 'success' | 'error';
  variant?: 'default' | 'compact';
  className?: string;
}): React.ReactElement | null {
  if (!text) {
    return null;
  }
  return (
    <p
      role={tone === 'error' ? 'alert' : 'status'}
      className={cn(
        variant === 'compact' ? 'text-xs leading-5' : 'text-sm',
        tone === 'error' ? 'text-destructive' : 'text-muted-foreground',
        className,
      )}
    >
      {text}
    </p>
  );
}
