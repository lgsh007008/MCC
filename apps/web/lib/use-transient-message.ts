'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

export type FeedbackTone = 'success' | 'error';

const SUCCESS_TTL_MS = 4000;
const ERROR_TTL_MS = 6000;

// 页面级短提示（design/平台布局.md §1.5 操作反馈）：
// 成功 4 秒、错误 6 秒自动消失；新提示覆盖旧提示；组件卸载时清理定时器。
// 弹窗内错误不使用本 hook，改用页面局部 dialogError，保证错误留在弹窗内。
export function useTransientMessage(): {
  message: string | null;
  tone: FeedbackTone;
  show: (text: string, tone?: FeedbackTone) => void;
  clear: () => void;
} {
  const [state, setState] = useState<{ text: string; tone: FeedbackTone } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearTimer = useCallback((): void => {
    if (timer.current !== null) {
      clearTimeout(timer.current);
      timer.current = null;
    }
  }, []);

  const clear = useCallback((): void => {
    clearTimer();
    setState(null);
  }, [clearTimer]);

  const show = useCallback(
    (text: string, tone: FeedbackTone = 'success'): void => {
      clearTimer();
      setState({ text, tone });
      timer.current = setTimeout(
        () => {
          setState(null);
          timer.current = null;
        },
        tone === 'error' ? ERROR_TTL_MS : SUCCESS_TTL_MS,
      );
    },
    [clearTimer],
  );

  useEffect(() => clearTimer, [clearTimer]);

  return { message: state?.text ?? null, tone: state?.tone ?? 'success', show, clear };
}
