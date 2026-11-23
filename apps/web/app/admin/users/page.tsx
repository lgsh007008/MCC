'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  userCreateSchema,
  userPhoneInputSchema,
  userResetPasswordSchema,
  userRoleInputSchema,
  type ApiSchemas,
} from '@mcc/shared';
import { usePageCrumb } from '@/components/admin/page-breadcrumb';
import { Button } from '@/components/ui/button';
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
import { api } from '@/lib/api';
import { apiErrorMessage, networkErrorMessage } from '@/lib/api-error';
import { currentUserId } from '@/lib/auth/session';
import { useTransientMessage } from '@/lib/use-transient-message';
import { randomUuid } from '@/lib/uuid';

// 账号管理页（product/账号与权限.md R-账号与权限-002）：
// 列表 + 新建 / 重置密码 / 改角色 / 启停用弹窗；仅 account:manage 可见（菜单在顶栏头像下拉）。

type UserRow = ApiSchemas['UserDto'];
type RoleRow = ApiSchemas['RoleDto'];

const PAGE_SIZE = 20;
const EMPTY_LIST: ApiSchemas['UserListDto'] = {
  total: 0,
  items: [],
  quota: { used: 0, maxAccounts: 0 },
};

const maskPhone = (phone: string | null): string =>
  phone ? `${phone.slice(0, 3)}****${phone.slice(-4)}` : '—';

