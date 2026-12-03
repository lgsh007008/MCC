'use client';

import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckIcon, EyeIcon, PencilIcon, PlusIcon, Trash2Icon } from 'lucide-react';
import {
  GROUP_STANDARD_DIMENSION_LABELS,
  GROUP_STANDARD_PRIORITY_LABELS,
  GROUP_STANDARD_TOPIC_STATUS_LABELS,
  type ApiSchemas,
  type GroupStandardDimension,
  type GroupStandardPriority,
  type GroupStandardTopicStatus,
  type GroupStandardTopicStatusFilter,
} from '@mcc/shared';
import { useCan } from '@/components/auth/permission-context';
import { Button } from '@/components/ui/button';
import { useConfirm } from '@/components/ui/confirm-dialog';
import { DatePicker } from '@/components/ui/date-picker';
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
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Textarea } from '@/components/ui/textarea';
import { api } from '@/lib/api';
import { apiErrorMessage, networkErrorMessage } from '@/lib/api-error';
import { useTransientMessage } from '@/lib/use-transient-message';
import { DIMENSION_OPTIONS, PRIORITY_OPTIONS, TOPIC_STATUS_OPTIONS } from '@/lib/group-standard';

// 选题规划池（product/团标.md R-团标-003）：列表 + 统计同源；批准后生成项目，
// 选题保留在列表并标记为已转项目，只读可查看。
// 页面形态按平台列表页模式，统计卡作为领域增量位于筛选区之上。

type Topic = ApiSchemas['GroupStandardTopicDto'];
type TopicList = ApiSchemas['GroupStandardTopicListDto'];

const EMPTY_LIST: TopicList = {
  total: 0,
  items: [],
  summary: { total: 0, researching: 0, pendingReview: 0, onHold: 0 },
};
const PAGE_SIZE = 20;
const EDITABLE_STATUS = TOPIC_STATUS_OPTIONS.filter(
  (item) => item.value && item.value !== 'converted',
);

type SortKey =
  | 'code'
  | 'name'
  | 'dimension'
  | 'priority'
  | 'associationName'
  | 'expectedStartDate'
  | 'status'
  | 'updatedAt';

interface Filters {
  keyword: string;
  dimension: string;
  associationId: string;
  status: string;
}

const EMPTY_FILTERS: Filters = { keyword: '', dimension: '', associationId: '', status: '' };

