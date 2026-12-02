'use client';

import * as React from 'react';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import type { BrandingPreviewModel } from '@/lib/branding-form';

// 域名与令牌只读预览（design/租户.md §7）：
// 域名由公开基域变量拼完整地址；令牌值从当前主题作用域读取，不在 TS 里复制色值。

const TOKEN_ROWS = [
  { name: '--mcc-color-primary', label: '主色', use: '主按钮、选中填充' },
  { name: '--mcc-color-primary-hover', label: '主色悬停', use: '主按钮悬停' },
  { name: '--mcc-color-primary-foreground', label: '主色前景', use: '主按钮文字' },
  { name: '--mcc-color-link', label: '链接色', use: '文本链接' },
  { name: '--mcc-color-ring', label: '焦点环', use: '键盘焦点环' },
  { name: '--mcc-color-sidebar-accent', label: '选中底', use: '侧栏选中项、当前标签' },
  { name: '--mcc-color-sidebar-accent-foreground', label: '选中前景', use: '选中项文字' },
] as const;

const FIXED_ROWS = [
  { label: '页面背景', value: 'var(--background)' },
  { label: '卡片表面', value: 'var(--card)' },
  { label: '正文文字', value: 'var(--foreground)' },
  { label: '成功', value: 'var(--mcc-color-success)' },
  { label: '警告', value: 'var(--mcc-color-warning)' },
  { label: '危险', value: 'var(--destructive)' },
] as const;

export function DomainPreview({ model }: { model: BrandingPreviewModel }): React.ReactElement {
  const baseDomain = (process.env.NEXT_PUBLIC_TENANT_BASE_DOMAIN ?? '').trim();
  const [origin, setOrigin] = useState('https://');
  const [port, setPort] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setOrigin(`${window.location.protocol}//`);
    setPort(window.location.port ? `:${window.location.port}` : '');
  }, []);

  const host = model.subdomain && baseDomain ? `${model.subdomain}.${baseDomain}${port}` : '';
  const url = host ? `${origin}${host}` : '';

  async function handleCopy(): Promise<void> {
    if (!url) {
      return;
    }
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div data-testid="branding-preview-domain" className="mx-auto max-w-2xl space-y-4">
      <div className="rounded-lg border border-border bg-card p-4">
        <p className="text-sm font-medium">租户访问地址</p>
        {model.subdomain ? (
          <>
            <div className="mt-3 flex flex-wrap items-center gap-2 rounded-md border border-border bg-muted/30 px-3 py-2">
              <code className="min-w-0 flex-1 truncate font-mono text-xs">
                {url || `https://${model.subdomain}.<租户主域名>`}
              </code>
              <Button type="button" size="sm" variant="outline" onClick={() => void handleCopy()}>
                {copied ? '已复制' : '复制'}
              </Button>
            </div>
            <p className="mt-2 text-xs text-muted-foreground">
              子域前缀：<span className="font-mono">{model.subdomain}</span>
              {' · '}完整地址由部署基域拼接，保存后生效。
            </p>
            {!baseDomain ? (
              <p className="mt-1 text-xs text-muted-foreground">
                当前未配置 NEXT_PUBLIC_TENANT_BASE_DOMAIN，预览显示占位域名。
              </p>
            ) : null}
          </>
        ) : (
          <p className="mt-2 text-xs text-muted-foreground">
            未配置子域前缀；租户仍可从主站登录，保存后不会生成独立访问地址。
          </p>
        )}
      </div>

      <div className="rounded-lg border border-border bg-card p-4">
        <p className="text-sm font-medium">生效范围</p>
        <ul className="mt-2 space-y-1 text-xs text-muted-foreground">
          <li>· 登录页、加入页、后台壳、移动壳的主按钮、链接、焦点环与选中态。</li>
          <li>· 主站首页、平台运营后台、打印与导出不跟随租户主题。</li>
        </ul>
      </div>
    </div>
  );
}

export function TokenListPreview({
  themePalette,
}: {
  themePalette: BrandingPreviewModel['themePalette'];
}): React.ReactElement {
  const scopeRef = useRef<HTMLDivElement>(null);
  const [values, setValues] = useState<Record<string, string>>({});

  useEffect(() => {
    const element = scopeRef.current;
    if (!element) {
      return;
    }
    const style = getComputedStyle(element);
    const next: Record<string, string> = {};
    for (const row of TOKEN_ROWS) {
      next[row.name] = style.getPropertyValue(row.name).trim();
    }
    setValues(next);
  }, [themePalette]);

  return (
    <div ref={scopeRef} data-testid="branding-token-list" className="mx-auto max-w-3xl space-y-4">
      <div className="overflow-hidden rounded-lg border border-border bg-card">
        <div className="border-b border-border px-4 py-3">
          <p className="text-sm font-medium">当前色板令牌（只读）</p>
          <p className="mt-1 text-xs text-muted-foreground">
            令牌名对应 packages/tokens/src/tokens.css；改色值需在代码中调整。
          </p>
        </div>
        <div className="divide-y divide-border">
          {TOKEN_ROWS.map((row) => (
            <div
              key={row.name}
              data-token-row
              className="grid grid-cols-[auto_minmax(0,1.2fr)_minmax(0,1.6fr)_auto] items-center gap-3 px-4 py-2.5"
            >
              <span
                aria-hidden
                className="size-6 rounded-full border border-border"
                style={{ backgroundColor: `var(${row.name})` }}
              />
              <div className="min-w-0">
                <p className="text-sm">{row.label}</p>
                <p className="truncate font-mono text-[11px] text-muted-foreground">{row.name}</p>
              </div>
              <p className="min-w-0 truncate text-xs text-muted-foreground">{row.use}</p>
              <code className="font-mono text-xs">{values[row.name] || '—'}</code>
            </div>
          ))}
        </div>
      </div>

      <div className="rounded-lg border border-border bg-card p-4">
        <p className="text-sm font-medium">固定颜色（不随主题变化）</p>
        <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
          {FIXED_ROWS.map((row) => (
            <div key={row.label} className="flex items-center gap-2">
              <span
                aria-hidden
                className="size-5 rounded border border-border"
                style={{ backgroundColor: row.value }}
              />
              <span className="text-xs text-muted-foreground">{row.label}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
