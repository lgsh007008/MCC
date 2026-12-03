'use client';

import * as React from 'react';
import { Check, Copy, MessageCircle } from 'lucide-react';
import { Reveal } from './reveal';

const WECHAT_ID = '15036776856';

// 免费评估（product/落地页.md R-005 / design/落地页.md §6）：
// 微信是唯一主 CTA；不展示免费注册，登录仅作已有账号入口。
export function HomeFinalCta(): React.ReactElement {
  const [copyState, setCopyState] = React.useState<'idle' | 'copied' | 'failed'>('idle');

  async function copyWechat(): Promise<void> {
    try {
      await navigator.clipboard.writeText(WECHAT_ID);
      setCopyState('copied');
      window.setTimeout(() => setCopyState('idle'), 2000);
    } catch {
      setCopyState('failed');
    }
  }

  return (
    <section id="contact" className="scroll-mt-24 border-t border-landing-line bg-landing-section">
      <div className="mx-auto w-full max-w-6xl px-5 py-16 md:px-8 md:py-24">
        <Reveal>
          <div className="relative overflow-hidden rounded-card-lg border border-landing-line/40 bg-landing-card px-6 py-10 shadow-card-lg md:px-10 md:py-12">
            <div
              className="pointer-events-none absolute -right-24 -top-24 size-72 rounded-full border border-landing-line/30"
              aria-hidden="true"
            />
            <div
              className="pointer-events-none absolute -bottom-32 -left-16 size-80 rounded-full border border-landing-line/30"
              aria-hidden="true"
            />
            <div
              className="pointer-events-none absolute right-8 top-8 size-2 rounded-full bg-primary/20"
              aria-hidden="true"
            />

            <div className="relative grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,360px)] lg:items-center">
              <div>
                <h2 className="text-2xl font-semibold tracking-tight text-foreground md:text-4xl">
                  把原型发我看看
                </h2>
                <p className="mt-3 max-w-xl text-sm leading-7 text-muted-foreground md:text-base">
                  不用先付费。先判断它离上线还差哪几步，再决定要不要做。
                </p>
                <div className="mt-4 border-l-[3px] border-primary pl-4">
                  <p className="text-base font-semibold leading-6 text-link md:text-lg">
                    即使没有原型，也可以先聊聊你的想法。
                  </p>
                </div>
                <ul className="mt-5 space-y-2 text-sm text-muted-foreground">
                  <li className="flex items-center gap-2">
                    <span className="size-1.5 rounded-full bg-primary" aria-hidden="true" />
                    哪些业务规则可以保留
                  </li>
                  <li className="flex items-center gap-2">
                    <span className="size-1.5 rounded-full bg-primary" aria-hidden="true" />
                    哪些技术实现需要替换
                  </li>
                  <li className="flex items-center gap-2">
                    <span className="size-1.5 rounded-full bg-primary" aria-hidden="true" />
                    上线还需要补哪些底座
                  </li>
                </ul>
              </div>

              <div className="rounded-landing-card border border-landing-line bg-background p-5 md:p-6">
                <div className="flex items-center gap-2 text-sm font-medium text-foreground">
                  <MessageCircle className="size-4 text-link" aria-hidden="true" />
                  微信评估
                </div>
                <p className="mt-3 font-mono text-xl font-semibold tabular-nums text-foreground">
                  {WECHAT_ID}
                </p>
                <p className="mt-2 text-xs leading-5 text-muted-foreground">
                  加微信时请备注「原型评估」。
                </p>
                <button
                  type="button"
                  onClick={copyWechat}
                  className="mt-4 inline-flex h-11 w-full items-center justify-center gap-2 rounded-md bg-primary px-5 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary-hover"
                >
                  {copyState === 'copied' ? (
                    <Check className="size-4" aria-hidden="true" />
                  ) : (
                    <Copy className="size-4" aria-hidden="true" />
                  )}
                  {copyState === 'copied'
                    ? '已复制微信号'
                    : copyState === 'failed'
                      ? '重新复制'
                      : '复制微信号'}
                </button>
                <p
                  aria-live="polite"
                  className="mt-2 text-center text-xs leading-5 text-muted-foreground"
                >
                  {copyState === 'copied'
                    ? '已复制，打开微信添加好友即可。'
                    : copyState === 'failed'
                      ? '复制失败，请手动选择上方号码复制。'
                      : '复制后打开微信，搜索手机号添加。'}
                </p>
              </div>
            </div>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
