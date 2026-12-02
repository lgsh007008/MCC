'use client';

import * as React from 'react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export const PREVIEW_SCENES = [
  { key: 'login', label: '登录页' },
  { key: 'join', label: '加入页' },
  { key: 'admin', label: '后台壳' },
  { key: 'mobile', label: '移动壳' },
  { key: 'meta', label: '域名与令牌' },
] as const;

export type PreviewScene = (typeof PREVIEW_SCENES)[number]['key'];
export type PreviewDevice = 'desktop' | 'mobile';

export interface PreviewShellProps {
  tenantId: string;
  tenantName: string;
  savedAtLabel: string;
  draft: boolean;
  scene: PreviewScene;
  onSceneChange: (scene: PreviewScene) => void;
  device: PreviewDevice;
  onDeviceChange: (device: PreviewDevice) => void;
  showDeviceToggle: boolean;
  children: React.ReactNode;
}

// 品牌只读预览壳（design/租户.md §7）：
// 顶部说明草稿状态与场景切换，内容区由各场景自己渲染，不承载业务逻辑。
export function PreviewShell({
  tenantId,
  tenantName,
  savedAtLabel,
  draft,
  scene,
  onSceneChange,
  device,
  onDeviceChange,
  showDeviceToggle,
  children,
}: PreviewShellProps): React.ReactElement {
  return (
    <div className="flex h-full min-h-0 flex-col">
      <header className="shrink-0 border-b border-border pb-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className="flex items-center gap-2 text-base font-semibold leading-tight">
              <span aria-hidden className="h-4 w-0.5 shrink-0 rounded-full bg-foreground/20" />
              <span className="min-w-0">品牌预览（{tenantName}）</span>
            </h1>
            <p className="mt-1 text-xs text-muted-foreground">
              {draft ? `未保存草稿 · ${savedAtLabel}` : '当前展示已保存配置'}
              {' · 只读预览，不改变线上配置'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" variant="outline" onClick={() => window.close()}>
              关闭预览
            </Button>
            <Link
              href={`/ops/tenants/${tenantId}/branding`}
              className="inline-flex h-8 items-center rounded-lg px-2.5 text-sm font-medium text-foreground hover:bg-muted"
            >
              返回编辑
            </Link>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
          <div role="tablist" aria-label="预览场景" className="flex flex-wrap gap-1">
            {PREVIEW_SCENES.map((item) => (
              <button
                key={item.key}
                type="button"
                role="tab"
                aria-selected={scene === item.key}
                onClick={() => onSceneChange(item.key)}
                className={cn(
                  'rounded-md px-3 py-1.5 text-sm transition-colors',
                  scene === item.key
                    ? 'bg-sidebar-accent font-medium text-sidebar-accent-foreground'
                    : 'text-muted-foreground hover:bg-muted/60 hover:text-foreground',
                )}
              >
                {item.label}
              </button>
            ))}
          </div>
          {showDeviceToggle ? (
            <div
              role="group"
              aria-label="预览设备"
              className="flex items-center gap-1 rounded-md border border-border p-1"
            >
              {(['desktop', 'mobile'] as const).map((item) => (
                <button
                  key={item}
                  type="button"
                  aria-pressed={device === item}
                  onClick={() => onDeviceChange(item)}
                  className={cn(
                    'rounded px-3 py-1 text-xs transition-colors',
                    device === item
                      ? 'bg-sidebar-accent font-medium text-sidebar-accent-foreground'
                      : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  {item === 'desktop' ? 'PC' : '移动'}
                </button>
              ))}
            </div>
          ) : null}
        </div>
      </header>

      <div className="scroll-area min-h-0 flex-1 overflow-y-auto py-4">{children}</div>
    </div>
  );
}
