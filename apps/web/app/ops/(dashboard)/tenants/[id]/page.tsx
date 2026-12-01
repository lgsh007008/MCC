'use client';

import { use, useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  FEATURE_LABELS,
  tenantAdminCreateSchema,
  tenantAdminPhoneInputSchema,
  tenantAdminResetPasswordSchema,
  tenantExtensionCreateSchema,
  tenantExtensionUpdateSchema,
  tenantUpdateSchema,
  type ApiSchemas,
  type FeatureCode,
} from '@mcc/shared';
import { PageFrame } from '@/components/admin/page-frame';
import { usePageCrumb } from '@/components/admin/page-breadcrumb';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { useConfirm } from '@/components/ui/confirm-dialog';
import { InlineFeedback } from '@/components/ui/inline-feedback';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Textarea } from '@/components/ui/textarea';
import { opsApi } from '@/lib/ops/api';
import { apiErrorMessage, networkErrorMessage } from '@/lib/api-error';
import { useTransientMessage } from '@/lib/use-transient-message';

// 租户详情（design/租户.md §7）：信息条 + 功能区 + 管理员区 + 操作区。
type TenantDetail = ApiSchemas['TenantDetailDto'];
type TenantAdminList = ApiSchemas['TenantAdminListDto'];
type PlanList = ApiSchemas['PlanListDto'];
type ExtensionItem = ApiSchemas['TenantExtensionDto'];
type ExtensionList = ApiSchemas['TenantExtensionListDto'];
type NavSettingItem = ApiSchemas['TenantNavSettingDto'];
type PackageList = ApiSchemas['PackageListDto'];

// 行业包成员展示名（成员由服务端代码注册表反推，前端只做展示）
const MODULE_LABELS: Record<string, string> = {
  order: '销售单',
  customer: '客户档案',
  purchase: '采购单',
  supplier: '供应商',
  production: '生产与库存',
  finance: '财务',
  packaging: '包装设计',
};

const maskPhone = (phone: string | null): string =>
  phone ? `${phone.slice(0, 3)}****${phone.slice(-4)}` : '—';

const SOURCE_LABELS: Record<string, string> = {
  ops: '运营开通',
  self_register: '自助注册',
};

const EXTENSION_STATUS_LABELS: Record<string, string> = {
  active: '启用',
  disabled: '停用',
  archived: '归档',
};

