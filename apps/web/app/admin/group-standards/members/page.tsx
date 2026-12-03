'use client';

import { useEffect, useState } from 'react';
import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronDownIcon, DownloadIcon, EyeIcon, PencilIcon, PlusIcon, Trash2Icon } from 'lucide-react';
import {
  GROUP_STANDARD_MEMBER_INTENTION_LABELS,
  GROUP_STANDARD_MEMBER_SOURCE_LABELS,
  GROUP_STANDARD_MEMBER_TYPE_LABELS,
  type ApiSchemas,
  type GroupStandardMemberIntention,
  type GroupStandardMemberSource,
  type GroupStandardMemberType,
} from '@mcc/shared';
import { useCan } from '@/components/auth/permission-context';
import { MemberDetailDialog } from '@/components/group-standard/member-detail-dialog';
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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { InlineFeedback } from '@/components/ui/inline-feedback';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { MultiSelect } from '@/components/ui/multi-select';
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
import {
  MEMBER_INTENTION_OPTIONS,
  MEMBER_ROLE_OPTIONS,
  MEMBER_SOURCE_OPTIONS,
  MEMBER_TYPE_OPTIONS,
  maskPhone,
  saveBlobResponse,
} from '@/lib/group-standard';

// 参编单位（product/团标.md R-团标-005）：统计卡与列表同源；贡献度由服务端计算。
// 页面形态按平台列表页模式，统计卡作为领域增量位于筛选区之上。

type Member = ApiSchemas['GroupStandardMemberDto'];
type MemberList = ApiSchemas['GroupStandardMemberListDto'];

const EMPTY_LIST: MemberList = {
  total: 0,
  items: [],
  summary: { total: 0, typeDistribution: [], projectCountTotal: 0 },
};
const PAGE_SIZE = 20;

type SortKey = 'code' | 'name' | 'type' | 'sourceChannel' | 'intentionStatus' | 'contribution' | 'updatedAt';

interface Filters {
  keyword: string;
  type: string;
  sourceChannel: string;
  intentionStatus: string;
}

const EMPTY_FILTERS: Filters = { keyword: '', type: '', sourceChannel: '', intentionStatus: '' };

