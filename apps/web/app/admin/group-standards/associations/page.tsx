'use client';

import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { BanIcon, CircleCheckIcon, EyeIcon, PencilIcon, PlusIcon } from 'lucide-react';
import type { ApiSchemas } from '@mcc/shared';
import { useCan } from '@/components/auth/permission-context';
import { AssociationDetailDialog } from '@/components/group-standard/association-detail-dialog';
import { Button } from '@/components/ui/button';
import { useConfirm } from '@/components/ui/confirm-dialog';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { InlineFeedback } from '@/components/ui/inline-feedback';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { SortableTableHead } from '@/components/ui/sortable-table-head';
import {
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Textarea } from '@/components/ui/textarea';
import { api } from '@/lib/api';
import { apiErrorMessage, networkErrorMessage } from '@/lib/api-error';
import { useTransientMessage } from '@/lib/use-transient-message';

// 归口协会（product/团标.md R-团标-006）：落库、不 seed、不做物理删除；停用后存量引用保留。
// 页面形态按平台列表页模式：筛选 → 批量操作 → 表格 → 分页，不设页面标题。

type Association = ApiSchemas['GroupStandardAssociationDto'];
type AssociationList = ApiSchemas['GroupStandardAssociationListDto'];

const EMPTY_LIST: AssociationList = { total: 0, items: [], summary: { projectCountTotal: 0 } };
const PAGE_SIZE = 20;

type SortKey = 'code' | 'name' | 'status' | 'projectCount' | 'sort';

