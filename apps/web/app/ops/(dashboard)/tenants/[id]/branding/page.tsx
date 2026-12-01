'use client';

import { use, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  tenantBrandingUpdateSchema,
  type ApiSchemas,
  type BrandingRightPanelModeValue,
} from '@mcc/shared';
import { PageFrame } from '@/components/admin/page-frame';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { InlineFeedback } from '@/components/ui/inline-feedback';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { opsApi } from '@/lib/ops/api';
import { opsSession } from '@/lib/ops/session';
import { apiErrorMessage, networkErrorMessage } from '@/lib/api-error';
import { useTransientMessage } from '@/lib/use-transient-message';

// 租户子域与品牌配置（product/租户.md R-租户-006 / design/租户.md §6.7）：
// 子域前缀、品牌、右栏策略、登录页说明、页脚与客服、加入企业入口；保存走 PUT 并回填空值。
// 图片上传不在本次范围，logo / 右栏图片先填路径或 URL。

type TenantBranding = ApiSchemas['TenantBrandingDto'];
type SubdomainCheck = ApiSchemas['TenantSubdomainCheckDto'];

interface BrandingForm {
  subdomain: string;
  displayName: string;
  logoPath: string;
  loginTitle: string;
  loginSubtitle: string;
  rightPanelMode: BrandingRightPanelModeValue;
  rightPanelImagePath: string;
  featureBullets: string;
  footerText: string;
  supportPhone: string;
  supportEmail: string;
  browserTitle: string;
  showJoinEntry: boolean;
}

const RIGHT_PANEL_OPTIONS = [
  { value: 'neutral', label: '中性品牌（logo + 企业名）' },
  { value: 'image', label: '自定义图片' },
  { value: 'hidden', label: '隐藏右栏' },
];

const toForm = (data: TenantBranding): BrandingForm => ({
  subdomain: data.subdomain ?? '',
  displayName: data.displayName,
  logoPath: data.logoPath ?? '',
  loginTitle: data.loginTitle,
  loginSubtitle: data.loginSubtitle,
  rightPanelMode: data.rightPanelMode,
  rightPanelImagePath: data.rightPanelImagePath ?? '',
  featureBullets: data.featureBullets.join('\n'),
  footerText: data.footerText,
  supportPhone: data.supportPhone,
  supportEmail: data.supportEmail,
  browserTitle: data.browserTitle,
  showJoinEntry: data.showJoinEntry,
});

const emptyToNull = (value: string): string | null => {
  const trimmed = value.trim();
  return trimmed === '' ? null : trimmed;
};