export default function GroupStandardTopicsPage(): React.ReactElement {
  const canManage = useCan('group_standard:topic:manage');
  const canApprove = useCan('group_standard:topic:approve');
  const canViewAssociations = useCan('group_standard:association:view');
  const queryClient = useQueryClient();
  const confirm = useConfirm();

  const [filters, setFilters] = useState<Filters>(EMPTY_FILTERS);
  const [applied, setApplied] = useState<Filters>(EMPTY_FILTERS);
  const [page, setPage] = useState(1);
  const [sortBy, setSortBy] = useState<SortKey>('updatedAt');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');
  const { message: actionMessage, tone: actionTone, show: showAction, clear: clearAction } =
    useTransientMessage();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Topic | null>(null);
  const [viewOpen, setViewOpen] = useState(false);
  const [viewing, setViewing] = useState<Topic | null>(null);

  const listQuery = useQuery({
    queryKey: ['group-standard-topics', page, applied, sortBy, sortOrder],
    queryFn: async (): Promise<TopicList> => {
      const { data, response } = await api.GET('/api/v1/group-standard/topics', {
        params: {
          query: {
            page,
            pageSize: PAGE_SIZE,
            sortBy,
            sortOrder,
            keyword: applied.keyword || undefined,
            dimension: (applied.dimension || undefined) as GroupStandardDimension | undefined,
            associationId: applied.associationId || undefined,
            status: (applied.status || undefined) as GroupStandardTopicStatusFilter | undefined,
          },
        },
      });
      if (!response.ok || !data) {
        throw new Error('加载失败');
      }
      return data;
    },
  });

  const associationsQuery = useQuery({
    queryKey: ['group-standard-association-options'],
    enabled: canViewAssociations,
    queryFn: async () => {
      const { data, response } = await api.GET('/api/v1/group-standard/associations', {
        params: { query: { page: 1, pageSize: 100 } },
      });
      return response.ok && data ? data.items : [];
    },
  });

  const data = listQuery.data ?? EMPTY_LIST;
  const totalPages = Math.max(1, Math.ceil(data.total / PAGE_SIZE));

  useEffect(() => {
    clearAction();
  }, [page, applied, sortBy, sortOrder, clearAction]);

  const associationOptions = [
    { value: '', label: '全部' },
    ...(associationsQuery.data ?? []).map((item) => ({
      value: item.id,
      label: `${item.shortName || item.name}${item.status === 'inactive' ? '（已停用）' : ''}`,
    })),
  ];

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
    await queryClient.invalidateQueries({ queryKey: ['group-standard-topics'] });
    await queryClient.invalidateQueries({ queryKey: ['group-standard-dashboard'] });
  }

  async function approveTopic(topic: Topic): Promise<void> {
    clearAction();
    try {
      const ok = await confirm({
        title: '批准立项',
        description: `批准「${topic.name}」后将生成项目，选题保留在列表中并标记为「已转项目」；初始阶段为选题规划中，跟进人成为项目负责人。`,
        confirmText: '批准立项',
        onConfirm: async () => {
          const { data: project, response } = await api.POST(
            '/api/v1/group-standard/topics/{id}/approve',
            { params: { path: { id: topic.id } } },
          );
          if (!response.ok || !project) {
            throw new Error('批准失败');
          }
          showAction('立项成功，选题已标记为已转项目');
        },
      });
      if (ok) {
        await reload();
        await queryClient.invalidateQueries({ queryKey: ['group-standard-projects'] });
      }
    } catch {
      showAction('批准失败，请刷新后重试', 'error');
    }
  }

  async function removeTopic(topic: Topic): Promise<void> {
    clearAction();
    try {
      const ok = await confirm({
        title: '删除选题',
        description: `将删除选题「${topic.name}」，删除后不可恢复。已转项目的选题不能删除。`,
        confirmText: '删除',
        tone: 'danger',
        onConfirm: async () => {
          const { response } = await api.DELETE('/api/v1/group-standard/topics/{id}', {
            params: { path: { id: topic.id } },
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
      <section className="grid shrink-0 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {(
          [
            { label: '选题总数', value: data.summary.total, hint: '含已转项目' },
            { label: '调研中', value: data.summary.researching, hint: '' },
            { label: '待评审', value: data.summary.pendingReview, hint: '' },
            { label: '暂不推进', value: data.summary.onHold, hint: '' },
          ] satisfies { label: string; value: number; hint: string }[]
        ).map((card) => (
          <div key={card.label} className="rounded-lg border border-border bg-card p-4">
            <p className="text-xs text-muted-foreground">{card.label}</p>
            <div className="mt-1 flex items-baseline gap-2">
              <p className="text-2xl font-semibold tabular-nums">{card.value}</p>
              {card.hint ? <span className="text-xs text-muted-foreground">{card.hint}</span> : null}
            </div>
          </div>
        ))}
      </section>

      <form
        className="flex flex-wrap items-center gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          setApplied({ ...filters });
          setPage(1);
        }}
      >
        <div className="flex items-center gap-2">
          <span className="shrink-0 whitespace-nowrap text-xs text-muted-foreground">题目</span>
          <Input
            value={filters.keyword}
            onChange={(event) => setFilters({ ...filters, keyword: event.target.value })}
            placeholder="题目关键词"
            className="h-8 w-44"
          />
        </div>
        <div className="flex items-center gap-2">
          <span className="shrink-0 whitespace-nowrap text-xs text-muted-foreground">所属维度</span>
          <Select
            value={filters.dimension}
            onChange={(value) => setFilters({ ...filters, dimension: value })}
            options={DIMENSION_OPTIONS}
            ariaLabel="所属维度"
            className="w-36"
          />
        </div>
        {canViewAssociations ? (
          <div className="flex items-center gap-2">
            <span className="shrink-0 whitespace-nowrap text-xs text-muted-foreground">拟申报协会</span>
            <Select
              value={filters.associationId}
              onChange={(value) => setFilters({ ...filters, associationId: value })}
              options={associationOptions}
              ariaLabel="拟申报协会"
              className="w-36"
            />
          </div>
        ) : null}
        <div className="flex items-center gap-2">
          <span className="shrink-0 whitespace-nowrap text-xs text-muted-foreground">当前状态</span>
          <Select
            value={filters.status}
            onChange={(value) => setFilters({ ...filters, status: value })}
            options={TOPIC_STATUS_OPTIONS}
            ariaLabel="当前状态"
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
            新增选题
          </Button>
        ) : null}
      </div>

      {actionMessage ? <InlineFeedback text={actionMessage} tone={actionTone} /> : null}

      <div className="min-h-60 flex-1 rounded-lg border border-border bg-card">
        <Table containerClassName="h-full overflow-y-auto">
          <TableHeader className="sticky top-0 z-10 [&_th]:bg-muted">
            <TableRow>
              <SortableTableHead label="所属维度" sortKey="dimension" activeKey={sortBy} order={sortOrder} onSort={toggleSort} />
              <SortableTableHead label="题目" sortKey="name" activeKey={sortBy} order={sortOrder} onSort={toggleSort} />
              <TableHead>主要内容</TableHead>
              <TableHead>推荐原因</TableHead>
              <SortableTableHead label="优先级" sortKey="priority" activeKey={sortBy} order={sortOrder} onSort={toggleSort} />
              <SortableTableHead label="拟申报协会" sortKey="associationName" activeKey={sortBy} order={sortOrder} onSort={toggleSort} />
              <SortableTableHead label="预计立项时间" sortKey="expectedStartDate" activeKey={sortBy} order={sortOrder} onSort={toggleSort} />
              <SortableTableHead label="当前状态" sortKey="status" activeKey={sortBy} order={sortOrder} onSort={toggleSort} />
              <TableHead className="text-right">操作</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {listQuery.isPending ? (
              <TableRow>
                <TableCell colSpan={9} className="text-muted-foreground">
                  加载中…
                </TableCell>
              </TableRow>
            ) : data.items.length === 0 ? (
              <TableRow>
                <TableCell colSpan={9} className="text-muted-foreground">
                  暂无选题
                </TableCell>
              </TableRow>
            ) : (
              data.items.map((topic) => (
                <TableRow key={topic.id}>
                  <TableCell>
                    {GROUP_STANDARD_DIMENSION_LABELS[topic.dimension as GroupStandardDimension] ?? topic.dimension}
                  </TableCell>
                  <TableCell className="max-w-52">
                    <button
                      type="button"
                      className="block max-w-full cursor-pointer truncate text-left text-primary hover:underline"
                      title={topic.name}
                      onClick={() => {
                        setViewing(topic);
                        setViewOpen(true);
                      }}
                    >
                      {topic.name}
                    </button>
                  </TableCell>
                  <TableCell className="max-w-52 truncate" title={topic.summary}>
                    {topic.summary}
                  </TableCell>
                  <TableCell className="max-w-52 truncate" title={topic.recommendation}>
                    {topic.recommendation}
                  </TableCell>
                  <TableCell>
                    {GROUP_STANDARD_PRIORITY_LABELS[topic.priority as GroupStandardPriority] ?? topic.priority}
                  </TableCell>
                  <TableCell>
                    {topic.proposedAssociationName ?? '待定'}
                    {topic.proposedAssociationStatus === 'inactive' ? (
                      <span className="ml-1 text-xs text-muted-foreground">（已停用）</span>
                    ) : null}
                  </TableCell>
                  <TableCell>{topic.expectedStartDate ?? '—'}</TableCell>
                  <TableCell>
                    {GROUP_STANDARD_TOPIC_STATUS_LABELS[topic.status as GroupStandardTopicStatusFilter] ?? topic.status}
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center justify-end gap-1">
                      <Button
                        size="icon-sm"
                        variant="ghost"
                        aria-label="详情"
                        title="详情"
                        onClick={() => {
                          setViewing(topic);
                          setViewOpen(true);
                        }}
                      >
                        <EyeIcon className="size-4" />
                      </Button>
                      {topic.status === 'converted' ? null : (
                        <>
                          {canApprove && topic.status === 'pending_review' ? (
                            <Button
                              size="icon-sm"
                              variant="ghost"
                              aria-label="批准立项"
                              title="批准立项"
                              onClick={() => void approveTopic(topic)}
                            >
                              <CheckIcon className="size-4" />
                            </Button>
                          ) : null}
                          {canManage ? (
                            <>
                              <Button
                                size="icon-sm"
                                variant="ghost"
                                aria-label="编辑"
                                title="编辑"
                                onClick={() => {
                                  clearAction();
                                  setEditing(topic);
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
                                onClick={() => void removeTopic(topic)}
                              >
                                <Trash2Icon className="size-4" />
                              </Button>
                            </>
                          ) : null}
                        </>
                      )}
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
          第 {page} / {totalPages} 页 · 共 {data.total} 条
        </span>
        <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>
          上一页
        </Button>
        <Button variant="outline" size="sm" disabled={page >= totalPages} onClick={() => setPage(page + 1)}>
          下一页
        </Button>
      </div>

      <TopicDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        topic={editing}
        canViewAssociations={canViewAssociations}
        onSaved={reload}
      />

      <TopicViewDialog
        open={viewOpen}
        onOpenChange={setViewOpen}
        topic={viewing}
        canEdit={canManage && viewing?.status !== 'converted'}
        onEdit={(topic) => {
          setViewOpen(false);
          setEditing(topic);
          setDialogOpen(true);
        }}
      />
    </div>
  );
}

function TopicDialog({
  open,
  onOpenChange,
  topic,
  canViewAssociations,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  topic: Topic | null;
  canViewAssociations: boolean;
  onSaved: () => Promise<void>;
}): React.ReactElement {
  const [form, setForm] = useState({
    name: '',
    dimension: 'business_scenario_evaluation',
    summary: '',
    recommendation: '',
    priority: 'p1',
    proposedAssociationId: '',
    expectedStartDate: '',
    status: 'researching',
    reviewNote: '',
    ownerId: '',
  });
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const associationsQuery = useQuery({
    queryKey: ['group-standard-association-options'],
    enabled: open && canViewAssociations,
    queryFn: async () => {
      const { data, response } = await api.GET('/api/v1/group-standard/associations', {
        params: { query: { page: 1, pageSize: 100 } },
      });
      return response.ok && data ? data.items : [];
    },
  });

  const usersQuery = useQuery({
    queryKey: ['user-options'],
    enabled: open,
    queryFn: async () => {
      const { data, response } = await api.GET('/api/v1/users/options');
      return response.ok && data ? data.items : [];
    },
  });

  useEffect(() => {
    if (!open) {
      return;
    }
    setError(null);
    setForm(
      topic
        ? {
            name: topic.name,
            dimension: topic.dimension,
            summary: topic.summary,
            recommendation: topic.recommendation,
            priority: topic.priority,
            proposedAssociationId: topic.proposedAssociationId ?? '',
            expectedStartDate: topic.expectedStartDate ?? '',
            status: topic.status,
            reviewNote: topic.reviewNote,
            ownerId: topic.ownerId,
          }
        : {
            name: '',
            dimension: 'business_scenario_evaluation',
            summary: '',
            recommendation: '',
            priority: 'p1',
            proposedAssociationId: '',
            expectedStartDate: '',
            status: 'researching',
            reviewNote: '',
            ownerId: '',
          },
    );
  }, [open, topic]);

  const associationOptions = [
    { value: '', label: '待定' },
    ...(associationsQuery.data ?? [])
      .filter((item) => item.status === 'active' || item.id === topic?.proposedAssociationId)
      .map((item) => ({
        value: item.id,
        label: `${item.shortName || item.name}${item.status === 'inactive' ? '（已停用）' : ''}`,
      })),
  ];

  async function submit(event: React.FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const body = {
        name: form.name,
        dimension: form.dimension as GroupStandardDimension,
        summary: form.summary,
        recommendation: form.recommendation,
        priority: form.priority as GroupStandardPriority,
        proposedAssociationId: form.proposedAssociationId || null,
        expectedStartDate: form.expectedStartDate || null,
        status: form.status as GroupStandardTopicStatus,
        reviewNote: form.reviewNote,
        ownerId: form.ownerId,
      };
      const result = topic
        ? await api.PUT('/api/v1/group-standard/topics/{id}', {
            params: { path: { id: topic.id } },
            body,
          })
        : await api.POST('/api/v1/group-standard/topics', { body });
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
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{topic ? '编辑选题' : '新增选题'}</DialogTitle>
          <DialogDescription>已转项目状态不可手工选择；批准只能在「待评审」状态执行。</DialogDescription>
        </DialogHeader>
        <form className="grid gap-3" onSubmit={(event) => void submit(event)}>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="grid gap-1 sm:col-span-2">
              <Label>题目</Label>
              <Input value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} />
            </div>
            <div className="grid gap-1">
              <Label>所属维度</Label>
              <Select
                value={form.dimension}
                onChange={(value) => setForm({ ...form, dimension: value })}
                options={DIMENSION_OPTIONS.filter((item) => item.value)}
              />
            </div>
            <div className="grid gap-1">
              <Label>优先级</Label>
              <Select
                value={form.priority}
                onChange={(value) => setForm({ ...form, priority: value })}
                options={PRIORITY_OPTIONS.filter((item) => item.value)}
              />
            </div>
            <div className="grid gap-1">
              <Label>拟申报协会</Label>
              <Select
                value={form.proposedAssociationId}
                onChange={(value) => setForm({ ...form, proposedAssociationId: value })}
                options={associationOptions}
                disabled={!canViewAssociations}
              />
            </div>
            <div className="grid gap-1">
              <Label>预计立项时间</Label>
              <DatePicker
                value={form.expectedStartDate}
                onChange={(value) => setForm({ ...form, expectedStartDate: value })}
                placeholder="选择日期（可空）"
              />
            </div>
            <div className="grid gap-1">
              <Label>当前状态</Label>
              <Select
                value={form.status}
                onChange={(value) => setForm({ ...form, status: value })}
                options={EDITABLE_STATUS}
              />
            </div>
            <div className="grid gap-1">
              <Label>跟进人</Label>
              <Select
                value={form.ownerId}
                onChange={(value) => setForm({ ...form, ownerId: value })}
                options={(usersQuery.data ?? []).map((item) => ({ value: item.id, label: item.name }))}
                placeholder="选择跟进人"
              />
            </div>
          </div>
          <div className="grid gap-1">
            <Label>主要内容</Label>
            <Textarea rows={3} value={form.summary} onChange={(event) => setForm({ ...form, summary: event.target.value })} />
          </div>
          <div className="grid gap-1">
            <Label>推荐原因</Label>
            <Textarea
              rows={3}
              value={form.recommendation}
              onChange={(event) => setForm({ ...form, recommendation: event.target.value })}
              placeholder="按国际趋势与国内现状 / 客户需求与业务价值 / 公司专业优势三个方面描述"
            />
          </div>
          <div className="grid gap-1">
            <Label>评审意见</Label>
            <Textarea
              rows={2}
              value={form.reviewNote}
              onChange={(event) => setForm({ ...form, reviewNote: event.target.value })}
            />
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

// 已转项目选题只读查看：字段与编辑弹层一致，但不提供输入与保存。
function TopicViewDialog({
  open,
  onOpenChange,
  topic,
  canEdit,
  onEdit,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  topic: Topic | null;
  canEdit: boolean;
  onEdit?: (topic: Topic) => void;
}): React.ReactElement {
  const associationName = topic
    ? `${topic.proposedAssociationName ?? '待定'}${
        topic.proposedAssociationStatus === 'inactive' ? '（已停用）' : ''
      }`
    : '—';
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>选题详情</DialogTitle>
          <DialogDescription>选题详情只读；已转项目的选题不可编辑、删除或再次批准。</DialogDescription>
        </DialogHeader>
        {topic ? (
          <div className="grid gap-3 text-sm">
            <div className="grid gap-3 sm:grid-cols-2">
              <ViewField label="题目" value={topic.name} />
              <ViewField
                label="当前状态"
                value={
                  GROUP_STANDARD_TOPIC_STATUS_LABELS[topic.status as GroupStandardTopicStatusFilter] ??
                  topic.status
                }
              />
              <ViewField
                label="所属维度"
                value={
                  GROUP_STANDARD_DIMENSION_LABELS[topic.dimension as GroupStandardDimension] ??
                  topic.dimension
                }
              />
              <ViewField
                label="优先级"
                value={GROUP_STANDARD_PRIORITY_LABELS[topic.priority as GroupStandardPriority] ?? topic.priority}
              />
              <ViewField label="拟申报协会" value={associationName} />
              <ViewField label="预计立项时间" value={topic.expectedStartDate ?? '—'} />
              <ViewField label="跟进人" value={topic.ownerName || '—'} />
            </div>
            <ViewField label="主要内容" value={topic.summary} />
            <ViewField label="推荐原因" value={topic.recommendation} />
            <ViewField label="评审意见" value={topic.reviewNote || '—'} />
          </div>
        ) : null}
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            关闭
          </Button>
          {canEdit && onEdit && topic ? (
            <Button type="button" onClick={() => onEdit(topic)}>
              编辑选题
            </Button>
          ) : null}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function ViewField({ label, value }: { label: string; value: string }): React.ReactElement {
  return (
    <div className="grid gap-1">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="break-words whitespace-pre-wrap">{value || '—'}</p>
    </div>
  );
}
