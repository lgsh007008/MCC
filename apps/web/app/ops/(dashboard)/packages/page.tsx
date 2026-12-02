'use client';

import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { packageCreateSchema, packageUpdateSchema, type ApiSchemas } from '@mcc/shared';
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
import { randomUuid } from '@/lib/uuid';
import { useTransientMessage } from '@/lib/use-transient-message';

// 行业包管理（design/租户.md §6.5、design/行业包.md）：
// 包只存名称 / 状态 / 备注等元数据；成员由服务端代码注册表反推，页面只读展示。
type PackageRow = ApiSchemas['PackageDto'];
type PackageList = ApiSchemas['PackageListDto'];

const EMPTY_LIST: PackageList = { total: 0, items: [] };

export default function OpsPackagesPage(): React.ReactElement {
  const queryClient = useQueryClient();
  const confirm = useConfirm();
  const { message: feedback, tone: feedbackTone, show: showFeedback, clear: clearFeedback } =
    useTransientMessage();
  const [dialogError, setDialogError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [target, setTarget] = useState<PackageRow | null>(null);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ packageKey: '', name: '', note: '' });

  const listQuery = useQuery({
    queryKey: ['ops-packages'],
    queryFn: async (): Promise<PackageList> => {
      const { data, response } = await opsApi.GET('/api/v1/ops/packages');
      if (!response.ok || !data) {
        throw new Error('加载失败，请稍后重试');
      }
      return data;
    },
  });
  const data = listQuery.data ?? EMPTY_LIST;
  const listError = listQuery.isError ? '加载失败，请稍后重试' : null;

  function openCreate(): void {
    setTarget(null);
    setForm({ packageKey: '', name: '', note: '' });
    setDialogError(null);
    clearFeedback();
    setOpen(true);
  }

  function openEdit(pkg: PackageRow): void {
    setTarget(pkg);
    setForm({ packageKey: pkg.packageKey, name: pkg.name, note: pkg.note });
    setDialogError(null);
    clearFeedback();
    setOpen(true);
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setDialogError(null);
    setSubmitting(true);
    try {
      // 包标识创建后不可改；编辑只提交名称与备注
      const result = target
        ? await (async () => {
            const parsed = packageUpdateSchema.safeParse({ name: form.name, note: form.note });
            if (!parsed.success) {
              setDialogError(parsed.error.issues[0]?.message ?? '输入不合法');
              return null;
            }
            return opsApi.PUT('/api/v1/ops/packages/{id}', {
              params: { path: { id: target.id } },
              body: parsed.data,
            });
          })()
        : await (async () => {
            const parsed = packageCreateSchema.safeParse(form);
            if (!parsed.success) {
              setDialogError(parsed.error.issues[0]?.message ?? '输入不合法');
              return null;
            }
            return opsApi.POST('/api/v1/ops/packages', {
              headers: { 'Idempotency-Key': randomUuid() },
              body: parsed.data,
            });
          })();
      if (!result) {
        return;
      }
      if (!result.response.ok) {
        setDialogError(apiErrorMessage(result.error, result.response.status));
        return;
      }
      setOpen(false);
      showFeedback(target ? '行业包已更新' : '行业包已创建');
      await queryClient.invalidateQueries({ queryKey: ['ops-packages'] });
    } catch {
      setDialogError(networkErrorMessage());
    } finally {
      setSubmitting(false);
    }
  }

  async function handleToggleStatus(pkg: PackageRow): Promise<void> {
    clearFeedback();
    const nextStatus = pkg.status === 'active' ? 'inactive' : 'active';
    if (nextStatus === 'inactive') {
      const ok = await confirm({
        title: '停用行业包',
        description: `停用「${pkg.name}」后，新安装会被拒绝；已安装租户的扩展不受影响。`,
        confirmText: '停用',
        tone: 'danger',
      });
      if (!ok) {
        return;
      }
    }
    try {
      const { error: apiError, response } = await opsApi.PATCH(
        '/api/v1/ops/packages/{id}/status',
        {
          params: { path: { id: pkg.id } },
          body: { status: nextStatus },
        },
      );
      if (!response.ok) {
        showFeedback(apiErrorMessage(apiError, response.status), 'error');
        return;
      }
      showFeedback(nextStatus === 'active' ? '行业包已启用' : '行业包已停用');
      await queryClient.invalidateQueries({ queryKey: ['ops-packages'] });
    } catch {
      showFeedback(networkErrorMessage(), 'error');
    }
  }

  return (
    <div className="flex h-full min-h-0 flex-col gap-4">
      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">
          行业包是安装单元：成员模块由代码注册表决定，只读；安装入口在租户详情的「扩展功能」。
        </p>
        <Button onClick={openCreate}>新建行业包</Button>
      </div>

      {listError ? <InlineFeedback text={listError} tone="error" /> : null}
      <InlineFeedback text={feedback} tone={feedbackTone} />

      <div className="min-h-60 flex-1 rounded-lg border border-border bg-card">
        <Table containerClassName="h-full overflow-y-auto">
          <TableHeader className="sticky top-0 z-10 [&_th]:bg-muted">
            <TableRow>
              <TableHead>名称</TableHead>
              <TableHead>包标识</TableHead>
              <TableHead>成员模块</TableHead>
              <TableHead>状态</TableHead>
              <TableHead>备注</TableHead>
              <TableHead>创建日期</TableHead>
              <TableHead className="text-right">操作</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {listQuery.isPending ? (
              <TableRow>
                <TableCell colSpan={7} className="text-muted-foreground">
                  加载中…
                </TableCell>
              </TableRow>
            ) : data.items.length === 0 ? (
              <TableRow>
                <TableCell colSpan={7} className="text-muted-foreground">
                  当前没有行业包；机制保留，待代码注册表声明包作用域模块后可创建
                </TableCell>
              </TableRow>
            ) : (
              data.items.map((pkg) => (
                <TableRow key={pkg.id}>
                  <TableCell>{pkg.name}</TableCell>
                  <TableCell className="font-mono text-xs">{pkg.packageKey}</TableCell>
                  <TableCell className="font-mono text-xs">
                    {pkg.moduleKeys.join('、') || '—'}
                  </TableCell>
                  <TableCell>{pkg.status === 'active' ? '启用' : '停用'}</TableCell>
                  <TableCell className="max-w-[240px] truncate">{pkg.note || '—'}</TableCell>
                  <TableCell className="tabular-nums">{pkg.createdAt.slice(0, 10)}</TableCell>
                  <TableCell>
                    <div className="flex justify-end gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => openEdit(pkg)}
                      >
                        编辑
                      </Button>
                      <Button
                        type="button"
                        variant={pkg.status === 'active' ? 'outline' : 'secondary'}
                        size="sm"
                        onClick={() => void handleToggleStatus(pkg)}
                      >
                        {pkg.status === 'active' ? '停用' : '启用'}
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      <Dialog
        open={open}
        onOpenChange={(next) => {
          setOpen(next);
          if (!next) {
            setDialogError(null);
          }
        }}
      >
        <DialogContent className="sm:max-w-[520px]">
          <DialogHeader>
            <DialogTitle>{target ? '编辑行业包' : '新建行业包'}</DialogTitle>
            <DialogDescription>
              包标识须与代码注册表中的包作用域模块一致；成员由代码决定，不可在此编辑。
            </DialogDescription>
          </DialogHeader>
          <form className="space-y-3" onSubmit={(event) => void handleSubmit(event)}>
            <div className="space-y-2">
              <Label htmlFor="packageKey">包标识</Label>
              <Input
                id="packageKey"
                value={form.packageKey}
                onChange={(event) => setForm({ ...form, packageKey: event.target.value })}
                disabled={target !== null}
                placeholder="如 future_package"
                className="font-mono"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="packageName">名称</Label>
              <Input
                id="packageName"
                value={form.name}
                onChange={(event) => setForm({ ...form, name: event.target.value })}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="packageNote">备注</Label>
              <Textarea
                id="packageNote"
                value={form.note}
                onChange={(event) => setForm({ ...form, note: event.target.value })}
              />
            </div>
            <InlineFeedback text={dialogError} tone="error" />
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>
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
