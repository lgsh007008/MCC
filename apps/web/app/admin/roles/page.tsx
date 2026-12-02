'use client';

import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  countUnavailableScopes,
  isScope,
  normalizeScopes,
  roleCreateSchema,
  roleUpdateSchema,
  type ApiSchemas,
  type Scope,
  type ScopeDomainAvailability,
} from '@mcc/shared';
import { usePageCrumb } from '@/components/admin/page-breadcrumb';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { useConfirm } from '@/components/ui/confirm-dialog';
import { InlineFeedback } from '@/components/ui/inline-feedback';
import { apiErrorMessage, networkErrorMessage } from '@/lib/api-error';
import { useTransientMessage } from '@/lib/use-transient-message';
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
import { Textarea } from '@/components/ui/textarea';
import { api } from '@/lib/api';
import { cn } from '@/lib/utils';
import { randomUuid } from '@/lib/uuid';

// 角色管理页（product/账号与权限.md R-账号与权限-006；页面模式见 product/平台布局.md「主从编辑页」）：
// 左侧角色主列表（系统 ADMIN 置顶、只读；自定义角色按名称排序），右侧角色详情 / 编辑器。
// 仅 account:manage 可见；一个用户一个角色；自定义角色不能含 account:manage。

type RoleRow = ApiSchemas['RoleDto'];
type PermissionCatalog = ApiSchemas['PermissionCatalogDto'];

interface RoleDraft {
  name: string;
  code: string;
  description: string;
  scopes: Scope[];
}

const EMPTY_DRAFT: RoleDraft = {
  name: '',
  code: '',
  description: '',
  scopes: [],
};

// 权限目录由服务端按当前租户启用扩展计算可用标记：
// 可用权限正常勾选；已配置但模块未开通的权限单独展示，只可取消、不可新增。
const roleTypeLabel = (role: RoleRow): string => {
  if (role.isSystem) {
    return '系统';
  }
  return role.isMigration ? '迁移' : '自定义';
};

function draftFromRole(role: RoleRow): RoleDraft {
  return {
    name: role.name,
    code: role.code,
    description: role.description,
    scopes: normalizeScopes(role.scopes),
  };
}

const isAssignable = (scope: Scope): boolean => scope !== 'account:manage';

function toggleScope(scopes: Scope[], scope: Scope, checked: boolean): Scope[] {
  if (!isAssignable(scope)) {
    return scopes;
  }
  if (scope.endsWith(':manage')) {
    const view = scope.replace(':manage', ':view') as Scope;
    return checked
      ? normalizeScopes([...scopes, scope, ...(isScope(view) ? [view] : [])])
      : scopes.filter((item) => item !== scope);
  }
  if (!scope.endsWith(':view')) {
    return checked ? normalizeScopes([...scopes, scope]) : scopes.filter((item) => item !== scope);
  }
  const manage = `${scope.slice(0, -':view'.length)}:manage`;
  if (checked) {
    return normalizeScopes([...scopes, scope]);
  }
  // 取消查看时，同域 manage 一并取消（manage 自动包含 view）
  return scopes.filter((item) => item !== scope && item !== manage);
}

function ScopeDomainCard({
  domain,
  scopes,
  inactive,
  disabled,
  onChange,
}: {
  domain: ScopeDomainAvailability;
  scopes: readonly Scope[];
  inactive: boolean;
  disabled: boolean;
  onChange?: (scopes: Scope[]) => void;
}): React.ReactElement {
  return (
    <div className="rounded-lg border border-border p-3">
      <div className="mb-2 flex items-center gap-2 text-sm font-medium">
        {domain.label}
        {inactive ? (
          <span className="rounded border border-border px-1 py-0.5 text-[10px] text-muted-foreground">
            未启用
          </span>
        ) : null}
      </div>
      <div className="flex flex-wrap gap-x-4 gap-y-2">
        {domain.scopes.map((item) => {
          const assignable = isAssignable(item.scope);
          const checked = scopes.includes(item.scope);
          const locked = disabled || !assignable || (inactive && !checked);
          return (
            <label
              key={item.scope}
              className="flex items-center gap-2 text-sm text-muted-foreground"
            >
              <Checkbox
                checked={checked}
                disabled={locked}
                onCheckedChange={(next) =>
                  onChange?.(toggleScope([...scopes], item.scope, next === true))
                }
              />
              <span>{item.label}</span>
              {!assignable ? (
                <span className="text-[10px] text-muted-foreground">系统专属</span>
              ) : null}
            </label>
          );
        })}
      </div>
    </div>
  );
}