export default function OpsTenantDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}): React.ReactElement {
  const router = useRouter();
  const searchParams = useSearchParams();
  const confirm = useConfirm();
  const queryClient = useQueryClient();
  const { id } = use(params);
  const { message: feedback, tone: feedbackTone, show: showFeedback, clear: clearFeedback } =
    useTransientMessage();
  const [dialogError, setDialogError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [editOpen, setEditOpen] = useState(false);
  const [editForm, setEditForm] = useState({ name: '', note: '' });
  const [planOpen, setPlanOpen] = useState(false);
  const [planId, setPlanId] = useState('');
  const [adminOpen, setAdminOpen] = useState(false);
  const [adminForm, setAdminForm] = useState({ username: '', phone: '', password: '' });
  const [resetTarget, setResetTarget] = useState<{ id: string; username: string } | null>(null);
  const [resetPassword, setResetPassword] = useState('');
  const [phoneTarget, setPhoneTarget] = useState<{ id: string; username: string } | null>(null);
  const [phoneValue, setPhoneValue] = useState('');
  const [extensionOpen, setExtensionOpen] = useState(false);
  const [extensionForm, setExtensionForm] = useState({
    name: '',
    moduleKey: '',
    extensionCode: '',
    defaultSort: '0',
    note: '',
  });
  const [editExtension, setEditExtension] = useState<ExtensionItem | null>(null);
  const [editExtensionForm, setEditExtensionForm] = useState({ name: '', defaultSort: '0', note: '' });
  const [navOpen, setNavOpen] = useState(false);
  const [navForm, setNavForm] = useState<NavSettingItem[]>([]);
  const [packageOpen, setPackageOpen] = useState(false);
  const [packageForm, setPackageForm] = useState({
    packageKey: '',
    moduleKeys: new Set<string>(),
  });
  const [defaultOpen, setDefaultOpen] = useState(false);
  const [defaultModule, setDefaultModule] = useState('');

  // Next 15 的 params 为 Promise，客户端组件用 use() 解包
  const resolvedId = useMemo(() => id, [id]);
  const adminMissing = searchParams.get('admin') === 'missing';

  useEffect(() => {
    if (adminMissing) {
      showFeedback('租户已开通，但首管理员未创建，请补建管理员。', 'error');
    }
  }, [adminMissing, showFeedback]);

  const detailQuery = useQuery({
    queryKey: ['ops-tenant', resolvedId],
    enabled: resolvedId !== '',
    queryFn: async (): Promise<TenantDetail> => {
      const { data, response } = await opsApi.GET('/api/v1/ops/tenants/{id}', {
        params: { path: { id: resolvedId } },
      });
      if (!response.ok || !data) {
        throw new Error('加载失败，请稍后重试');
      }
      return data;
    },
  });
  const detail = detailQuery.data;
  usePageCrumb(detail ? [{ title: detail.code }] : []);

  const plansQuery = useQuery({
    queryKey: ['ops-plans'],
    queryFn: async (): Promise<PlanList> => {
      const { data, response } = await opsApi.GET('/api/v1/ops/plans');
      if (!response.ok || !data) {
        throw new Error('套餐加载失败');
      }
      return data;
    },
  });
  const plans = plansQuery.data?.items ?? [];

  const adminsQuery = useQuery({
    queryKey: ['ops-tenant-admins', resolvedId],
    enabled: resolvedId !== '',
    queryFn: async (): Promise<TenantAdminList> => {
      const { data, response } = await opsApi.GET('/api/v1/ops/tenants/{tenantId}/admins', {
        params: { path: { tenantId: resolvedId } },
      });
      if (!response.ok || !data) {
        throw new Error('管理员加载失败');
      }
      return data;
    },
  });
  const admins = adminsQuery.data?.items ?? [];

  const countsQuery = useQuery({
    queryKey: ['ops-tenant-account-counts', resolvedId],
    enabled: resolvedId !== '',
    queryFn: async (): Promise<number> => {
      const { data, response } = await opsApi.GET('/api/v1/ops/tenant-account-counts', {
        params: { query: { tenantIds: resolvedId } },
      });
      if (!response.ok || !data) {
        return 0;
      }
      return data.items[0]?.accountCount ?? 0;
    },
  });

  const extensionsQuery = useQuery({
    queryKey: ['ops-tenant-extensions', resolvedId],
    enabled: resolvedId !== '',
    queryFn: async (): Promise<ExtensionList> => {
      const { data, response } = await opsApi.GET('/api/v1/ops/tenants/{tenantId}/extensions', {
        params: { path: { tenantId: resolvedId } },
      });
      if (!response.ok || !data) {
        throw new Error('扩展功能加载失败');
      }
      return data;
    },
  });
  const extensions = extensionsQuery.data?.items ?? [];

  const registerableModulesQuery = useQuery({
    queryKey: ['ops-tenant-extension-modules', resolvedId],
    enabled: resolvedId !== '',
    queryFn: async (): Promise<ApiSchemas['TenantExtensionModuleListDto']> => {
      const { data, response } = await opsApi.GET(
        '/api/v1/ops/tenants/{tenantId}/extension-modules',
        { params: { path: { tenantId: resolvedId } } },
      );
      if (!response.ok || !data) {
        throw new Error('可登记模块加载失败');
      }
      return data;
    },
  });
  const registerableModules = registerableModulesQuery.data?.items ?? [];

  const activeExtensions = extensions.filter((item) => item.status === 'active');
  const defaultModuleLabel =
    activeExtensions.find((item) => item.moduleKey === detail?.defaultModuleKey)?.name ??
    (detail?.defaultModuleKey ? detail.defaultModuleKey : '未设置（登录进首页）');
  const defaultModuleOptions = [
    { value: '', label: '不设置（登录进首页）' },
    ...activeExtensions.map((item) => ({ value: item.moduleKey, label: item.name })),
  ];

  const navSettingsQuery = useQuery({
    queryKey: ['ops-tenant-nav-settings', resolvedId],
    enabled: resolvedId !== '',
    queryFn: async (): Promise<ApiSchemas['TenantNavSettingsDto']> => {
      const { data, response } = await opsApi.GET('/api/v1/ops/tenants/{tenantId}/nav-settings', {
        params: { path: { tenantId: resolvedId } },
      });
      if (!response.ok || !data) {
        throw new Error('菜单设置加载失败');
      }
      return data;
    },
  });
  const navSettings = navSettingsQuery.data?.items ?? [];

  const packagesQuery = useQuery({
    queryKey: ['ops-packages'],
    queryFn: async (): Promise<PackageList> => {
      const { data, response } = await opsApi.GET('/api/v1/ops/packages');
      if (!response.ok || !data) {
        throw new Error('行业包加载失败');
      }
      return data;
    },
  });
  const activePackages = (packagesQuery.data?.items ?? []).filter(
    (pkg) => pkg.status === 'active',
  );
  const selectedPackage = activePackages.find(
    (pkg) => pkg.packageKey === packageForm.packageKey,
  );

  const invalidate = async (): Promise<void> => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['ops-tenant', resolvedId] }),
      queryClient.invalidateQueries({ queryKey: ['ops-tenant-admins', resolvedId] }),
      queryClient.invalidateQueries({ queryKey: ['ops-tenant-account-counts', resolvedId] }),
      queryClient.invalidateQueries({ queryKey: ['ops-tenant-extensions', resolvedId] }),
      queryClient.invalidateQueries({ queryKey: ['ops-tenant-nav-settings', resolvedId] }),
      queryClient.invalidateQueries({ queryKey: ['ops-tenants'] }),
    ]);
  };

  async function handleEdit(event: React.FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setDialogError(null);
    const parsed = tenantUpdateSchema.safeParse(editForm);
    if (!parsed.success) {
      setDialogError(parsed.error.issues[0]?.message ?? '输入不合法');
      return;
    }
    setSubmitting(true);
    try {
      const { error: apiError, response } = await opsApi.PUT('/api/v1/ops/tenants/{id}', {
        params: { path: { id: resolvedId } },
        body: parsed.data,
      });
      if (!response.ok) {
        setDialogError(apiErrorMessage(apiError, response.status));
        return;
      }
      setEditOpen(false);
      showFeedback('租户信息已更新');
      await invalidate();
    } catch {
      setDialogError(networkErrorMessage());
    } finally {
      setSubmitting(false);
    }
  }

  async function handleChangePlan(event: React.FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setDialogError(null);
    setSubmitting(true);
    try {
      const { data, error: apiError, response } = await opsApi.PUT(
        '/api/v1/ops/tenants/{id}/plan',
        {
          params: { path: { id: resolvedId } },
          body: { planId },
        },
      );
      if (!response.ok || !data) {
        setDialogError(apiErrorMessage(apiError, response.status));
        return;
      }
      setPlanOpen(false);
      showFeedback(
        `套餐已切换；新增功能 ${data.added.length} 项，关闭功能 ${data.removed.length} 项。`,
      );
      await invalidate();
    } catch {
      setDialogError(networkErrorMessage());
    } finally {
      setSubmitting(false);
    }
  }

  async function handleToggleStatus(): Promise<void> {
    if (!detail) {
      return;
    }
    clearFeedback();
    const nextStatus = detail.status === 'active' ? 'suspended' : 'active';
    if (nextStatus === 'suspended') {
      const ok = await confirm({
        title: '停用租户',
        description: `停用「${detail.name}」后，该租户全部账号立即退出登录且无法登录。`,
        confirmText: '停用',
        tone: 'danger',
      });
      if (!ok) {
        return;
      }
    }
    try {
      const { error: apiError, response } = await opsApi.PATCH(
        '/api/v1/ops/tenants/{id}/status',
        {
          params: { path: { id: resolvedId } },
          body: { status: nextStatus },
        },
      );
      if (!response.ok) {
        showFeedback(apiErrorMessage(apiError, response.status), 'error');
        return;
      }
      showFeedback(nextStatus === 'active' ? '租户已启用' : '租户已停用');
      await invalidate();
    } catch {
      showFeedback(networkErrorMessage(), 'error');
    }
  }

  async function handleCreateAdmin(event: React.FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setDialogError(null);
    const parsed = tenantAdminCreateSchema.safeParse(adminForm);
    if (!parsed.success) {
      setDialogError(parsed.error.issues[0]?.message ?? '输入不合法');
      return;
    }
    setSubmitting(true);
    try {
      const { error: apiError, response } = await opsApi.POST(
        '/api/v1/ops/tenants/{tenantId}/admins',
        {
          params: { path: { tenantId: resolvedId } },
          body: parsed.data,
        },
      );
      if (!response.ok) {
        setDialogError(apiErrorMessage(apiError, response.status));
        return;
      }
      setAdminOpen(false);
      setAdminForm({ username: '', phone: '', password: '' });
      showFeedback('管理员已创建，首次登录需修改初始密码');
      await invalidate();
    } catch {
      setDialogError(networkErrorMessage());
    } finally {
      setSubmitting(false);
    }
  }

  async function handleResetAdmin(event: React.FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (!resetTarget) {
      return;
    }
    setDialogError(null);
    const parsed = tenantAdminResetPasswordSchema.safeParse({ password: resetPassword });
    if (!parsed.success) {
      setDialogError(parsed.error.issues[0]?.message ?? '输入不合法');
      return;
    }
    setSubmitting(true);
    try {
      const { error: apiError, response } = await opsApi.POST(
        '/api/v1/ops/tenants/{tenantId}/admins/{userId}/reset-password',
        {
          params: { path: { tenantId: resolvedId, userId: resetTarget.id } },
          body: parsed.data,
        },
      );
      if (!response.ok) {
        setDialogError(apiErrorMessage(apiError, response.status));
        return;
      }
      setResetTarget(null);
      setResetPassword('');
      showFeedback('管理员密码已重置，该账号需重新登录并修改密码');
    } catch {
      setDialogError(networkErrorMessage());
    } finally {
      setSubmitting(false);
    }
  }

  async function handleUpdateAdminPhone(event: React.FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (!phoneTarget) {
      return;
    }
    setDialogError(null);
    const parsed = tenantAdminPhoneInputSchema.safeParse({ phone: phoneValue });
    if (!parsed.success) {
      setDialogError(parsed.error.issues[0]?.message ?? '输入不合法');
      return;
    }
    setSubmitting(true);
    try {
      const { error: apiError, response } = await opsApi.PATCH(
        '/api/v1/ops/tenants/{tenantId}/admins/{userId}/phone',
        {
          params: { path: { tenantId: resolvedId, userId: phoneTarget.id } },
          body: parsed.data,
        },
      );
      if (!response.ok) {
        setDialogError(apiErrorMessage(apiError, response.status));
        return;
      }
      setPhoneTarget(null);
      setPhoneValue('');
      showFeedback('管理员手机号已修改，该账号需用新手机号重新登录');
      await invalidate();
    } catch {
      setDialogError(networkErrorMessage());
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCreateExtension(event: React.FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setDialogError(null);
    const moduleMeta = registerableModules.find(
      (item) => item.moduleKey === extensionForm.moduleKey,
    );
    const parsed = tenantExtensionCreateSchema.safeParse({
      ...extensionForm,
      defaultGroup: moduleMeta?.defaultGroup ?? '',
    });
    if (!parsed.success) {
      setDialogError(parsed.error.issues[0]?.message ?? '输入不合法');
      return;
    }
    setSubmitting(true);
    try {
      const { error: apiError, response } = await opsApi.POST(
        '/api/v1/ops/tenants/{tenantId}/extensions',
        {
          params: { path: { tenantId: resolvedId } },
          body: parsed.data,
        },
      );
      if (!response.ok) {
        setDialogError(apiErrorMessage(apiError, response.status));
        return;
      }
      setExtensionOpen(false);
      showFeedback('扩展已登记');
      await invalidate();
    } catch {
      setDialogError(networkErrorMessage());
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSaveDefaultModule(): Promise<void> {
    setDialogError(null);
    setSubmitting(true);
    try {
      const { error: apiError, response } = await opsApi.PUT(
        '/api/v1/ops/tenants/{id}/default-module',
        {
          params: { path: { id: resolvedId } },
          body: { moduleKey: defaultModule === '' ? null : defaultModule },
        },
      );
      if (!response.ok) {
        setDialogError(apiErrorMessage(apiError, response.status));
        return;
      }
      setDefaultOpen(false);
      showFeedback('登录默认落地已更新，租户重新登录后生效');
      await invalidate();
    } catch {
      setDialogError(networkErrorMessage());
    } finally {
      setSubmitting(false);
    }
  }

  async function handleEditExtension(event: React.FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (!editExtension) {
      return;
    }
    setDialogError(null);
    const parsed = tenantExtensionUpdateSchema.safeParse(editExtensionForm);
    if (!parsed.success) {
      setDialogError(parsed.error.issues[0]?.message ?? '输入不合法');
      return;
    }
    setSubmitting(true);
    try {
      const { error: apiError, response } = await opsApi.PUT(
        '/api/v1/ops/tenants/{tenantId}/extensions/{extensionId}',
        {
          params: { path: { tenantId: resolvedId, extensionId: editExtension.id } },
          body: parsed.data,
        },
      );
      if (!response.ok) {
        setDialogError(apiErrorMessage(apiError, response.status));
        return;
      }
      setEditExtension(null);
      showFeedback('扩展已更新');
      await invalidate();
    } catch {
      setDialogError(networkErrorMessage());
    } finally {
      setSubmitting(false);
    }
  }

  async function handleToggleExtension(extension: ExtensionItem): Promise<void> {
    clearFeedback();
    const nextStatus = extension.status === 'active' ? 'disabled' : 'active';
    if (nextStatus === 'disabled') {
      const ok = await confirm({
        title: '停用扩展',
        description: `停用「${extension.name}」后，该租户将立即失去对应菜单入口与接口访问。`,
        confirmText: '停用',
        tone: 'danger',
      });
      if (!ok) {
        return;
      }
    }
    try {
      const { error: apiError, response } = await opsApi.PATCH(
        '/api/v1/ops/tenants/{tenantId}/extensions/{extensionId}/status',
        {
          params: { path: { tenantId: resolvedId, extensionId: extension.id } },
          body: { status: nextStatus },
        },
      );
      if (!response.ok) {
        showFeedback(apiErrorMessage(apiError, response.status), 'error');
        return;
      }
      showFeedback(nextStatus === 'active' ? '扩展已启用' : '扩展已停用');
      await invalidate();
    } catch {
      showFeedback(networkErrorMessage(), 'error');
    }
  }

  function openPackageDialog(): void {
    setDialogError(null);
    clearFeedback();
    const first = activePackages[0];
    setPackageForm({
      packageKey: first?.packageKey ?? '',
      moduleKeys: new Set(first?.moduleKeys ?? []),
    });
    setPackageOpen(true);
  }

  async function handleInstallPackage(event: React.FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setDialogError(null);
    const selected = activePackages.find((pkg) => pkg.packageKey === packageForm.packageKey);
    if (!selected) {
      setDialogError('请选择行业包');
      return;
    }
    const moduleKeys = selected.moduleKeys.filter((key) => packageForm.moduleKeys.has(key));
    if (moduleKeys.length === 0) {
      setDialogError('请至少选择一个模块');
      return;
    }
    setSubmitting(true);
    try {
      const { data, error: apiError, response } = await opsApi.POST(
        '/api/v1/ops/tenants/{tenantId}/packages',
        {
          params: { path: { tenantId: resolvedId } },
          body: { packageKey: selected.packageKey, moduleKeys },
        },
      );
      if (!response.ok || !data) {
        setDialogError(apiErrorMessage(apiError, response.status));
        return;
      }
      setPackageOpen(false);
      showFeedback(
        `行业包「${selected.name}」安装完成：新装 ${data.installed.length} 个模块，跳过 ${data.skipped.length} 个。`,
      );
      await invalidate();
    } catch {
      setDialogError(networkErrorMessage());
    } finally {
      setSubmitting(false);
    }
  }

  function openNavDialog(): void {
    setDialogError(null);
    clearFeedback();
    setNavForm(
      extensions
        .filter((extension) => extension.status === 'active')
        .map((extension) => {
          const saved = navSettings.find((item) => item.itemKey === extension.extensionCode);
          return {
            itemKey: extension.extensionCode,
            groupKey: saved?.groupKey ?? extension.defaultGroup ?? '',
            sort: saved?.sort ?? extension.defaultSort,
            visible: saved?.visible ?? true,
          };
        }),
    );
    setNavOpen(true);
  }

  async function handleSaveNav(event: React.FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setDialogError(null);
    setSubmitting(true);
    try {
      const { error: apiError, response } = await opsApi.PUT(
        '/api/v1/ops/tenants/{tenantId}/nav-settings',
        {
          params: { path: { tenantId: resolvedId } },
          body: { items: navForm },
        },
      );
      if (!response.ok) {
        setDialogError(apiErrorMessage(apiError, response.status));
        return;
      }
      setNavOpen(false);
      showFeedback('菜单设置已保存，租户重新登录后生效');
      await invalidate();
    } catch {
      setDialogError(networkErrorMessage());
    } finally {
      setSubmitting(false);
    }
  }

  if (detailQuery.isError) {
    return <p className="text-sm text-destructive">加载失败，请稍后重试</p>;
  }
  if (!detail) {
    return <p className="text-sm text-muted-foreground">加载中…</p>;
  }

  return (
    <PageFrame
      title={`${detail.code}（${detail.name}）`}
      actions={
        <>
          <Button
            type="button"
            onClick={() => {
              setDialogError(null);
              clearFeedback();
              setEditForm({ name: detail.name, note: detail.note });
              setEditOpen(true);
            }}
          >
            编辑
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              setDialogError(null);
              clearFeedback();
              setPlanId(detail.planId);
              setPlanOpen(true);
            }}
          >
            改套餐
          </Button>
          <Button
            type="button"
            variant={detail.status === 'active' ? 'destructive' : 'outline'}
            className="ml-2"
            onClick={() => void handleToggleStatus()}
          >
            {detail.status === 'active' ? '停用' : '启用'}
          </Button>
          <Button type="button" variant="outline" onClick={() => router.push('/ops/tenants')}>
            返回列表
          </Button>
        </>
      }
    >
      <div className="space-y-5">
        <InlineFeedback text={feedback} tone={feedbackTone} />

        <section className="rounded-lg border border-border bg-card p-4">
          <dl className="grid gap-3 text-sm sm:grid-cols-3">
            <div>
              <dt className="text-xs text-muted-foreground">租户编号</dt>
              <dd className="tabular-nums">{detail.code}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">子域前缀</dt>
              <dd className="tabular-nums">{detail.subdomain || '未设置'}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">套餐</dt>
              <dd>{detail.planName}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">状态</dt>
              <dd>{detail.status === 'active' ? '启用' : '停用'}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">来源</dt>
              <dd>{SOURCE_LABELS[detail.source] ?? detail.source}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">账号数 / 额度</dt>
              <dd className="tabular-nums">
                {countsQuery.data ?? 0} / {detail.maxAccounts}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">创建日期</dt>
              <dd className="tabular-nums">{detail.createdAt.slice(0, 10)}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">备注</dt>
              <dd>{detail.note || '—'}</dd>
            </div>
          </dl>
        </section>

        <section className="rounded-lg border border-border bg-card p-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-medium">有效功能</h2>
          </div>
          <p className="mt-2 text-sm text-muted-foreground">
            {detail.effectiveFeatures
              .map((code) => FEATURE_LABELS[code as FeatureCode] ?? code)
              .join('、')}
          </p>
        </section>

        <section className="rounded-lg border border-border bg-card p-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-medium">品牌与域名</h2>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => router.push(`/ops/tenants/${resolvedId}/branding`)}
            >
              配置品牌与域名
            </Button>
          </div>
          <p className="mt-2 text-sm text-muted-foreground">
            配置租户子域前缀、登录页品牌、右栏策略与「加入企业」入口；主站与运营后台保持平台品牌。
          </p>
        </section>

        <section className="rounded-lg border border-border bg-card p-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-medium">扩展功能</h2>
            <div className="flex gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={openPackageDialog}
                disabled={activePackages.length === 0}
              >
                安装行业包
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setDialogError(null);
                  clearFeedback();
                  setDefaultModule(detail.defaultModuleKey ?? '');
                  setDefaultOpen(true);
                }}
                disabled={activeExtensions.length === 0}
              >
                默认落地
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={openNavDialog}
                disabled={extensions.every((extension) => extension.status !== 'active')}
              >
                菜单设置
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setDialogError(null);
                  clearFeedback();
                  const first = registerableModules[0];
                  setExtensionForm({
                    name: '',
                    moduleKey: first?.moduleKey ?? '',
                    extensionCode: first
                      ? detail.code.toLowerCase().replace(/[^a-z0-9]/g, '') +
                        `_${first.moduleKey}`
                      : '',
                    defaultSort: String(first?.defaultSort ?? 0),
                    note: '',
                  });
                  setExtensionOpen(true);
                }}
              >
                登记扩展
              </Button>
            </div>
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            登录默认落地：{defaultModuleLabel}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            业务模块由「安装行业包」或手工登记开通；启用后租户重新登录即可见对应菜单，停用后接口同步拒绝。
          </p>
          <div className="mt-3">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>名称</TableHead>
                  <TableHead>扩展标识</TableHead>
                  <TableHead>模块</TableHead>
                  <TableHead>状态</TableHead>
                  <TableHead>排序</TableHead>
                  <TableHead className="text-right">操作</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {extensions.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className="text-muted-foreground">
                      未登记扩展
                    </TableCell>
                  </TableRow>
                ) : (
                  extensions.map((extension) => (
                    <TableRow key={extension.id}>
                      <TableCell>{extension.name}</TableCell>
                      <TableCell className="font-mono text-xs">{extension.extensionCode}</TableCell>
                      <TableCell>{extension.moduleKey}</TableCell>
                      <TableCell>{EXTENSION_STATUS_LABELS[extension.status] ?? extension.status}</TableCell>
                      <TableCell className="tabular-nums">{extension.defaultSort}</TableCell>
                      <TableCell>
                        <div className="flex justify-end gap-2">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              setDialogError(null);
                              clearFeedback();
                              setEditExtension(extension);
                              setEditExtensionForm({
                                name: extension.name,
                                defaultSort: String(extension.defaultSort),
                                note: extension.note,
                              });
                            }}
                          >
                            编辑
                          </Button>
                          <Button
                            type="button"
                            variant={extension.status === 'active' ? 'destructive' : 'outline'}
                            size="sm"
                            onClick={() => void handleToggleExtension(extension)}
                          >
                            {extension.status === 'active' ? '停用' : '启用'}
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </section>

        <section className="rounded-lg border border-border bg-card p-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-medium">管理员账号</h2>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setDialogError(null);
                clearFeedback();
                setAdminForm({ username: '', phone: '', password: '' });
                setAdminOpen(true);
              }}
            >
              补建管理员
            </Button>
          </div>
          <div className="mt-3 max-h-[320px] overflow-y-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>姓名</TableHead>
                  <TableHead>手机号</TableHead>
                  <TableHead>状态</TableHead>
                  <TableHead>创建日期</TableHead>
                  <TableHead className="text-right">操作</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {admins.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} className="text-muted-foreground">
                      暂无管理员
                    </TableCell>
                  </TableRow>
                ) : (
                  admins.map((admin) => (
                    <TableRow key={admin.id}>
                      <TableCell>{admin.username}</TableCell>
                      <TableCell className="tabular-nums">{maskPhone(admin.phone)}</TableCell>
                      <TableCell>{admin.status === 'active' ? '启用' : '停用'}</TableCell>
                      <TableCell className="tabular-nums">{admin.createdAt.slice(0, 10)}</TableCell>
                      <TableCell>
                        <div className="flex justify-end gap-2">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              setDialogError(null);
                              clearFeedback();
                              setResetTarget({ id: admin.id, username: admin.username });
                              setResetPassword('');
                            }}
                          >
                            重置密码
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              setDialogError(null);
                              clearFeedback();
                              setPhoneTarget({ id: admin.id, username: admin.username });
                              setPhoneValue(admin.phone ?? '');
                            }}
                          >
                            修改手机号
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </section>
      </div>

      <Dialog
        open={editOpen}
        onOpenChange={(open) => {
          if (!open) {
            setDialogError(null);
          }
          setEditOpen(open);
        }}
      >
        <DialogContent className="sm:max-w-[520px]">
          <DialogHeader>
            <DialogTitle>编辑租户</DialogTitle>
            <DialogDescription>{detail.code}</DialogDescription>
          </DialogHeader>
          <form className="space-y-3" onSubmit={(event) => void handleEdit(event)}>
            <div className="space-y-2">
              <Label htmlFor="editName">租户名称</Label>
              <Input
                id="editName"
                value={editForm.name}
                onChange={(event) => setEditForm({ ...editForm, name: event.target.value })}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="editNote">备注</Label>
              <Textarea
                id="editNote"
                value={editForm.note}
                onChange={(event) => setEditForm({ ...editForm, note: event.target.value })}
              />
            </div>
            <InlineFeedback text={dialogError} tone="error" />
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setEditOpen(false);
                  setDialogError(null);
                }}
              >
                取消
              </Button>
              <Button type="submit" disabled={submitting}>
                {submitting ? '保存中…' : '保存'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog
        open={planOpen}
        onOpenChange={(open) => {
          if (!open) {
            setDialogError(null);
          }
          setPlanOpen(open);
        }}
      >
        <DialogContent className="sm:max-w-[520px]">
          <DialogHeader>
            <DialogTitle>修改套餐</DialogTitle>
            <DialogDescription>仅可切换到启用中的套餐；存量账号不强制停用。</DialogDescription>
          </DialogHeader>
          <form className="space-y-3" onSubmit={(event) => void handleChangePlan(event)}>
            <div className="space-y-2">
              <Label htmlFor="planSelect">套餐</Label>
              <Select
                id="planSelect"
                value={planId}
                onChange={setPlanId}
                options={plans
                  .filter((plan) => plan.status === 'active')
                  .map((plan) => ({
                    value: plan.id,
                    label: `${plan.name}（额度 ${plan.maxAccounts}）`,
                  }))}
                className="w-full"
              />
            </div>
            <InlineFeedback text={dialogError} tone="error" />
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setPlanOpen(false);
                  setDialogError(null);
                }}
              >
                取消
              </Button>
              <Button type="submit" disabled={submitting}>
                {submitting ? '保存中…' : '保存'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog
        open={defaultOpen}
        onOpenChange={(open) => {
          if (!open) {
            setDialogError(null);
          }
          setDefaultOpen(open);
        }}
      >
        <DialogContent className="sm:max-w-[420px]">
          <DialogHeader>
            <DialogTitle>登录默认落地</DialogTitle>
            <DialogDescription>
              平台统一配置；未设置、模块停用或账号无权限时，登录后进入首页。
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="defaultModule">默认落地模块</Label>
            <Select
              id="defaultModule"
              value={defaultModule}
              onChange={setDefaultModule}
              options={defaultModuleOptions}
              className="w-full"
            />
          </div>
          <InlineFeedback text={dialogError} tone="error" />
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setDefaultOpen(false);
                setDialogError(null);
              }}
            >
              取消
            </Button>
            <Button
              type="button"
              onClick={() => void handleSaveDefaultModule()}
              disabled={submitting}
            >
              {submitting ? '保存中…' : '保存'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={extensionOpen}
        onOpenChange={(open) => {
          if (!open) {
            setDialogError(null);
          }
          setExtensionOpen(open);
        }}
      >
        <DialogContent className="sm:max-w-[520px]">
          <DialogHeader>
            <DialogTitle>登记扩展</DialogTitle>
            <DialogDescription>
              为 {detail.code} 登记业务模块扩展；同一模块只能有一个启用中的扩展。
            </DialogDescription>
          </DialogHeader>
          <form className="space-y-3" onSubmit={(event) => void handleCreateExtension(event)}>
            <div className="space-y-2">
              <Label htmlFor="extensionName">名称</Label>
              <Input
                id="extensionName"
                value={extensionForm.name}
                onChange={(event) =>
                  setExtensionForm({ ...extensionForm, name: event.target.value })
                }
                placeholder="如：销售单"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="extensionModule">模块</Label>
              <Select
                id="extensionModule"
                value={extensionForm.moduleKey}
                onChange={(value) => {
                  const meta = registerableModules.find((item) => item.moduleKey === value);
                  setExtensionForm((prev) => ({
                    ...prev,
                    moduleKey: value,
                    defaultSort: String(meta?.defaultSort ?? 0),
                    extensionCode:
                      detail.code.toLowerCase().replace(/[^a-z0-9]/g, '') + `_${value}`,
                  }));
                }}
                options={registerableModules.map((item) => ({
                  value: item.moduleKey,
                  label: item.name,
                }))}
                disabled={registerableModules.length === 0}
                className="w-full"
              />
              {registerableModules.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  当前租户没有可手工登记的模块；如需开通，请使用「安装行业包」或由平台调整模块适用范围。
                </p>
              ) : null}
            </div>
            <div className="space-y-2">
              <Label htmlFor="extensionCode">扩展标识</Label>
              <Input
                id="extensionCode"
                value={extensionForm.extensionCode}
                onChange={(event) =>
                  setExtensionForm({ ...extensionForm, extensionCode: event.target.value })
                }
                className="font-mono"
              />
              <p className="text-xs text-muted-foreground">小写字母、数字与下划线，租户内唯一。</p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="extensionSort">默认排序</Label>
              <Input
                id="extensionSort"
                inputMode="numeric"
                value={extensionForm.defaultSort}
                onChange={(event) =>
                  setExtensionForm({ ...extensionForm, defaultSort: event.target.value })
                }
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="extensionNote">备注</Label>
              <Textarea
                id="extensionNote"
                value={extensionForm.note}
                onChange={(event) =>
                  setExtensionForm({ ...extensionForm, note: event.target.value })
                }
              />
            </div>
            <InlineFeedback text={dialogError} tone="error" />
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setExtensionOpen(false);
                  setDialogError(null);
                }}
              >
                取消
              </Button>
              <Button type="submit" disabled={submitting || extensionForm.moduleKey === ''}>
                {submitting ? '保存中…' : '保存'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog
        open={editExtension !== null}
        onOpenChange={(open) => {
          if (!open) {
            setEditExtension(null);
            setDialogError(null);
          }
        }}
      >
        <DialogContent className="sm:max-w-[520px]">
          <DialogHeader>
            <DialogTitle>编辑扩展</DialogTitle>
            <DialogDescription>{editExtension?.extensionCode}</DialogDescription>
          </DialogHeader>
          <form className="space-y-3" onSubmit={(event) => void handleEditExtension(event)}>
            <div className="space-y-2">
              <Label htmlFor="editExtensionName">名称</Label>
              <Input
                id="editExtensionName"
                value={editExtensionForm.name}
                onChange={(event) =>
                  setEditExtensionForm({ ...editExtensionForm, name: event.target.value })
                }
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="editExtensionSort">默认排序</Label>
              <Input
                id="editExtensionSort"
                inputMode="numeric"
                value={editExtensionForm.defaultSort}
                onChange={(event) =>
                  setEditExtensionForm({ ...editExtensionForm, defaultSort: event.target.value })
                }
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="editExtensionNote">备注</Label>
              <Textarea
                id="editExtensionNote"
                value={editExtensionForm.note}
                onChange={(event) =>
                  setEditExtensionForm({ ...editExtensionForm, note: event.target.value })
                }
              />
            </div>
            <InlineFeedback text={dialogError} tone="error" />
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setEditExtension(null);
                  setDialogError(null);
                }}
              >
                取消
              </Button>
              <Button type="submit" disabled={submitting}>
                {submitting ? '保存中…' : '保存'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog
        open={packageOpen}
        onOpenChange={(open) => {
          if (!open) {
            setDialogError(null);
          }
          setPackageOpen(open);
        }}
      >
        <DialogContent className="sm:max-w-[560px]">
          <DialogHeader>
            <DialogTitle>安装行业包</DialogTitle>
            <DialogDescription>
              按包内模块为 {detail.code} 登记扩展；已有启用中的同模块会跳过，停用后重新安装可恢复。
            </DialogDescription>
          </DialogHeader>
          <form className="space-y-3" onSubmit={(event) => void handleInstallPackage(event)}>
            {activePackages.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                暂无启用中的行业包，请先在「行业包」页创建或启用。
              </p>
            ) : (
              <>
                <div className="space-y-2">
                  <Label htmlFor="packageSelect">行业包</Label>
                  <Select
                    id="packageSelect"
                    value={packageForm.packageKey}
                    onChange={(value) => {
                      const pkg = activePackages.find((item) => item.packageKey === value);
                      setPackageForm({
                        packageKey: value,
                        moduleKeys: new Set(pkg?.moduleKeys ?? []),
                      });
                    }}
                    options={activePackages.map((pkg) => ({
                      value: pkg.packageKey,
                      label: `${pkg.name}（${pkg.moduleKeys.length} 个模块）`,
                    }))}
                    className="w-full"
                  />
                </div>
                <div className="space-y-2">
                  <Label>包内模块（可只装子集）</Label>
                  {selectedPackage ? (
                    <div className="space-y-2">
                      {selectedPackage.moduleKeys.map((key) => (
                        <label
                          key={key}
                          className="flex items-center gap-2 rounded-md border border-border px-3 py-2 text-sm"
                        >
                          <Checkbox
                            checked={packageForm.moduleKeys.has(key)}
                            onCheckedChange={(value) => {
                              setPackageForm((prev) => {
                                const next = new Set(prev.moduleKeys);
                                if (value === true) {
                                  next.add(key);
                                } else {
                                  next.delete(key);
                                }
                                return { ...prev, moduleKeys: next };
                              });
                            }}
                          />
                          <span>{MODULE_LABELS[key] ?? key}</span>
                          <span className="font-mono text-xs text-muted-foreground">{key}</span>
                        </label>
                      ))}
                      {selectedPackage.moduleKeys.length === 0 ? (
                        <p className="text-sm text-muted-foreground">该包暂无成员模块。</p>
                      ) : null}
                    </div>
                  ) : (
                    <p className="text-sm text-muted-foreground">该包暂无成员模块。</p>
                  )}
                </div>
              </>
            )}
            <InlineFeedback text={dialogError} tone="error" />
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setPackageOpen(false);
                  setDialogError(null);
                }}
              >
                取消
              </Button>
              <Button
                type="submit"
                disabled={submitting || !selectedPackage || packageForm.moduleKeys.size === 0}
              >
                {submitting ? '安装中…' : '安装'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog
        open={navOpen}
        onOpenChange={(open) => {
          if (!open) {
            setDialogError(null);
          }
          setNavOpen(open);
        }}
      >
        <DialogContent className="sm:max-w-[560px]">
          <DialogHeader>
            <DialogTitle>扩展菜单设置</DialogTitle>
            <DialogDescription>
              菜单隐藏只影响入口展示；扩展停用后接口同样不可访问。保存后租户重新登录生效。
            </DialogDescription>
          </DialogHeader>
          <form className="space-y-3" onSubmit={(event) => void handleSaveNav(event)}>
            {navForm.length === 0 ? (
              <p className="text-sm text-muted-foreground">暂无启用中的扩展开关可配置。</p>
            ) : (
              <div className="space-y-2">
                {navForm.map((item, index) => (
                  <div
                    key={item.itemKey}
                    className="flex items-center justify-between gap-3 rounded-md border border-border px-3 py-2"
                  >
                    <label className="flex items-center gap-2 text-sm">
                      <Checkbox
                        checked={item.visible}
                        onCheckedChange={(value) => {
                          setNavForm((prev) =>
                            prev.map((current, currentIndex) =>
                              currentIndex === index
                                ? { ...current, visible: value === true }
                                : current,
                            ),
                          );
                        }}
                      />
                      <span className="font-mono text-xs">{item.itemKey}</span>
                    </label>
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-muted-foreground">排序</span>
                      <Input
                        inputMode="numeric"
                        className="w-20"
                        value={String(item.sort)}
                        onChange={(event) => {
                          const next = Number.parseInt(event.target.value, 10);
                          setNavForm((prev) =>
                            prev.map((current, currentIndex) =>
                              currentIndex === index
                                ? { ...current, sort: Number.isNaN(next) ? 0 : next }
                                : current,
                            ),
                          );
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
            <InlineFeedback text={dialogError} tone="error" />
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setNavOpen(false);
                  setDialogError(null);
                }}
              >
                取消
              </Button>
              <Button type="submit" disabled={submitting}>
                {submitting ? '保存中…' : '保存'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog
        open={adminOpen}
        onOpenChange={(open) => {
          if (!open) {
            setDialogError(null);
          }
          setAdminOpen(open);
        }}
      >
        <DialogContent className="sm:max-w-[520px]">
          <DialogHeader>
            <DialogTitle>补建管理员</DialogTitle>
            <DialogDescription>新账号角色固定为 ADMIN；手机号是登录标识，创建后首次登录需改密。</DialogDescription>
          </DialogHeader>
          <form className="space-y-3" onSubmit={(event) => void handleCreateAdmin(event)}>
            <div className="space-y-2">
              <Label htmlFor="adminName">姓名</Label>
              <Input
                id="adminName"
                value={adminForm.username}
                onChange={(event) => setAdminForm({ ...adminForm, username: event.target.value })}
                autoComplete="off"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="adminPhone">手机号</Label>
              <Input
                id="adminPhone"
                type="tel"
                inputMode="numeric"
                value={adminForm.phone}
                onChange={(event) => setAdminForm({ ...adminForm, phone: event.target.value })}
                placeholder="请输入 11 位手机号"
                autoComplete="off"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="adminPassword">初始密码（至少 8 位）</Label>
              <Input
                id="adminPassword"
                type="password"
                value={adminForm.password}
                onChange={(event) => setAdminForm({ ...adminForm, password: event.target.value })}
                autoComplete="new-password"
              />
            </div>
            <InlineFeedback text={dialogError} tone="error" />
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setAdminOpen(false);
                  setDialogError(null);
                }}
              >
                取消
              </Button>
              <Button type="submit" disabled={submitting}>
                {submitting ? '保存中…' : '保存'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog
        open={phoneTarget !== null}
        onOpenChange={(open) => {
          if (!open) {
            setPhoneTarget(null);
            setDialogError(null);
          }
        }}
      >
        <DialogContent className="sm:max-w-[520px]">
          <DialogHeader>
            <DialogTitle>修改管理员手机号</DialogTitle>
            <DialogDescription>
              修改 {phoneTarget?.username} 的登录手机号；保存后该账号需用新手机号重新登录。
            </DialogDescription>
          </DialogHeader>
          <form className="space-y-3" onSubmit={(event) => void handleUpdateAdminPhone(event)}>
            <div className="space-y-2">
              <Label htmlFor="adminPhoneValue">新手机号</Label>
              <Input
                id="adminPhoneValue"
                type="tel"
                inputMode="numeric"
                value={phoneValue}
                onChange={(event) => setPhoneValue(event.target.value)}
                placeholder="请输入 11 位手机号"
                autoComplete="off"
              />
            </div>
            <InlineFeedback text={dialogError} tone="error" />
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setPhoneTarget(null);
                  setDialogError(null);
                }}
              >
                取消
              </Button>
              <Button type="submit" disabled={submitting}>
                {submitting ? '保存中…' : '保存'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog
        open={resetTarget !== null}
        onOpenChange={(open) => {
          if (!open) {
            setResetTarget(null);
            setDialogError(null);
          }
        }}
      >
        <DialogContent className="sm:max-w-[520px]">
          <DialogHeader>
            <DialogTitle>重置管理员密码</DialogTitle>
            <DialogDescription>
              为账号 {resetTarget?.username} 设置新密码；保存后该账号全部会话失效。
            </DialogDescription>
          </DialogHeader>
          <form className="space-y-3" onSubmit={(event) => void handleResetAdmin(event)}>
            <div className="space-y-2">
              <Label htmlFor="resetAdminPassword">新密码（至少 8 位）</Label>
              <Input
                id="resetAdminPassword"
                type="password"
                value={resetPassword}
                onChange={(event) => setResetPassword(event.target.value)}
                autoComplete="new-password"
              />
            </div>
            <InlineFeedback text={dialogError} tone="error" />
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setResetTarget(null);
                  setDialogError(null);
                }}
              >
                取消
              </Button>
              <Button type="submit" disabled={submitting}>
                {submitting ? '保存中…' : '保存'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </PageFrame>
  );
}