export default function GroupStandardAssociationsPage(): React.ReactElement {
  const canManage = useCan('group_standard:association:manage');
  const queryClient = useQueryClient();
  const confirm = useConfirm();

  const [filters, setFilters] = useState({ keyword: '', status: '' });
  const [applied, setApplied] = useState({ keyword: '', status: '' });
  const [page, setPage] = useState(1);
  const [sortBy, setSortBy] = useState<SortKey>('sort');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('asc');
  const { message: actionMessage, tone: actionTone, show: showAction, clear: clearAction } =
    useTransientMessage();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Association | null>(null);
  const [viewing, setViewing] = useState<Association | null>(null);

  const listQuery = useQuery({
    queryKey: ['group-standard-associations', page, applied, sortBy, sortOrder],
    queryFn: async (): Promise<AssociationList> => {
      const { data, response } = await api.GET('/api/v1/group-standard/associations', {
        params: {
          query: {
            page,
            pageSize: PAGE_SIZE,
            sortBy,
            sortOrder,
            keyword: applied.keyword || undefined,
            status: applied.status === 'active' || applied.status === 'inactive' ? applied.status : undefined,
          },
        },
      });
      if (!response.ok || !data) {
        throw new Error('加载失败');
      }
      return data;
    },
  });

  const data = listQuery.data ?? EMPTY_LIST;
  const totalPages = Math.max(1, Math.ceil(data.total / PAGE_SIZE));

  useEffect(() => {
    clearAction();
  }, [page, applied, sortBy, sortOrder, clearAction]);

  function toggleSort(next: SortKey): void {
    if (next === sortBy) {
      setSortOrder((current) => (current === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(next);
      setSortOrder('asc');
    }
    setPage(1);
  }

  async function reload(): Promise<void> {
    await queryClient.invalidateQueries({ queryKey: ['group-standard-associations'] });
    await queryClient.invalidateQueries({ queryKey: ['group-standard-association-options'] });
    await queryClient.invalidateQueries({ queryKey: ['group-standard-dashboard'] });
  }

  async function toggleStatus(association: Association): Promise<void> {
    clearAction();
    try {
      const next = association.status === 'active' ? 'inactive' : 'active';
      const onConfirm = async (): Promise<void> => {
        const { response } = await api.PATCH('/api/v1/group-standard/associations/{id}/status', {
          params: { path: { id: association.id } },
          body: { status: next },
        });
        if (!response.ok) {
          throw new Error('状态切换失败');
        }
      };
      if (next === 'active') {
        await onConfirm();
        await reload();
        return;
      }
      const ok = await confirm({
        title: '停用归口协会',
        description: `停用「${association.name}」后，新项目 / 新选题不可再选；存量项目与选题保留引用并显示「已停用」，可随时启用。`,
        confirmText: '停用',
        tone: 'danger',
        onConfirm,
      });
      if (ok) {
        await reload();
      }
    } catch {
      showAction('状态切换失败，请稍后重试', 'error');
    }
  }

  return (
    <div className="flex h-full min-h-0 flex-col gap-3">
      <form
        className="flex flex-wrap items-center gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          setApplied({ ...filters });
          setPage(1);
        }}
      >
        <div className="flex items-center gap-2">
          <span className="shrink-0 whitespace-nowrap text-xs text-muted-foreground">名称 / 代码</span>
          <Input
            value={filters.keyword}
            onChange={(event) => setFilters({ ...filters, keyword: event.target.value })}
            placeholder="名称 / 代码关键词"
            className="h-8 w-44"
          />
        </div>
        <div className="flex items-center gap-2">
          <span className="shrink-0 whitespace-nowrap text-xs text-muted-foreground">状态</span>
          <Select
            value={filters.status}
            onChange={(value) => setFilters({ ...filters, status: value })}
            options={[
              { value: '', label: '全部' },
              { value: 'active', label: '启用' },
              { value: 'inactive', label: '停用' },
            ]}
            ariaLabel="状态"
            className="w-28"
          />
        </div>
        <Button type="submit" variant="secondary">
          查询
        </Button>
        <Button
          type="button"
          variant="outline"
          onClick={() => {
            setFilters({ keyword: '', status: '' });
            setApplied({ keyword: '', status: '' });
            setPage(1);
          }}
        >
          重置
        </Button>
      </form>

      <div className="flex items-center gap-2">
        {canManage ? (
          <Button
            type="button"
            onClick={() => {
              clearAction();
              setEditing(null);
              setDialogOpen(true);
            }}
          >
            <PlusIcon className="size-4" />
            新增协会
          </Button>
        ) : null}
      </div>

      {actionMessage ? <InlineFeedback text={actionMessage} tone={actionTone} /> : null}
      {listQuery.isError ? <p className="text-sm text-destructive">归口协会列表加载失败。</p> : null}

      <div className="min-h-60 flex-1 rounded-lg border border-border bg-card">
        <Table containerClassName="h-full overflow-y-auto">
          <TableHeader className="sticky top-0 z-10 [&_th]:bg-muted">
            <TableRow>
              <SortableTableHead label="协会代码" sortKey="code" activeKey={sortBy} order={sortOrder} onSort={toggleSort} />
              <SortableTableHead label="协会全称" sortKey="name" activeKey={sortBy} order={sortOrder} onSort={toggleSort} />
              <TableHead>简称</TableHead>
              <SortableTableHead label="状态" sortKey="status" activeKey={sortBy} order={sortOrder} onSort={toggleSort} />
              <SortableTableHead label="关联项目数" sortKey="projectCount" activeKey={sortBy} order={sortOrder} onSort={toggleSort} align="right" />
              <SortableTableHead label="排序" sortKey="sort" activeKey={sortBy} order={sortOrder} onSort={toggleSort} align="right" />
              <TableHead>备注</TableHead>
              <TableHead className="text-right">操作</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {listQuery.isPending ? (
              <TableRow>
                <TableCell colSpan={8} className="text-muted-foreground">
                  加载中…
                </TableCell>
              </TableRow>
            ) : data.items.length === 0 ? (
              <TableRow>
                <TableCell colSpan={8} className="text-muted-foreground">
                  暂无归口协会
                </TableCell>
              </TableRow>
            ) : (
              data.items.map((association) => (
                <TableRow key={association.id}>
                  <TableCell>
                    <button
                      type="button"
                      className="cursor-pointer text-primary hover:underline"
                      onClick={() => setViewing(association)}
                    >
                      {association.associationCode ?? '—'}
                    </button>
                  </TableCell>
                  <TableCell className="max-w-56 truncate" title={association.name}>
                    {association.name}
                  </TableCell>
                  <TableCell>{association.shortName || '—'}</TableCell>
                  <TableCell>{association.status === 'active' ? '启用' : '停用'}</TableCell>
                  <TableCell className="text-right tabular-nums">{association.projectCount}</TableCell>
                  <TableCell className="text-right tabular-nums">{association.sort}</TableCell>
                  <TableCell className="max-w-48 truncate" title={association.note}>
                    {association.note || '—'}
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center justify-end gap-1">
                      <Button
                        size="icon-sm"
                        variant="ghost"
                        aria-label="详情"
                        title="详情"
                        onClick={() => setViewing(association)}
                      >
                        <EyeIcon className="size-4" />
                      </Button>
                      {canManage ? (
                        <>
                          <Button
                            size="icon-sm"
                            variant="ghost"
                            aria-label="编辑"
                            title="编辑"
                            onClick={() => {
                              clearAction();
                              setEditing(association);
                              setDialogOpen(true);
                            }}
                          >
                            <PencilIcon className="size-4" />
                          </Button>
                          <Button
                            size="icon-sm"
                            variant="ghost"
                            aria-label={association.status === 'active' ? '停用' : '启用'}
                            title={association.status === 'active' ? '停用' : '启用'}
                            onClick={() => void toggleStatus(association)}
                          >
                            {association.status === 'active' ? (
                              <BanIcon className="size-4 text-destructive" />
                            ) : (
                              <CircleCheckIcon className="size-4" />
                            )}
                          </Button>
                        </>
                      ) : null}
                    </div>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
          <TableFooter className="sticky bottom-0 z-10 bg-muted [&_td]:bg-muted">
            <TableRow>
              <TableCell className="font-medium">合计</TableCell>
              <TableCell />
              <TableCell />
              <TableCell />
              <TableCell className="text-right tabular-nums">{data.summary.projectCountTotal}</TableCell>
              <TableCell />
              <TableCell />
              <TableCell />
            </TableRow>
          </TableFooter>
        </Table>
      </div>

      <div className="flex items-center justify-start gap-3">
        <span className="text-sm text-muted-foreground">
          第 {page} / {totalPages} 页 · 共 {data.total} 条
        </span>
        <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>
          上一页
        </Button>
        <Button variant="outline" size="sm" disabled={page >= totalPages} onClick={() => setPage(page + 1)}>
          下一页
        </Button>
      </div>

      <AssociationDetailDialog
        open={Boolean(viewing)}
        onOpenChange={(open) => {
          if (!open) {
            setViewing(null);
          }
        }}
        association={viewing}
        onEdit={(association) => {
          setViewing(null);
          setEditing(association);
          setDialogOpen(true);
        }}
      />

      <AssociationDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        association={editing}
        onSaved={reload}
      />
    </div>
  );
}

function AssociationDialog({
  open,
  onOpenChange,
  association,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  association: Association | null;
  onSaved: () => Promise<void>;
}): React.ReactElement {
  const [form, setForm] = useState({
    associationCode: '',
    name: '',
    shortName: '',
    status: 'active',
    sort: '0',
    note: '',
  });
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) {
      return;
    }
    setError(null);
    setForm(
      association
        ? {
            associationCode: association.associationCode ?? '',
            name: association.name,
            shortName: association.shortName,
            status: association.status,
            sort: String(association.sort),
            note: association.note,
          }
        : { associationCode: '', name: '', shortName: '', status: 'active', sort: '0', note: '' },
    );
  }, [open, association]);

  async function submit(event: React.FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const body = {
        associationCode: form.associationCode.trim() || null,
        name: form.name,
        shortName: form.shortName,
        status: form.status === 'inactive' ? ('inactive' as const) : ('active' as const),
        sort: Number(form.sort) || 0,
        note: form.note,
      };
      const result = association
        ? await api.PUT('/api/v1/group-standard/associations/{id}', {
            params: { path: { id: association.id } },
            body,
          })
        : await api.POST('/api/v1/group-standard/associations', { body });
      if (!result.response.ok || !result.data) {
        setError(apiErrorMessage(result.error, result.response.status));
        return;
      }
      await onSaved();
      onOpenChange(false);
    } catch {
      setError(networkErrorMessage());
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{association ? '编辑归口协会' : '新增归口协会'}</DialogTitle>
          <DialogDescription>
            协会代码用于标准编号前缀，2–8 位大写字母 / 数字，创建后不可修改；新增默认启用。
          </DialogDescription>
        </DialogHeader>
        <form className="grid gap-3" onSubmit={(event) => void submit(event)}>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="grid gap-1">
              <Label>协会代码</Label>
              <Input
                value={form.associationCode}
                onChange={(event) => setForm({ ...form, associationCode: event.target.value.toUpperCase() })}
                placeholder="如 HLW"
                disabled={Boolean(association)}
              />
            </div>
            <div className="grid gap-1">
              <Label>排序</Label>
              <Input
                type="number"
                min={0}
                value={form.sort}
                onChange={(event) => setForm({ ...form, sort: event.target.value })}
              />
            </div>
            <div className="grid gap-1 sm:col-span-2">
              <Label>协会全称</Label>
              <Input value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} />
            </div>
            <div className="grid gap-1">
              <Label>简称</Label>
              <Input value={form.shortName} onChange={(event) => setForm({ ...form, shortName: event.target.value })} />
            </div>
            <div className="grid gap-1">
              <Label>状态</Label>
              <Select
                value={form.status}
                onChange={(value) => setForm({ ...form, status: value })}
                options={[
                  { value: 'active', label: '启用' },
                  { value: 'inactive', label: '停用' },
                ]}
              />
            </div>
          </div>
          <div className="grid gap-1">
            <Label>备注</Label>
            <Textarea rows={2} value={form.note} onChange={(event) => setForm({ ...form, note: event.target.value })} />
          </div>
          {error ? <InlineFeedback text={error} tone="error" variant="compact" /> : null}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              取消
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? '保存中…' : '保存'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