function ScopeMatrix({
  domains,
  scopes,
  disabled,
  onChange,
}: {
  domains: ScopeDomainAvailability[];
  scopes: readonly Scope[];
  disabled: boolean;
  onChange?: (scopes: Scope[]) => void;
}): React.ReactElement {
  const availableDomains = domains.filter((domain) => domain.available);
  const inactiveDomains = domains.filter(
    (domain) =>
      !domain.available && domain.scopes.some((item) => scopes.includes(item.scope)),
  );

  return (
    <div className="space-y-4">
      <div className="grid gap-3 xl:grid-cols-2">
        {availableDomains.map((domain) => (
          <ScopeDomainCard
            key={domain.domain}
            domain={domain}
            scopes={scopes}
            inactive={false}
            disabled={disabled}
            onChange={onChange}
          />
        ))}
      </div>

      {inactiveDomains.length > 0 ? (
        <div className="space-y-2">
          <div className="flex items-center gap-2 text-sm font-medium">
            已配置但当前未启用
            <span className="rounded border border-border px-1 py-0.5 text-[10px] text-muted-foreground">
              {inactiveDomains.length}
            </span>
          </div>
          <p className="text-xs text-muted-foreground">
            模块未开通，以下权限当前不生效，重新启用后自动恢复。
            {disabled ? null : '可取消勾选移除；未勾选的权限不可新增。'}
          </p>
          <div className="grid gap-3 xl:grid-cols-2">
            {inactiveDomains.map((domain) => (
              <ScopeDomainCard
                key={domain.domain}
                domain={domain}
                scopes={scopes}
                inactive
                disabled={disabled}
                onChange={onChange}
              />
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}

function StatusBadge({ active }: { active: boolean }): React.ReactElement {
  return (
    <span
      className={cn(
        'shrink-0 rounded border px-1 py-0.5 text-[10px]',
        active
          ? 'border-border text-muted-foreground'
          : 'border-destructive/30 text-destructive',
      )}
    >
      {active ? '启用' : '停用'}
    </span>
  );
}

export default function RolesPage(): React.ReactElement {
  const confirm = useConfirm();
  const queryClient = useQueryClient();
  usePageCrumb([{ title: '角色管理' }]);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [draft, setDraft] = useState<RoleDraft | null>(null);
  const { message: feedback, tone: feedbackTone, show: showFeedback, clear: clearFeedback } =
    useTransientMessage();
  const [dialogError, setDialogError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [cloneOpen, setCloneOpen] = useState(false);
  const [cloneSource, setCloneSource] = useState<RoleRow | null>(null);
  const [cloneForm, setCloneForm] = useState({ name: '', code: '' });

  const rolesQuery = useQuery({
    queryKey: ['roles'],
    queryFn: async (): Promise<RoleRow[]> => {
      const { data: res, response } = await api.GET('/api/v1/roles');
      if (!response.ok || !res) {
        throw new Error('角色加载失败');
      }
      return res.items;
    },
  });
  const catalogQuery = useQuery({
    queryKey: ['permissions'],
    queryFn: async (): Promise<PermissionCatalog> => {
      const { data: res, response } = await api.GET('/api/v1/permissions');
      if (!response.ok || !res) {
        throw new Error('权限目录加载失败');
      }
      return res;
    },
  });

  const roles = rolesQuery.data ?? [];
  const selected = roles.find((role) => role.id === selectedId) ?? null;
  const domains = (catalogQuery.data?.groups ?? []) as ScopeDomainAvailability[];

  useEffect(() => {
    if (selectedId === null && draft === null && roles.length > 0) {
      setSelectedId(roles[0]!.id);
    }
  }, [draft, roles, selectedId]);

  const reload = async (): Promise<void> => {
    await queryClient.invalidateQueries({ queryKey: ['roles'] });
    await queryClient.invalidateQueries({ queryKey: ['users'] });
  };

  const clearMessages = (): void => {
    clearFeedback();
    setDialogError(null);
  };

  const selectRole = (role: RoleRow): void => {
    clearMessages();
    setSelectedId(role.id);
    setDraft(null);
  };

  const startCreate = (): void => {
    clearMessages();
    setSelectedId(null);
    setDraft({ ...EMPTY_DRAFT });
  };

  const startEdit = (role: RoleRow): void => {
    clearMessages();
    setSelectedId(role.id);
    setDraft(draftFromRole(role));
  };

  const startClone = (role: RoleRow): void => {
    clearMessages();
    setCloneSource(role);
    // 默认副本名称 / code 不得超过字段上限（名称 32 字、code 32 位）
    const nameSuffix = ' 副本';
    const codeSuffix = '_COPY';
    const name =
      role.name.length + nameSuffix.length > 32
        ? `${role.name.slice(0, 32 - nameSuffix.length)}${nameSuffix}`
        : `${role.name}${nameSuffix}`;
    const code = `${role.code.slice(0, 32 - codeSuffix.length)}${codeSuffix}`;
    setCloneForm({ name, code });
    setCloneOpen(true);
  };

  async function handleSave(event: React.FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (!draft) {
      return;
    }
    clearMessages();
    setSubmitting(true);
    try {
      if (selected) {
        const parsed = roleUpdateSchema.safeParse({
          name: draft.name,
          description: draft.description,
          scopes: draft.scopes,
        });
        if (!parsed.success) {
          showFeedback(parsed.error.issues[0]?.message ?? '输入不合法', 'error');
          return;
        }
        const { error: apiError, response } = await api.PUT('/api/v1/roles/{id}', {
          params: { path: { id: selected.id } },
          body: parsed.data,
        });
        if (!response.ok) {
          showFeedback(apiErrorMessage(apiError, response.status), 'error');
          return;
        }
        showFeedback('角色已保存，权限变更对已分配账号下一次请求生效');
      } else {
        const parsed = roleCreateSchema.safeParse({
          name: draft.name,
          code: draft.code,
          description: draft.description,
          scopes: draft.scopes,
        });
        if (!parsed.success) {
          showFeedback(parsed.error.issues[0]?.message ?? '输入不合法', 'error');
          return;
        }
        const { error: apiError, response } = await api.POST('/api/v1/roles', {
          body: parsed.data,
          headers: { 'Idempotency-Key': randomUuid() },
        });
        if (!response.ok) {
          showFeedback(apiErrorMessage(apiError, response.status), 'error');
          return;
        }
        showFeedback('角色已创建');
      }
      setDraft(null);
      await reload();
    } catch {
      showFeedback(networkErrorMessage(), 'error');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete(role: RoleRow): Promise<void> {
    clearMessages();
    if (role.assignedUserCount > 0) {
      showFeedback(`该角色已分配给 ${role.assignedUserCount} 个账号，请先改派后再删除`, 'error');
      return;
    }
    const ok = await confirm({
      title: '删除角色',
      description: `删除角色 ${role.name} 后不可恢复；已分配的账号不受影响。`,
      confirmText: '删除',
      tone: 'danger',
    });
    if (!ok) {
      return;
    }
    try {
      const { error: apiError, response } = await api.DELETE('/api/v1/roles/{id}', {
        params: { path: { id: role.id } },
      });
      if (!response.ok) {
        showFeedback(apiErrorMessage(apiError, response.status), 'error');
        return;
      }
      showFeedback('角色已删除');
      if (selectedId === role.id) {
        setSelectedId(null);
      }
      await reload();
    } catch {
      showFeedback(networkErrorMessage(), 'error');
    }
  }

  async function handleToggleStatus(role: RoleRow): Promise<void> {
    clearMessages();
    const next = !role.isActive;
    if (!next) {
      const ok = await confirm({
        title: '停用角色',
        description: `停用角色 ${role.name} 后不可再分配，已分配账号下一次请求将被拒绝，请先改派。`,
        confirmText: '停用',
        tone: 'danger',
      });
      if (!ok) {
        return;
      }
    }
    try {
      const { error: apiError, response } = await api.PATCH('/api/v1/roles/{id}/status', {
        params: { path: { id: role.id } },
        body: { isActive: next },
      });
      if (!response.ok) {
        showFeedback(apiErrorMessage(apiError, response.status), 'error');
        return;
      }
      showFeedback(next ? '角色已启用' : '角色已停用');
      await reload();
    } catch {
      showFeedback(networkErrorMessage(), 'error');
    }
  }

  async function handleClone(event: React.FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (!cloneSource) {
      return;
    }
    setDialogError(null);
    setSubmitting(true);
    try {
      const { error: apiError, response } = await api.POST('/api/v1/roles/{id}/clone', {
        params: { path: { id: cloneSource.id } },
        body: cloneForm,
      });
      if (!response.ok) {
        setDialogError(apiErrorMessage(apiError, response.status));
        return;
      }
      setCloneOpen(false);
      setDialogError(null);
      showFeedback('角色已复制');
      await reload();
    } catch {
      setDialogError(networkErrorMessage());
    } finally {
      setSubmitting(false);
    }
  }

  const pageError = rolesQuery.isError
    ? '角色加载失败，请稍后重试'
    : catalogQuery.isError
      ? '权限目录加载失败，请稍后重试'
      : null;

  return (
    <div className="flex h-full min-h-0 overflow-hidden rounded-lg border border-border bg-card">
      <aside className="flex w-60 shrink-0 flex-col border-r border-border">
        <div className="flex h-12 shrink-0 items-center justify-between border-b border-border px-3">
          <h2 className="text-sm font-medium">角色</h2>
          <Button size="sm" onClick={startCreate}>
            新建
          </Button>
        </div>
        <div className="scroll-area min-h-0 flex-1 overflow-y-auto">
          {roles.length === 0 ? (
            <p className="p-3 text-sm text-muted-foreground">还没有自定义角色，先创建一个。</p>
          ) : (
            roles.map((role) => {
              const inactiveCount = role.isSystem
                ? 0
                : countUnavailableScopes(normalizeScopes(role.scopes), domains);
              return (
              <button
                key={role.id}
                type="button"
                aria-current={selectedId === role.id ? 'true' : undefined}
                onClick={() => selectRole(role)}
                className={cn(
                  'relative flex w-full cursor-pointer flex-col items-start border-l-2 px-3 py-2 text-left transition-colors outline-none focus-visible:bg-muted/60',
                  selectedId === role.id
                    ? 'border-primary bg-muted'
                    : 'border-transparent hover:bg-muted/60',
                )}
              >
                <div className="flex w-full items-center gap-2">
                  <span className="truncate text-sm font-medium">{role.name}</span>
                  <StatusBadge active={role.isActive} />
                </div>
                <div className="mt-0.5 w-full truncate text-xs text-muted-foreground">
                  {role.code} · {roleTypeLabel(role)} · {role.assignedUserCount} 人
                </div>
                {inactiveCount > 0 ? (
                  <div className="mt-0.5 text-[10px] text-muted-foreground">
                    含 {inactiveCount} 项未启用权限
                  </div>
                ) : null}
              </button>
              );
            })
          )}
        </div>
      </aside>

      <section className="flex min-w-0 flex-1 flex-col">
        {draft ? (
          <>
            <div className="flex h-12 shrink-0 items-center justify-between gap-3 border-b border-border px-4">
              <h2 className="text-sm font-medium">{selected ? '编辑角色' : '新建角色'}</h2>
              <div className="flex items-center gap-2">
                <Button type="button" variant="outline" size="sm" onClick={() => setDraft(null)}>
                  取消
                </Button>
                <Button form="role-editor" type="submit" size="sm" disabled={submitting}>
                  {submitting ? '保存中…' : '保存'}
                </Button>
              </div>
            </div>
            <form
              id="role-editor"
              className="scroll-area min-h-0 flex-1 space-y-4 overflow-y-auto p-4"
              onSubmit={(event) => void handleSave(event)}
            >
              {pageError ? <InlineFeedback text={pageError} tone="error" /> : null}
              <InlineFeedback text={feedback} tone={feedbackTone} />

              <div className="grid gap-3 lg:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="roleName">名称</Label>
                  <Input
                    id="roleName"
                    value={draft.name}
                    onChange={(event) =>
                      setDraft((prev) => (prev ? { ...prev, name: event.target.value } : prev))
                    }
                    maxLength={32}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="roleCode">code（创建后不可改）</Label>
                  <Input
                    id="roleCode"
                    value={draft.code}
                    disabled={Boolean(selected)}
                    onChange={(event) =>
                      setDraft((prev) => (prev ? { ...prev, code: event.target.value } : prev))
                    }
                    maxLength={32}
                    placeholder="如 SALES_LEAD"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="roleDescription">描述</Label>
                <Textarea
                  id="roleDescription"
                  value={draft.description}
                  onChange={(event) =>
                    setDraft((prev) => (prev ? { ...prev, description: event.target.value } : prev))
                  }
                  maxLength={200}
                  rows={2}
                />
              </div>

              <ScopeMatrix
                domains={domains}
                scopes={draft.scopes}
                disabled={false}
                onChange={(scopes) => setDraft((prev) => (prev ? { ...prev, scopes } : prev))}
              />
            </form>
          </>
        ) : selected ? (
          <>
            <div className="flex h-12 shrink-0 items-center justify-between gap-3 border-b border-border px-4">
              <div className="flex min-w-0 items-center gap-2">
                <h2 className="truncate text-base font-medium">{selected.name}</h2>
                <span className="shrink-0 rounded border border-border px-1 py-0.5 text-[10px] text-muted-foreground">
                  {roleTypeLabel(selected)}
                </span>
                <StatusBadge active={selected.isActive} />
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <Button variant="outline" size="sm" onClick={() => startClone(selected)}>
                  复制
                </Button>
                {!selected.isSystem ? (
                  <>
                    <Button variant="outline" size="sm" onClick={() => startEdit(selected)}>
                      编辑
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => void handleToggleStatus(selected)}
                    >
                      {selected.isActive ? '停用' : '启用'}
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => void handleDelete(selected)}
                      disabled={selected.assignedUserCount > 0}
                    >
                      删除
                    </Button>
                  </>
                ) : null}
              </div>
            </div>
            <div className="scroll-area min-h-0 flex-1 space-y-3 overflow-y-auto p-4">
              {pageError ? <InlineFeedback text={pageError} tone="error" /> : null}
              <InlineFeedback text={feedback} tone={feedbackTone} />
              <p className="text-xs text-muted-foreground">
                {selected.code} · 已分配 {selected.assignedUserCount} 人
                {selected.description ? ` · ${selected.description}` : ''}
              </p>
              <ScopeMatrix
                domains={domains}
                scopes={normalizeScopes(selected.scopes)}
                disabled
              />
              {selected.isSystem ? (
                <p className="text-xs text-muted-foreground">
                  系统管理员角色拥有全部权限，不可编辑或删除；如需调整请复制后编辑。
                </p>
              ) : null}
            </div>
          </>
        ) : (
          <div className="flex flex-1 items-center justify-center text-sm text-muted-foreground">
            选择左侧角色查看详情，或新建角色。
          </div>
        )}
      </section>

      <Dialog
        open={cloneOpen}
        onOpenChange={(open) => {
          setCloneOpen(open);
          if (!open) {
            setDialogError(null);
          }
        }}
      >
        <DialogContent className="sm:max-w-[520px]">
          <DialogHeader>
            <DialogTitle>复制角色</DialogTitle>
            <DialogDescription>
              复制 {cloneSource?.name} 的权限为新的自定义角色；保存后可继续编辑。
            </DialogDescription>
          </DialogHeader>
          <form className="space-y-3" onSubmit={(event) => void handleClone(event)}>
            <div className="space-y-2">
              <Label htmlFor="cloneName">名称</Label>
              <Input
                id="cloneName"
                value={cloneForm.name}
                onChange={(event) =>
                  setCloneForm((prev) => ({ ...prev, name: event.target.value }))
                }
                maxLength={32}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="cloneCode">code（创建后不可改）</Label>
              <Input
                id="cloneCode"
                value={cloneForm.code}
                onChange={(event) =>
                  setCloneForm((prev) => ({ ...prev, code: event.target.value }))
                }
                maxLength={32}
              />
            </div>
            <InlineFeedback text={dialogError} tone="error" />
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setCloneOpen(false)}>
                取消
              </Button>
              <Button type="submit" disabled={submitting}>
                {submitting ? '保存中…' : '复制'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