export default function OpsTenantBrandingPage({
  params,
}: {
  params: Promise<{ id: string }>;
}): React.ReactElement {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { id } = use(params);
  // Next 15 的 params 为 Promise，客户端组件用 use() 解包
  const tenantId = useMemo(() => id, [id]);
  const { message: feedback, tone: feedbackTone, show: showFeedback } = useTransientMessage();
  const [form, setForm] = useState<BrandingForm | null>(null);
  const [subdomainCheck, setSubdomainCheck] = useState<SubdomainCheck | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [uploading, setUploading] = useState<'logo' | 'right-panel' | null>(null);

  const brandingQuery = useQuery({
    queryKey: ['ops-tenant-branding', tenantId],
    enabled: tenantId !== '',
    queryFn: async (): Promise<TenantBranding> => {
      const { data, response } = await opsApi.GET('/api/v1/ops/tenants/{id}/branding', {
        params: { path: { id: tenantId } },
      });
      if (!response.ok || !data) {
        throw new Error('品牌配置加载失败');
      }
      return data;
    },
  });
  const branding = brandingQuery.data;

  // 保存后服务端会回填默认值（显示名 / 标题 / 浏览器标题），重新同步到表单
  useEffect(() => {
    if (branding) {
      setForm(toForm(branding));
    }
  }, [branding]);

  function update<K extends keyof BrandingForm>(key: K, value: BrandingForm[K]): void {
    setForm((prev) => (prev ? { ...prev, [key]: value } : prev));
  }

  async function handleCheckSubdomain(value: string): Promise<void> {
    const trimmed = value.trim();
    setSubdomainCheck(null);
    if (!trimmed) {
      return;
    }
    // 已保存的前缀在后端唯一性校验里仍会被判为占用，这里直接视为可用
    if (branding?.subdomain && trimmed === branding.subdomain) {
      setSubdomainCheck({ subdomain: trimmed, available: true });
      return;
    }
    try {
      const { data, response } = await opsApi.GET('/api/v1/ops/tenant-subdomains/check', {
        params: { query: { subdomain: trimmed } },
      });
      if (response.ok && data) {
        setSubdomainCheck(data);
      }
    } catch {
      setSubdomainCheck(null);
    }
  }

  async function handleUpload(kind: 'logo' | 'right-panel', file: File | undefined): Promise<void> {
    if (!file) {
      return;
    }
    const maxBytes = kind === 'logo' ? 256 * 1024 : 5 * 1024 * 1024;
    if (file.size > maxBytes) {
      showFeedback(kind === 'logo' ? 'Logo 不能超过 256KB' : '右栏图片不能超过 5MB', 'error');
      return;
    }
    setUploading(kind);
    try {
      const formData = new FormData();
      formData.append('kind', kind);
      formData.append('file', file);
      const token = opsSession.get();
      const response = await fetch(`/api/v1/ops/tenants/${tenantId}/branding/assets`, {
        method: 'POST',
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
        body: formData,
      });
      const data = (await response.json().catch(() => null)) as
        | { path?: string; message?: string }
        | null;
      if (!response.ok || !data?.path) {
        showFeedback(data?.message ?? '图片上传失败', 'error');
        return;
      }
      update(kind === 'logo' ? 'logoPath' : 'rightPanelImagePath', data.path);
      showFeedback('图片已上传，保存后生效');
    } catch {
      showFeedback(networkErrorMessage(), 'error');
    } finally {
      setUploading(null);
    }
  }

  async function handleSave(): Promise<void> {
    if (!form) {
      return;
    }
    const parsed = tenantBrandingUpdateSchema.safeParse({
      subdomain: emptyToNull(form.subdomain),
      displayName: form.displayName,
      logoPath: emptyToNull(form.logoPath),
      loginTitle: form.loginTitle,
      loginSubtitle: form.loginSubtitle,
      rightPanelMode: form.rightPanelMode,
      rightPanelImagePath: emptyToNull(form.rightPanelImagePath),
      featureBullets: form.featureBullets
        .split('\n')
        .map((item) => item.trim())
        .filter((item) => item !== '')
        .slice(0, 3),
      footerText: form.footerText,
      supportPhone: form.supportPhone,
      supportEmail: form.supportEmail,
      browserTitle: form.browserTitle,
      showJoinEntry: form.showJoinEntry,
    });
    if (!parsed.success) {
      showFeedback(parsed.error.issues[0]?.message ?? '输入不合法', 'error');
      return;
    }

    setSubmitting(true);
    try {
      const { error: apiError, response } = await opsApi.PUT('/api/v1/ops/tenants/{id}/branding', {
        params: { path: { id: tenantId } },
        body: parsed.data,
      });
      if (!response.ok) {
        showFeedback(apiErrorMessage(apiError, response.status), 'error');
        return;
      }
      showFeedback('品牌与域名已保存');
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['ops-tenant-branding', tenantId] }),
        queryClient.invalidateQueries({ queryKey: ['ops-tenant', tenantId] }),
      ]);
    } catch {
      showFeedback(networkErrorMessage(), 'error');
    } finally {
      setSubmitting(false);
    }
  }

  if (brandingQuery.isError) {
    return <p className="text-sm text-destructive">加载失败，请稍后重试</p>;
  }
  if (!form) {
    return <p className="text-sm text-muted-foreground">加载中…</p>;
  }

  return (
    <PageFrame
      title={branding ? `品牌与域名（${branding.displayName}）` : '品牌与域名'}
      actions={
        <>
          <Button type="button" onClick={() => void handleSave()} disabled={submitting}>
            {submitting ? '保存中…' : '保存'}
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={() => router.push(`/ops/tenants/${tenantId}`)}
          >
            返回详情
          </Button>
        </>
      }
    >
      <div className="space-y-5">
        <InlineFeedback text={feedback} tone={feedbackTone} />

        <section className="rounded-lg border border-border bg-card p-4">
          <h2 className="text-sm font-medium">子域</h2>
          <div className="mt-3 space-y-2">
            <Label htmlFor="subdomain">子域前缀</Label>
            <Input
              id="subdomain"
              value={form.subdomain}
              disabled={Boolean(brandingQuery.data?.subdomain)}
              onChange={(event) => update('subdomain', event.target.value)}
              onBlur={(event) => void handleCheckSubdomain(event.target.value)}
              placeholder="如 meihao（留空表示不启用子域）"
              className="max-w-sm"
            />
            <p className="text-xs text-muted-foreground">
              {brandingQuery.data?.subdomain
                ? '子域前缀创建后不可修改；如需调整请联系平台管理员另行处理。'
                : '3–20 位小写字母、数字或连字符，首尾须为字母或数字；保存后即锁定，完整访问地址由平台基域拼出。'}
            </p>
            {subdomainCheck ? (
              subdomainCheck.available ? (
                <p className="text-xs text-muted-foreground">前缀可用</p>
              ) : (
                <p className="text-xs text-destructive">
                  {subdomainCheck.reason ?? '子域前缀不可用'}
                </p>
              )
            ) : null}
          </div>
        </section>

        <section className="rounded-lg border border-border bg-card p-4">
          <h2 className="text-sm font-medium">品牌</h2>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="displayName">企业显示名</Label>
              <Input
                id="displayName"
                value={form.displayName}
                onChange={(event) => update('displayName', event.target.value)}
                placeholder="留空取租户名称"
              />
              <p className="text-xs text-muted-foreground">≤60 字；默认取租户名称。</p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="logoPath">Logo 路径</Label>
              <Input
                id="logoPath"
                value={form.logoPath}
                onChange={(event) => update('logoPath', event.target.value)}
                placeholder="/uploads/tenant-branding/xxx/logo.png"
                className="font-mono text-xs"
              />
              <input
                type="file"
                accept="image/png"
                disabled={uploading !== null}
                onChange={(event) => void handleUpload('logo', event.target.files?.[0])}
                className="block w-full text-xs text-muted-foreground file:mr-3 file:rounded-md file:border file:border-border file:bg-background file:px-3 file:py-1.5 file:text-xs"
              />
              <p className="text-xs text-muted-foreground">
                只收 PNG、≤256KB；上传后回填路径，也可手动填写受控路径 / URL。
              </p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="loginTitle">登录标题</Label>
              <Input
                id="loginTitle"
                value={form.loginTitle}
                onChange={(event) => update('loginTitle', event.target.value)}
                placeholder="登录"
              />
              <p className="text-xs text-muted-foreground">≤30 字；默认「登录」。</p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="loginSubtitle">登录副标题</Label>
              <Input
                id="loginSubtitle"
                value={form.loginSubtitle}
                onChange={(event) => update('loginSubtitle', event.target.value)}
                placeholder="留空取企业显示名"
              />
              <p className="text-xs text-muted-foreground">≤60 字；默认企业显示名。</p>
            </div>
          </div>
        </section>

        <section className="rounded-lg border border-border bg-card p-4">
          <h2 className="text-sm font-medium">右栏</h2>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="rightPanelMode">右栏策略</Label>
              <Select
                id="rightPanelMode"
                value={form.rightPanelMode}
                onChange={(value) =>
                  update('rightPanelMode', value as BrandingRightPanelModeValue)
                }
                options={RIGHT_PANEL_OPTIONS}
                className="h-8 w-full"
              />
              <p className="text-xs text-muted-foreground">
                租户登录页不显示平台 3D 舞台与包装行业文案。
              </p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="rightPanelImagePath">右栏图片路径</Label>
              <Input
                id="rightPanelImagePath"
                value={form.rightPanelImagePath}
                onChange={(event) => update('rightPanelImagePath', event.target.value)}
                placeholder="/uploads/tenant-branding/xxx/panel.jpg"
                className="font-mono text-xs"
              />
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                disabled={uploading !== null}
                onChange={(event) => void handleUpload('right-panel', event.target.files?.[0])}
                className="block w-full text-xs text-muted-foreground file:mr-3 file:rounded-md file:border file:border-border file:bg-background file:px-3 file:py-1.5 file:text-xs"
              />
              <p className="text-xs text-muted-foreground">
                收 JPG / PNG / WebP、≤5MB；上传后回填路径，策略为「自定义图片」时使用。
              </p>
            </div>
          </div>
        </section>

        <section className="rounded-lg border border-border bg-card p-4">
          <h2 className="text-sm font-medium">登录页说明</h2>
          <div className="mt-3 space-y-2">
            <Label htmlFor="featureBullets">说明条目（每行一条，最多 3 条）</Label>
            <Textarea
              id="featureBullets"
              value={form.featureBullets}
              onChange={(event) => update('featureBullets', event.target.value)}
              placeholder={'如：原材料与成品统一管理\n按单核算材料成本'}
              rows={4}
            />
            <p className="text-xs text-muted-foreground">0–3 条，每条 ≤40 字；留空则不显示。</p>
          </div>
        </section>

        <section className="rounded-lg border border-border bg-card p-4">
          <h2 className="text-sm font-medium">页脚与客服</h2>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="footerText">页脚版权</Label>
              <Input
                id="footerText"
                value={form.footerText}
                onChange={(event) => update('footerText', event.target.value)}
                placeholder="© 2026 企业名称"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="supportPhone">客服电话</Label>
              <Input
                id="supportPhone"
                value={form.supportPhone}
                onChange={(event) => update('supportPhone', event.target.value)}
                placeholder="可选"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="supportEmail">客服邮箱</Label>
              <Input
                id="supportEmail"
                value={form.supportEmail}
                onChange={(event) => update('supportEmail', event.target.value)}
                placeholder="可选"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="browserTitle">浏览器标题</Label>
              <Input
                id="browserTitle"
                value={form.browserTitle}
                onChange={(event) => update('browserTitle', event.target.value)}
                placeholder="留空取企业显示名"
              />
              <p className="text-xs text-muted-foreground">≤40 字；显示在浏览器标签。</p>
            </div>
          </div>
          <p className="mt-3 text-xs text-muted-foreground">页脚固定保留「技术支持：合拍」。</p>
        </section>

        <section className="rounded-lg border border-border bg-card p-4">
          <h2 className="text-sm font-medium">加入企业入口</h2>
          <div className="mt-3 flex items-start gap-2">
            <Checkbox
              id="showJoinEntry"
              checked={form.showJoinEntry}
              onCheckedChange={(checked) => update('showJoinEntry', checked === true)}
            />
            <div className="space-y-1">
              <Label htmlFor="showJoinEntry" className="text-sm">
                在租户登录页显示「加入企业」
              </Label>
              <p className="text-xs text-muted-foreground">
                只控制登录页入口显隐，不控制邀请能力本身。
              </p>
            </div>
          </div>
        </section>

        <section className="rounded-lg border border-border bg-card p-4">
          <h2 className="text-sm font-medium">登录页预览</h2>
          <div className="mt-3 grid gap-4 sm:grid-cols-2">
            <div className="rounded-lg border border-border bg-background p-4">
              <p className="text-sm font-semibold">{form.loginTitle || '登录'}</p>
              <p className="mt-1 text-xs text-muted-foreground">
                {form.loginSubtitle || form.displayName || '企业显示名'}
              </p>
              <div className="mt-3 space-y-1 text-xs text-muted-foreground">
                {form.featureBullets
                  .split('\n')
                  .map((item) => item.trim())
                  .filter(Boolean)
                  .slice(0, 3)
                  .map((item) => (
                    <p key={item}>· {item}</p>
                  ))}
              </div>
              <p className="mt-4 text-[11px] text-muted-foreground">
                {form.footerText || `© ${new Date().getFullYear()} ${form.displayName || '企业名称'}`}
                {' · 技术支持：合拍'}
              </p>
            </div>
            <div className="grid place-items-center rounded-lg border border-border bg-muted/40 p-4 text-center">
              {form.rightPanelMode === 'hidden' ? (
                <p className="text-xs text-muted-foreground">右栏隐藏</p>
              ) : form.rightPanelMode === 'image' && form.rightPanelImagePath ? (
                <img
                  src={form.rightPanelImagePath}
                  alt=""
                  className="max-h-32 w-full rounded-md object-cover"
                />
              ) : (
                <div>
                  <p className="text-sm font-medium">{form.displayName || '企业名称'}</p>
                  <p className="mt-1 text-xs text-muted-foreground">欢迎登录</p>
                </div>
              )}
            </div>
          </div>
        </section>
      </div>
    </PageFrame>
  );
}