export default function GroupStandardMembersPage(): React.ReactElement {
  const canManage = useCan('group_standard:member:manage');
  const canExport = useCan('group_standard:member:export');
  const canViewProjects = useCan('group_standard:project:view');
  const queryClient = useQueryClient();
  const confirm = useConfirm();

  const [filters, setFilters] = useState<Filters>(EMPTY_FILTERS);
  const [applied, setApplied] = useState<Filters>(EMPTY_FILTERS);
  const [page, setPage] = useState(1);
  const [sortBy, setSortBy] = useState<SortKey>('updatedAt');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');
  const [exporting, setExporting] = useState(false);
  const { message: actionMessage, tone: actionTone, show: showAction, clear: clearAction } =
    useTransientMessage();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Member | null>(null);
  const [viewing, setViewing] = useState<Member | null>(null);

  const listQuery = useQuery({
    queryKey: ['group-standard-members', page, applied, sortBy, sortOrder],
    queryFn: async (): Promise<MemberList> => {
      const { data, response } = await api.GET('/api/v1/group-standard/members', {
        params: {
          query: {
            page,
            pageSize: PAGE_SIZE,
            sortBy,
            sortOrder,
            keyword: applied.keyword || undefined,
            type: (applied.type || undefined) as GroupStandardMemberType | undefined,
            sourceChannel: (applied.sourceChannel || undefined) as GroupStandardMemberSource | undefined,
            intentionStatus: (applied.intentionStatus || undefined) as
              | GroupStandardMemberIntention
              | undefined,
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
    await queryClient.invalidateQueries({ queryKey: ['group-standard-members'] });
    await queryClient.invalidateQueries({ queryKey: ['group-standard-member-options'] });
    await queryClient.invalidateQueries({ queryKey: ['group-standard-dashboard'] });
  }

  async function exportMembers(range: 'filtered' | 'all'): Promise<void> {
    clearAction();
    setExporting(true);
    try {
      const { data: blob, response } = await api.GET('/api/v1/group-standard/members/export', {
        params: {
          query: {
            keyword: applied.keyword || undefined,
            type: (applied.type || undefined) as GroupStandardMemberType | undefined,
            sourceChannel: (applied.sourceChannel || undefined) as GroupStandardMemberSource | undefined,
            intentionStatus: (applied.intentionStatus || undefined) as
              | GroupStandardMemberIntention
              | undefined,
            range,
          },
        },
        parseAs: 'blob',
      });
      if (!response.ok || !(blob instanceof Blob)) {
        throw new Error(`导出失败（HTTP ${response.status}）`);
      }
      const name = await saveBlobResponse(blob, response, '参编单位统计表.xlsx');
      showAction(`已导出 ${name}`, 'success');
    } catch (error) {
      showAction(error instanceof Error ? error.message : '导出失败，请稍后重试', 'error');
    } finally {
      setExporting(false);
    }
  }

  async function removeMember(member: Member): Promise<void> {
    clearAction();
    try {
      const ok = await confirm({
        title: '删除参编单位',
        description: `将删除「${member.name}」并解除全部项目关联；历史意见中的单位名称 / 联系人 / 电话快照保留。删除后不可恢复。`,
        confirmText: '删除',
        tone: 'danger',
        onConfirm: async () => {
          const { response } = await api.DELETE('/api/v1/group-standard/members/{id}', {
            params: { path: { id: member.id } },
          });
          if (!response.ok) {
            throw new Error('删除失败');
          }
        },
      });
      if (ok) {
        await reload();
      }
    } catch {
      showAction('删除失败，请稍后重试', 'error');
    }
  }

  return (
    <div className="flex h-full min-h-0 flex-col gap-3">
      <section className="grid shrink-0 gap-3 sm:grid-cols-3 xl:grid-cols-5">
        <div className="rounded-lg border border-border bg-card p-4">
          <p className="text-xs text-muted-foreground">参编单位总数</p>
          <p className="mt-1 text-2xl font-semibold tabular-nums">{data.summary.total}</p>
        </div>
        {MEMBER_TYPE_OPTIONS.filter((option) => option.value).map((option) => {
          const stat = data.summary.typeDistribution.find((item) => item.type === option.value);
          return (
            <div key={option.value} className="rounded-lg border border-border bg-card p-4">
              <p className="text-xs text-muted-foreground">{option.label}</p>
              <p className="mt-1 text-2xl font-semibold tabular-nums">
                {stat?.count ?? 0}
                <span className="ml-2 text-xs font-normal text-muted-foreground">
                  {(stat?.percentage ?? 0).toFixed(1)}%
                </span>
              </p>
            </div>
          );
        })}
      </section>

      <p className="shrink-0 text-xs text-muted-foreground">
        贡献度 = 3.0 + 0.4 × 所属项目数 + 0.1 × 意见数，最高 5.0；两项均为 0 时显示「—」。
      </p>

      <form
        className="flex flex-wrap items-center gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          setApplied({ ...filters });
          setPage(1);
        }}
      >
        <div className="flex items-center gap-2">
          <span className="shrink-0 whitespace-nowrap text-xs text-muted-foreground">单位名称</span>
          <Input
            value={filters.keyword}
            onChange={(event) => setFilters({ ...filters, keyword: event.target.value })}
            placeholder="单位名称关键词"
            className="h-8 w-44"
          />
        </div>
        <div className="flex items-center gap-2">
          <span className="shrink-0 whitespace-nowrap text-xs text-muted-foreground">单位类型</span>
          <Select
            value={filters.type}
            onChange={(value) => setFilters({ ...filters, type: value })}
            options={MEMBER_TYPE_OPTIONS}
            ariaLabel="单位类型"
            className="w-28"
          />
        </div>
        <div className="flex items-center gap-2">
          <span className="shrink-0 whitespace-nowrap text-xs text-muted-foreground">来源渠道</span>
          <Select
            value={filters.sourceChannel}
            onChange={(value) => setFilters({ ...filters, sourceChannel: value })}
            options={MEMBER_SOURCE_OPTIONS}
            ariaLabel="来源渠道"
            className="w-28"
          />
        </div>
        <div className="flex items-center gap-2">
          <span className="shrink-0 whitespace-nowrap text-xs text-muted-foreground">意向状态</span>
          <Select
            value={filters.intentionStatus}
            onChange={(value) => setFilters({ ...filters, intentionStatus: value })}
            options={MEMBER_INTENTION_OPTIONS}
            ariaLabel="意向状态"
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
            setFilters(EMPTY_FILTERS);
            setApplied(EMPTY_FILTERS);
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
            新增单位
          </Button>
        ) : null}
        {canExport ? (
          <DropdownMenu>
            <DropdownMenuTrigger render={<Button type="button" variant="outline" disabled={exporting} />}>
              <DownloadIcon className="size-4" />
              {exporting ? '导出中…' : '导出 Excel'}
              <ChevronDownIcon className="size-4" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="min-w-44">
              <DropdownMenuItem disabled={exporting} onClick={() => void exportMembers('filtered')}>
                导出当前筛选结果
              </DropdownMenuItem>
              <DropdownMenuItem disabled={exporting} onClick={() => void exportMembers('all')}>
                导出全部数据
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        ) : null}
      </div>

      {actionMessage ? <InlineFeedback text={actionMessage} tone={actionTone} /> : null}
      {listQuery.isError ? <p className="text-sm text-destructive">参编单位列表加载失败。</p> : null}

      <div className="min-h-60 flex-1 rounded-lg border border-border bg-card">
        <Table containerClassName="h-full overflow-y-auto">
          <TableHeader className="sticky top-0 z-10 [&_th]:bg-muted">
            <TableRow>
              <SortableTableHead label="单位编号" sortKey="code" activeKey={sortBy} order={sortOrder} onSort={toggleSort} />
              <SortableTableHead label="单位名称" sortKey="name" activeKey={sortBy} order={sortOrder} onSort={toggleSort} />
              <SortableTableHead label="单位类型" sortKey="type" activeKey={sortBy} order={sortOrder} onSort={toggleSort} />
              <TableHead>联系人 / 职务</TableHead>
              <TableHead>联系电话</TableHead>
              <SortableTableHead label="来源渠道" sortKey="sourceChannel" activeKey={sortBy} order={sortOrder} onSort={toggleSort} />
              <SortableTableHead label="意向状态" sortKey="intentionStatus" activeKey={sortBy} order={sortOrder} onSort={toggleSort} />
              <TableHead className="text-right">所属项目数</TableHead>
              <SortableTableHead label="贡献度" sortKey="contribution" activeKey={sortBy} order={sortOrder} onSort={toggleSort} align="right" />
              <TableHead className="text-right">操作</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {listQuery.isPending ? (
              <TableRow>
                <TableCell colSpan={10} className="text-muted-foreground">
                  加载中…
                </TableCell>
              </TableRow>
            ) : data.items.length === 0 ? (
              <TableRow>
                <TableCell colSpan={10} className="text-muted-foreground">
                  暂无参编单位
                </TableCell>
              </TableRow>
            ) : (
              data.items.map((member) => (
                <TableRow key={member.id}>
                  <TableCell>
                    <button
                      type="button"
                      className="cursor-pointer text-primary hover:underline"
                      onClick={() => setViewing(member)}
                    >
                      {member.code}
                    </button>
                  </TableCell>
                  <TableCell className="max-w-52 truncate" title={member.name}>
                    {member.name}
                  </TableCell>
                  <TableCell>
                    {GROUP_STANDARD_MEMBER_TYPE_LABELS[member.type as GroupStandardMemberType] ?? member.type}
                  </TableCell>
                  <TableCell>{member.contact}</TableCell>
                  <TableCell>{maskPhone(member.phone)}</TableCell>
                  <TableCell>
                    {GROUP_STANDARD_MEMBER_SOURCE_LABELS[member.sourceChannel as GroupStandardMemberSource] ??
                      member.sourceChannel}
                  </TableCell>
                  <TableCell>
                    {GROUP_STANDARD_MEMBER_INTENTION_LABELS[
                      member.intentionStatus as GroupStandardMemberIntention
                    ] ?? member.intentionStatus}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{member.projectCount}</TableCell>
                  <TableCell className="text-right tabular-nums">{member.contribution}</TableCell>
                  <TableCell>
                    <div className="flex items-center justify-end gap-1">
                      <Button
                        size="icon-sm"
                        variant="ghost"
                        aria-label="详情"
                        title="详情"
                        onClick={() => setViewing(member)}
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
                              setEditing(member);
                              setDialogOpen(true);
                            }}
                          >
                            <PencilIcon className="size-4" />
                          </Button>
                          <Button
                            size="icon-sm"
                            variant="ghost"
                            aria-label="删除"
                            title="删除"
                            className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                            onClick={() => void removeMember(member)}
                          >
                            <Trash2Icon className="size-4" />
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
              <TableCell />
              <TableCell />
              <TableCell />
              <TableCell className="text-right tabular-nums">{data.summary.projectCountTotal}</TableCell>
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

      <MemberDetailDialog
        open={Boolean(viewing)}
        onOpenChange={(open) => {
          if (!open) {
            setViewing(null);
          }
        }}
        member={viewing}
        onEdit={(member) => {
          setViewing(null);
          setEditing(member);
          setDialogOpen(true);
        }}
      />

      <MemberDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        member={editing}
        canViewProjects={canViewProjects}
        onSaved={reload}
      />
    </div>
  );
}

function MemberDialog({
  open,
  onOpenChange,
  member,
  canViewProjects,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  member: Member | null;
  canViewProjects: boolean;
  onSaved: () => Promise<void>;
}): React.ReactElement {
  const [form, setForm] = useState({
    name: '',
    type: 'law_firm',
    contact: '',
    phone: '',
    sourceChannel: 'direct_invitation',
    intentionStatus: 'communicating',
    participationRole: '',
    note: '',
  });
  const [projectIds, setProjectIds] = useState<string[]>([]);
  const [projectSearch, setProjectSearch] = useState('');
  const [projectSearchTerm, setProjectSearchTerm] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [warning, setWarning] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) {
      return;
    }
    const timer = setTimeout(() => setProjectSearchTerm(projectSearch.trim()), 300);
    return () => clearTimeout(timer);
  }, [projectSearch, open]);

  const projectsQuery = useInfiniteQuery({
    queryKey: ['group-standard-member-project-options', projectSearchTerm],
    enabled: open && canViewProjects,
    initialPageParam: 1,
    queryFn: async ({ pageParam }) => {
      const { data, response } = await api.GET('/api/v1/group-standard/projects', {
        params: {
          query: {
            page: pageParam,
            pageSize: 20,
            ...(projectSearchTerm ? { keyword: projectSearchTerm } : {}),
          },
        },
      });
      return response.ok && data ? { items: data.items, total: data.total } : { items: [], total: 0 };
    },
    getNextPageParam: (lastPage, allPages) => {
      const loaded = allPages.reduce((sum, page) => sum + page.items.length, 0);
      return loaded < lastPage.total ? allPages.length + 1 : undefined;
    },
  });
  const projectOptions = (projectsQuery.data?.pages ?? [])
    .flatMap((page) => page.items)
    .filter((project, index, list) => list.findIndex((item) => item.id === project.id) === index)
    .map((project) => ({ value: project.id, label: project.name }));

  useEffect(() => {
    if (!open) {
      return;
    }
    setError(null);
    setWarning(null);
    setProjectSearch('');
    setProjectSearchTerm('');
    setProjectIds(member?.projectIds ?? []);
    setForm(
      member
        ? {
            name: member.name,
            type: member.type,
            contact: member.contact,
            phone: member.phone,
            sourceChannel: member.sourceChannel,
            intentionStatus: member.intentionStatus,
            participationRole: member.participationRole ?? '',
            note: member.note,
          }
        : {
            name: '',
            type: 'law_firm',
            contact: '',
            phone: '',
            sourceChannel: 'direct_invitation',
            intentionStatus: 'communicating',
            participationRole: '',
            note: '',
          },
    );
  }, [open, member]);

  async function submit(event: React.FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setSaving(true);
    setError(null);
    setWarning(null);
    try {
      const body = {
        name: form.name,
        type: form.type as GroupStandardMemberType,
        contact: form.contact,
        phone: form.phone,
        sourceChannel: form.sourceChannel as GroupStandardMemberSource,
        intentionStatus: form.intentionStatus as GroupStandardMemberIntention,
        participationRole: (form.participationRole || null) as 'drafting' | 'opinion' | null,
        note: form.note,
        projectIds,
      };
      const result = member
        ? await api.PUT('/api/v1/group-standard/members/{id}', {
            params: { path: { id: member.id } },
            body,
          })
        : await api.POST('/api/v1/group-standard/members', { body });
      if (!result.response.ok || !result.data) {
        setError(apiErrorMessage(result.error, result.response.status));
        return;
      }
      if (result.data.warnings?.includes('DUPLICATE_NAME')) {
        setWarning('已存在同名单位，已保存但请确认是否重复。');
        await onSaved();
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
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{member ? '编辑参编单位' : '新增参编单位'}</DialogTitle>
          <DialogDescription>单位编号与贡献度自动生成；允许重名，保存时会提示但不阻断。</DialogDescription>
        </DialogHeader>
        <form className="grid gap-3" onSubmit={(event) => void submit(event)}>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="grid gap-1 sm:col-span-2">
              <Label>单位名称</Label>
              <Input value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} />
            </div>
            <div className="grid gap-1">
              <Label>单位类型</Label>
              <Select
                value={form.type}
                onChange={(value) => setForm({ ...form, type: value })}
                options={MEMBER_TYPE_OPTIONS.filter((item) => item.value)}
              />
            </div>
            <div className="grid gap-1">
              <Label>来源渠道</Label>
              <Select
                value={form.sourceChannel}
                onChange={(value) => setForm({ ...form, sourceChannel: value })}
                options={MEMBER_SOURCE_OPTIONS.filter((item) => item.value)}
              />
            </div>
            <div className="grid gap-1">
              <Label>联系人 / 职务</Label>
              <Input value={form.contact} onChange={(event) => setForm({ ...form, contact: event.target.value })} />
            </div>
            <div className="grid gap-1">
              <Label>联系电话</Label>
              <Input value={form.phone} onChange={(event) => setForm({ ...form, phone: event.target.value })} />
            </div>
            <div className="grid gap-1">
              <Label>意向状态</Label>
              <Select
                value={form.intentionStatus}
                onChange={(value) => setForm({ ...form, intentionStatus: value })}
                options={MEMBER_INTENTION_OPTIONS.filter((item) => item.value)}
              />
            </div>
            <div className="grid gap-1">
              <Label>参与角色</Label>
              <Select
                value={form.participationRole}
                onChange={(value) => setForm({ ...form, participationRole: value })}
                options={MEMBER_ROLE_OPTIONS}
              />
            </div>
          </div>
          <div className="grid gap-1">
            <Label>备注</Label>
            <Textarea rows={2} value={form.note} onChange={(event) => setForm({ ...form, note: event.target.value })} />
          </div>
          <div className="grid gap-1">
            <Label>所属项目（可暂不关联）</Label>
            {!canViewProjects ? (
              <p className="text-xs text-muted-foreground">缺少项目查看权限，保留现有项目关联。</p>
            ) : (
              <MultiSelect
                values={projectIds}
                onChange={setProjectIds}
                options={projectOptions}
                selectedOptions={(member?.projects ?? []).map((project) => ({
                  value: project.id,
                  label: project.name,
                }))}
                searchValue={projectSearch}
                onSearchChange={setProjectSearch}
                placeholder="搜索项目名称…"
                emptyText="暂无可选项目。"
                loading={projectsQuery.isFetching}
                hasMore={projectsQuery.hasNextPage}
                onLoadMore={() => void projectsQuery.fetchNextPage()}
                ariaLabel="所属项目"
              />
            )}
          </div>
          {warning ? <InlineFeedback text={warning} tone="success" variant="compact" /> : null}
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