export default function UsersPage(): React.ReactElement {
  const confirm = useConfirm();
  const router = useRouter();
  const queryClient = useQueryClient();
  const actorId = currentUserId();
  usePageCrumb([{ title: '账号管理' }]);

  const [page, setPage] = useState(1);
  const [keyword, setKeyword] = useState('');
  const [appliedKeyword, setAppliedKeyword] = useState('');
  const { message: feedback, tone: feedbackTone, show: showFeedback, clear: clearFeedback } =
    useTransientMessage();
  const [dialogError, setDialogError] = useState<string | null>(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [createForm, setCreateForm] = useState({
    username: '',
    phone: '',
    password: '',
    roleId: '',
  });

  const [resetTarget, setResetTarget] = useState<UserRow | null>(null);
  const [resetPassword, setResetPassword] = useState('');
  const [phoneTarget, setPhoneTarget] = useState<UserRow | null>(null);
  const [phoneValue, setPhoneValue] = useState('');
  const [roleTarget, setRoleTarget] = useState<UserRow | null>(null);
  const [roleValue, setRoleValue] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // 角色下拉来自角色接口（R-账号与权限-006）：系统 ADMIN + 本租户自定义角色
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
  const roles = rolesQuery.data ?? [];
  const customRoles = roles.filter((role) => !role.isSystem);
  const assignableRoles = roles.filter((role) => role.isActive);
  const noCustomRole = rolesQuery.isSuccess && customRoles.length === 0;
  const roleOptions = (
    include?: { id: string; name: string; isSystem: boolean; isActive?: boolean } | null,
  ): Array<{ value: string; label: string }> => {
    const list: Array<{ id: string; name: string; isSystem: boolean; isActive?: boolean }> = [
      ...assignableRoles,
    ];
    if (include && !list.some((role) => role.id === include.id)) {
      list.push(include);
    }
    return list.map((role) => ({
      value: role.id,
      label: `${role.name}${role.isSystem ? '（系统）' : ''}${role.isActive === false ? '（已停用）' : ''}`,
    }));
  };

  const listQuery = useQuery({
    queryKey: ['users', page, appliedKeyword],
    queryFn: async (): Promise<ApiSchemas['UserListDto']> => {
      const { data: res, response } = await api.GET('/api/v1/users', {
        params: {
          query: {
            page,
            pageSize: PAGE_SIZE,
            keyword: appliedKeyword.trim() || undefined,
          },
        },
      });
      if (!response.ok || !res) {
        throw new Error('加载失败，请稍后重试');
      }
      return res;
    },
  });
  const data = listQuery.data ?? EMPTY_LIST;
  const items = data.items;
  const total = data.total;
  const loading = listQuery.isPending;
  const error = listQuery.isError ? '加载失败，请稍后重试' : null;

  const reload = (): Promise<void> =>
    queryClient.invalidateQueries({ queryKey: ['users'] });

  const handleQuery = (event: React.FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    clearFeedback();
    setDialogError(null);
    setAppliedKeyword(keyword);
    setPage(1);
    void queryClient.invalidateQueries({ queryKey: ['users'] });
  };

  const resetFilters = (): void => {
    clearFeedback();
    setDialogError(null);
    setKeyword('');
    setAppliedKeyword('');
    setPage(1);
    void queryClient.invalidateQueries({ queryKey: ['users'] });
  };

  async function handleCreate(event: React.FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setDialogError(null);
    const parsed = userCreateSchema.safeParse(createForm);
    if (!parsed.success) {
      setDialogError(parsed.error.issues[0]?.message ?? '输入不合法');
      return;
    }
    setSubmitting(true);
    try {
      const { error: apiError, response } = await api.POST('/api/v1/users', {
        body: parsed.data,
        headers: { 'Idempotency-Key': randomUuid() },
      });
      if (!response.ok) {
        setDialogError(apiErrorMessage(apiError, response.status));
        return;
      }
      setCreateOpen(false);
      setCreateForm({ username: '', phone: '', password: '', roleId: '' });
      showFeedback('账号已创建，首次登录需修改初始密码');
      setPage(1);
      await queryClient.invalidateQueries({ queryKey: ['users'] });
    } catch {
      setDialogError(networkErrorMessage());
    } finally {
      setSubmitting(false);
    }
  }

  async function handleResetPassword(event: React.FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (!resetTarget) {
      return;
    }
    setDialogError(null);
    const parsed = userResetPasswordSchema.safeParse({ password: resetPassword });
    if (!parsed.success) {
      setDialogError(parsed.error.issues[0]?.message ?? '输入不合法');
      return;
    }
    setSubmitting(true);
    try {
      const { error: apiError, response } = await api.POST('/api/v1/users/{id}/reset-password', {
        params: { path: { id: resetTarget.id } },
        body: parsed.data,
      });
      if (!response.ok) {
        setDialogError(apiErrorMessage(apiError, response.status));
        return;
      }
      setResetTarget(null);
      setResetPassword('');
      showFeedback('密码已重置，该账号需重新登录并修改密码');
    } catch {
      setDialogError(networkErrorMessage());
    } finally {
      setSubmitting(false);
    }
  }

  async function handleUpdatePhone(event: React.FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (!phoneTarget) {
      return;
    }
    setDialogError(null);
    const parsed = userPhoneInputSchema.safeParse({ phone: phoneValue });
    if (!parsed.success) {
      setDialogError(parsed.error.issues[0]?.message ?? '输入不合法');
      return;
    }
    setSubmitting(true);
    try {
      const { error: apiError, response } = await api.PATCH('/api/v1/users/{id}/phone', {
        params: { path: { id: phoneTarget.id } },
        body: parsed.data,
      });
      if (!response.ok) {
        setDialogError(apiErrorMessage(apiError, response.status));
        return;
      }
      setPhoneTarget(null);
      setPhoneValue('');
      showFeedback('手机号已修改，该账号需用新手机号重新登录');
      await reload();
    } catch {
      setDialogError(networkErrorMessage());
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRoleChange(event: React.FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (!roleTarget) {
      return;
    }
    setDialogError(null);
    const parsed = userRoleInputSchema.safeParse({ roleId: roleValue });
    if (!parsed.success) {
      setDialogError(parsed.error.issues[0]?.message ?? '请选择角色');
      return;
    }
    setSubmitting(true);
    try {
      const { error: apiError, response } = await api.PATCH('/api/v1/users/{id}/role', {
        params: { path: { id: roleTarget.id } },
        body: parsed.data,
      });
      if (!response.ok) {
        setDialogError(apiErrorMessage(apiError, response.status));
        return;
      }
      setRoleTarget(null);
      showFeedback('角色已修改');
      await reload();
    } catch {
      setDialogError(networkErrorMessage());
    } finally {
      setSubmitting(false);
    }
  }

  async function handleToggleStatus(user: UserRow): Promise<void> {
    clearFeedback();
    const nextStatus = user.status === 'active' ? 'inactive' : 'active';
    if (nextStatus === 'inactive') {
      const ok = await confirm({
        title: '停用账号',
        description: `停用账号 ${user.username} 后，该账号将立即无法登录，并需要管理员重新启用。`,
        confirmText: '停用',
        tone: 'danger',
      });
      if (!ok) {
        return;
      }
    }
    try {
      const { error: apiError, response } = await api.PATCH('/api/v1/users/{id}/status', {
        params: { path: { id: user.id } },
        body: { status: nextStatus },
      });
      if (!response.ok) {
        showFeedback(apiErrorMessage(apiError, response.status), 'error');
        return;
      }
      showFeedback(nextStatus === 'active' ? '账号已启用' : '账号已停用');
      await reload();
    } catch {
      showFeedback(networkErrorMessage(), 'error');
    }
  }

  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div className="flex h-full min-h-0 flex-col gap-4">
      <form className="flex flex-wrap items-center gap-4" onSubmit={handleQuery}>
        <div className="flex items-center gap-2">
          <span className="shrink-0 whitespace-nowrap text-xs text-muted-foreground">姓名/手机号</span>
          <Input
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
            placeholder="姓名或手机号模糊"
            className="h-8 w-48"
          />
        </div>
        <Button type="submit" variant="secondary">
          查询
        </Button>
        <Button type="button" variant="outline" onClick={resetFilters}>
          重置
        </Button>
      </form>

      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-3">
          <Button
            onClick={() => {
              setDialogError(null);
              clearFeedback();
              setCreateOpen(true);
            }}
            disabled={data.quota.maxAccounts > 0 && data.quota.used >= data.quota.maxAccounts}
          >
            新建账号
          </Button>
          <span className="text-xs text-muted-foreground">
            已用 {data.quota.used} / 上限 {data.quota.maxAccounts}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" onClick={() => router.push('/admin/roles')}>
            角色管理
          </Button>
        </div>
      </div>

      {error ? <InlineFeedback text={error} tone="error" /> : null}
      <InlineFeedback text={feedback} tone={feedbackTone} />

      <div className="min-h-60 flex-1 rounded-lg border border-border bg-card">
        <Table containerClassName="h-full overflow-y-auto">
          <TableHeader className="sticky top-0 z-10 [&_th]:bg-muted">
            <TableRow>
              <TableHead>姓名</TableHead>
              <TableHead>手机号</TableHead>
              <TableHead>角色</TableHead>
              <TableHead>状态</TableHead>
              <TableHead>创建日期</TableHead>
              <TableHead className="text-right">操作</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell colSpan={6} className="text-center text-muted-foreground">
                  加载中…
                </TableCell>
              </TableRow>
            ) : items.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6} className="text-center text-muted-foreground">
                  暂无账号
                </TableCell>
              </TableRow>
            ) : (
              items.map((user) => (
                <TableRow key={user.id}>
                  <TableCell className="tabular-nums">{user.username}</TableCell>
                  <TableCell className="tabular-nums">{maskPhone(user.phone)}</TableCell>
                  <TableCell>
                    <div className="flex items-center gap-2">
                      <span>{user.role.name}</span>
                      <span className="rounded border border-border px-1 py-0.5 text-[10px] text-muted-foreground">
                        {user.role.isSystem ? '系统' : '自定义'}
                      </span>
                    </div>
                  </TableCell>
                  <TableCell>{user.status === 'active' ? '启用' : '停用'}</TableCell>
                  <TableCell className="tabular-nums">{user.createdAt.slice(0, 10)}</TableCell>
                  <TableCell>
                    <div className="flex justify-end gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setDialogError(null);
                          clearFeedback();
                          setResetTarget(user);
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
                          setPhoneTarget(user);
                          setPhoneValue(user.phone ?? '');
                        }}
                      >
                        修改手机号
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={user.id === actorId}
                        title={user.id === actorId ? '不能修改自己的角色' : undefined}
                        onClick={() => {
                          setDialogError(null);
                          clearFeedback();
                          setRoleTarget(user);
                          setRoleValue(user.role.id);
                        }}
                      >
                        改角色
                      </Button>
                      <Button
                        type="button"
                        variant={user.status === 'active' ? 'outline' : 'secondary'}
                        size="sm"
                        disabled={user.id === actorId && user.status === 'active'}
                        title={
                          user.id === actorId && user.status === 'active'
                            ? '不能停用自己'
                            : undefined
                        }
                        onClick={() => void handleToggleStatus(user)}
                      >
                        {user.status === 'active' ? '停用' : '启用'}
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      <div className="flex items-center justify-start gap-3">
        <span className="text-sm text-muted-foreground">
          第 {page} / {pages} 页 · 共 {total} 条
        </span>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={page <= 1 || loading}
          onClick={() => setPage(page - 1)}
        >
          上一页
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={page >= pages || loading}
          onClick={() => setPage(page + 1)}
        >
          下一页
        </Button>
      </div>

      <Dialog
        open={createOpen}
        onOpenChange={(open) => {
          setCreateOpen(open);
          if (!open) {
            setDialogError(null);
          }
        }}
      >
        <DialogContent className="sm:max-w-[520px]">
          <DialogHeader>
            <DialogTitle>新建账号</DialogTitle>
            <DialogDescription>
              手机号是登录标识；创建后请线下告知初始密码，首次登录必须改密。
            </DialogDescription>
          </DialogHeader>
          <form className="space-y-3" onSubmit={handleCreate}>
            <div className="space-y-2">
              <Label htmlFor="newUsername">姓名</Label>
              <Input
                id="newUsername"
                value={createForm.username}
                onChange={(e) => setCreateForm((prev) => ({ ...prev, username: e.target.value }))}
                autoComplete="off"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="newPhone">手机号</Label>
              <Input
                id="newPhone"
                type="tel"
                inputMode="numeric"
                value={createForm.phone}
                onChange={(e) => setCreateForm((prev) => ({ ...prev, phone: e.target.value }))}
                placeholder="请输入 11 位手机号"
                autoComplete="off"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="newPassword">初始密码（至少 8 位）</Label>
              <Input
                id="newPassword"
                type="password"
                value={createForm.password}
                onChange={(e) => setCreateForm((prev) => ({ ...prev, password: e.target.value }))}
                autoComplete="new-password"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="newRole">角色</Label>
              {noCustomRole ? (
                <div className="rounded-md border border-dashed border-border p-3 text-sm text-muted-foreground">
                  <p>请先创建角色</p>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="mt-2"
                    onClick={() => router.push('/admin/roles')}
                  >
                    去创建角色
                  </Button>
                </div>
              ) : (
                <>
                  <Select
                    id="newRole"
                    value={createForm.roleId}
                    onChange={(value) =>
                      setCreateForm((prev) => ({ ...prev, roleId: value }))
                    }
                    options={roleOptions()}
                    className="w-full"
                  />
                  <p className="text-xs text-muted-foreground">
                    {createForm.roleId
                      ? roles.find((role) => role.id === createForm.roleId)?.description || ''
                      : '请选择角色'}
                  </p>
                </>
              )}
            </div>
            <InlineFeedback text={dialogError} tone="error" />
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
                取消
              </Button>
              <Button type="submit" disabled={submitting || noCustomRole}>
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
            <DialogTitle>重置密码</DialogTitle>
            <DialogDescription>
              为账号 {resetTarget?.username} 设置新密码；保存后该账号全部会话失效，需要重新登录。
            </DialogDescription>
          </DialogHeader>
          <form className="space-y-3" onSubmit={handleResetPassword}>
            <div className="space-y-2">
              <Label htmlFor="resetPassword">新密码（至少 8 位）</Label>
              <Input
                id="resetPassword"
                type="password"
                value={resetPassword}
                onChange={(e) => setResetPassword(e.target.value)}
                autoComplete="new-password"
              />
            </div>
            <InlineFeedback text={dialogError} tone="error" />
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setResetTarget(null)}>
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
            <DialogTitle>修改手机号</DialogTitle>
            <DialogDescription>
              修改 {phoneTarget?.username} 的登录手机号；保存后该账号需用新手机号重新登录。
            </DialogDescription>
          </DialogHeader>
          <form className="space-y-3" onSubmit={handleUpdatePhone}>
            <div className="space-y-2">
              <Label htmlFor="phoneValue">新手机号</Label>
              <Input
                id="phoneValue"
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
              <Button type="button" variant="outline" onClick={() => setPhoneTarget(null)}>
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
        open={roleTarget !== null}
        onOpenChange={(open) => {
          if (!open) {
            setRoleTarget(null);
            setDialogError(null);
          }
        }}
      >
        <DialogContent className="sm:max-w-[520px]">
          <DialogHeader>
            <DialogTitle>修改角色</DialogTitle>
            <DialogDescription>
              账号 {roleTarget?.username} 的角色；修改后该账号需重新登录，访问范围按新角色生效。
            </DialogDescription>
          </DialogHeader>
          <form className="space-y-3" onSubmit={handleRoleChange}>
            <div className="space-y-2">
              <Label htmlFor="roleValue">角色</Label>
              {noCustomRole && roleTarget?.role.isSystem ? (
                <div className="rounded-md border border-dashed border-border p-3 text-sm text-muted-foreground">
                  <p>请先创建角色</p>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="mt-2"
                    onClick={() => router.push('/admin/roles')}
                  >
                    去创建角色
                  </Button>
                </div>
              ) : (
                <>
                  <Select
                    id="roleValue"
                    value={roleValue}
                    onChange={(value) => setRoleValue(value)}
                    options={roleOptions(roleTarget?.role)}
                    className="w-full"
                  />
                  <p className="text-xs text-muted-foreground">
                    {roles.find((role) => role.id === roleValue)?.description ?? ''}
                  </p>
                </>
              )}
            </div>
            <InlineFeedback text={dialogError} tone="error" />
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setRoleTarget(null)}>
                取消
              </Button>
              <Button type="submit" disabled={submitting}>
                {submitting ? '保存中…' : '保存'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
