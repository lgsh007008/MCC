'use client';

import * as React from 'react';
import Link from 'next/link';
import { use, useEffect, useMemo, useState } from 'react';
import { LoginPreview, JoinPreview } from '@/components/ops/branding-preview/auth-previews';
import { DomainPreview, TokenListPreview } from '@/components/ops/branding-preview/meta-previews';
import { AdminPreview, MobilePreview } from '@/components/ops/branding-preview/shell-previews';
import {
  PreviewShell,
  type PreviewDevice,
  type PreviewScene,
} from '@/components/ops/branding-preview/preview-shell';
import { toPreviewModel } from '@/lib/branding-form';
import {
  readBrandingPreviewDraft,
  type BrandingPreviewDraft,
} from '@/lib/branding-preview-draft';

// 品牌只读预览页（design/租户.md §7 / product/租户.md R-租户-006）：
// 从编辑页写入的本地草稿读取，覆盖登录 / 加入 / 后台 / 移动 / 域名与令牌；
// 不调用业务接口、不写数据库，也不改变线上配置。

export default function OpsTenantBrandingPreviewPage({
  params,
}: {
  params: Promise<{ id: string }>;
}): React.ReactElement {
  const { id } = use(params);
  const [draft, setDraft] = useState<BrandingPreviewDraft | null | undefined>(undefined);
  const [scene, setScene] = useState<PreviewScene>('login');
  const [device, setDevice] = useState<PreviewDevice>('desktop');

  useEffect(() => {
    setDraft(readBrandingPreviewDraft(id));
  }, [id]);

  const model = useMemo(
    () => (draft ? toPreviewModel(draft.form, draft.tenantName) : null),
    [draft],
  );

  if (draft === undefined) {
    return <p className="p-4 text-sm text-muted-foreground">读取预览草稿…</p>;
  }

  if (!draft || !model) {
    return (
      <div className="mx-auto max-w-lg rounded-lg border border-border bg-card p-6">
        <p className="text-sm font-medium">没有可预览的草稿</p>
        <p className="mt-2 text-xs text-muted-foreground">
          草稿可能已过期或已被清除。请回到品牌编辑页，调整后点击底部「预览」重新打开。
        </p>
        <Link
          href={`/ops/tenants/${id}/branding`}
          className="mt-4 inline-flex h-8 items-center rounded-lg bg-primary px-3 text-sm font-medium text-primary-foreground"
        >
          返回编辑
        </Link>
      </div>
    );
  }

  const savedAtLabel = new Date(draft.savedAt).toLocaleString('zh-CN', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });

  return (
    <div className="flex h-full min-h-0 flex-col">
      <PreviewShell
        tenantId={id}
        tenantName={draft.tenantName || model.displayName}
        savedAtLabel={savedAtLabel}
        draft
        scene={scene}
        onSceneChange={setScene}
        device={device}
        onDeviceChange={setDevice}
        showDeviceToggle={scene === 'login' || scene === 'join'}
      >
        <div
          data-tenant-theme={model.themePalette}
          className="min-h-[560px] rounded-lg border border-border bg-muted/20 p-4"
        >
          {scene === 'login' ? <LoginPreview model={model} device={device} /> : null}
          {scene === 'join' ? <JoinPreview model={model} device={device} /> : null}
          {scene === 'admin' ? <AdminPreview model={model} /> : null}
          {scene === 'mobile' ? <MobilePreview model={model} /> : null}
          {scene === 'meta' ? (
            <div className="space-y-6">
              <DomainPreview model={model} />
              <TokenListPreview themePalette={model.themePalette} />
            </div>
          ) : null}
        </div>
      </PreviewShell>
    </div>
  );
}
