'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ChevronDownIcon,
  DownloadIcon,
  EyeIcon,
  PencilIcon,
  PlusIcon,
  Trash2Icon,
  UploadIcon,
} from 'lucide-react';
import {
  GROUP_STANDARD_OPINION_STATUS_LABELS,
  type ApiSchemas,
  type GroupStandardOpinionStatus,
} from '@mcc/shared';
import { useCan } from '@/components/auth/permission-context';
import { OpinionDetailDialog } from '@/components/group-standard/opinion-detail-dialog';
import { OpinionDialog } from '@/components/group-standard/opinion-dialog';
import { OpinionHandleDialog } from '@/components/group-standard/opinion-handle-dialog';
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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { InlineFeedback } from '@/components/ui/inline-feedback';
import { Input } from '@/components/ui/input';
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
import { api } from '@/lib/api';
import { apiErrorMessage, networkErrorMessage } from '@/lib/api-error';
import { useTransientMessage } from '@/lib/use-transient-message';
import { OPINION_STATUS_OPTIONS, saveBlobResponse } from '@/lib/group-standard';

// 征集意见（product/团标.md R-团标-004）：全局列表 + 导入导出；处理在详情页完成。
// 页面形态按平台列表页模式，统计卡作为领域增量位于筛选区之上。

type OpinionList = ApiSchemas['GroupStandardOpinionListDto'];
type ImportResult = ApiSchemas['GroupStandardImportResultDto'];

const EMPTY_LIST: OpinionList = {
  total: 0,
  items: [],
  summary: { total: 0, pending: 0, accepted: 0, partiallyAccepted: 0, rejected: 0 },
};
const PAGE_SIZE = 20;

type SortKey = 'code' | 'projectName' | 'memberName' | 'clauseNo' | 'submittedAt' | 'status';

interface Filters {
  projectId: string;
  associationId: string;
  memberId: string;
  clauseNo: string;
  submittedFrom: string;
  submittedTo: string;
  status: string;
}

const EMPTY_FILTERS: Filters = {
  projectId: '',
  associationId: '',
  memberId: '',
  clauseNo: '',
  submittedFrom: '',
  submittedTo: '',
  status: '',
};

export default function GroupStandardOpinionsPage(): React.ReactElement {
  const canManage = useCan('group_standard:opinion:manage');
  const canImport = useCan('group_standard:opinion:import');
  const canExport = useCan('group_standard:opinion:export');
  const canViewProjects = useCan('group_standard:project:view');
  const canViewAssociations = useCan('group_standard:association:view');
  const canViewMembers = useCan('group_standard:member:view');
  const queryClient = useQueryClient();
  const confirm = useConfirm();

  const [filters, setFilters] = useState<Filters>(EMPTY_FILTERS);
  const [applied, setApplied] = useState<Filters>(EMPTY_FILTERS);
  const [page, setPage] = useState(1);
  const [sortBy, setSortBy] = useState<SortKey>('submittedAt');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');
  const [exporting, setExporting] = useState(false);
  const { message: actionMessage, tone: actionTone, show: showAction, clear: clearAction } =
    useTransientMessage();
  const [createOpen, setCreateOpen] = useState(false);
  const [detailOpinion, setDetailOpinion] = useState<ApiSchemas['GroupStandardOpinionDto'] | null>(null);
  const [editOpen, setEditOpen] = useState(false);
  const [editingOpinion, setEditingOpinion] = useState<ApiSchemas['GroupStandardOpinionDto'] | null>(null);
  const [handlingOpinion, setHandlingOpinion] = useState<ApiSchemas['GroupStandardOpinionDto'] | null>(null);

  const [importOpen, setImportOpen] = useState(false);
  const [importFile, setImportFile] = useState<File | null>(null);
  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState<ImportResult | null>(null);
  const [importError, setImportError] = useState<string | null>(null);

  const query = useMemo(
    () => ({
      projectId: applied.projectId || undefined,
      associationId: applied.associationId || undefined,
      memberId: applied.memberId || undefined,
      clauseNo: applied.clauseNo || undefined,
      submittedFrom: applied.submittedFrom || undefined,
      submittedTo: applied.submittedTo || undefined,
      status: (applied.status || undefined) as GroupStandardOpinionStatus | undefined,
    }),
    [applied],
  );

  const listQuery = useQuery({
    queryKey: ['group-standard-opinions', page, query, sortBy, sortOrder],
    queryFn: async (): Promise<OpinionList> => {
      const { data, response } = await api.GET('/api/v1/group-standard/opinions', {
        params: { query: { page, pageSize: PAGE_SIZE, sortBy, sortOrder, ...query } },
      });
      if (!response.ok || !data) {
        throw new Error('加载失败');
      }
      return data;
    },
  });

  const projectsQuery = useQuery({
    queryKey: ['group-standard-project-options'],
    enabled: canViewProjects,
    queryFn: async () => {
      const { data, response } = await api.GET('/api/v1/group-standard/projects', {
        params: { query: { page: 1, pageSize: 100 } },
      });
      return response.ok && data ? data.items : [];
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

  const membersQuery = useQuery({
    queryKey: ['group-standard-member-options'],
    enabled: canViewMembers,
    queryFn: async () => {
      const { data, response } = await api.GET('/api/v1/group-standard/members', {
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
    await queryClient.invalidateQueries({ queryKey: ['group-standard-opinions'] });
    await queryClient.invalidateQueries({ queryKey: ['group-standard-dashboard'] });
  }

  async function removeOpinion(opinion: ApiSchemas['GroupStandardOpinionDto']): Promise<void> {
    clearAction();
    try {
      const ok = await confirm({
        title: '删除意见',
        description: `将删除意见「${opinion.code}」，删除后不可恢复。`,
        confirmText: '删除',
        tone: 'danger',
        onConfirm: async () => {
          const { error: apiError, response } = await api.DELETE(
            '/api/v1/group-standard/opinions/{id}',
            { params: { path: { id: opinion.id } } },
          );
          if (!response.ok) {
            throw new Error(apiErrorMessage(apiError, response.status));
          }
        },
      });
      if (ok) {
        await reload();
        await queryClient.invalidateQueries({ queryKey: ['group-standard-project'] });
        await queryClient.invalidateQueries({ queryKey: ['group-standard-projects'] });
      }
    } catch (error) {
      showAction(error instanceof Error && error.message ? error.message : '删除失败，请稍后重试', 'error');
    }
  }

  async function exportOpinions(range: 'filtered' | 'all'): Promise<void> {
    clearAction();
    setExporting(true);
    try {
      const { data: blob, response } = await api.GET('/api/v1/group-standard/opinions/export', {
        params: { query: { ...query, range } },
        parseAs: 'blob',
      });
      if (!response.ok || !(blob instanceof Blob)) {
        throw new Error(`导出失败（HTTP ${response.status}）`);
      }
      const name = await saveBlobResponse(blob, response, '团标征集意见清单.xlsx');
      showAction(`已导出 ${name}`, 'success');
    } catch (error) {
      showAction(error instanceof Error ? error.message : '导出失败，请稍后重试', 'error');
    } finally {
      setExporting(false);
    }
  }

  async function downloadTemplate(): Promise<void> {
    setImportError(null);
    try {
      const { data: blob, response } = await api.GET('/api/v1/group-standard/opinions/import-template', {
        parseAs: 'blob',
      });
      if (!response.ok || !(blob instanceof Blob)) {
        throw new Error(`下载失败（HTTP ${response.status}）`);
      }
      await saveBlobResponse(blob, response, '团标意见导入模板.xlsx');
    } catch {
      setImportError('模板下载失败，请稍后重试');
    }
  }

  async function submitImport(): Promise<void> {
    if (!importFile) {
      setImportError('请选择导入文件');
      return;
    }
    setImporting(true);
    setImportError(null);
    setImportResult(null);
    try {
      const formData = new FormData();
      formData.append('file', importFile);
      const { data: result, error: apiError, response } = await api.POST(
        '/api/v1/group-standard/opinions/import',
        {
          body: formData as unknown as { file: string },
        },
      );
      if (!response.ok || !result) {
        setImportError(apiErrorMessage(apiError, response.status));
        return;
      }
      setImportResult(result);
      await reload();
    } catch {
      setImportError(networkErrorMessage());
    } finally {
      setImporting(false);
    }
  }

  return (
    <div className="flex h-full min-h-0 flex-col gap-3">
      <section className="grid shrink-0 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { label: '意见总数', value: data.summary.total },
          { label: '待处理', value: data.summary.pending },
          { label: '已采纳', value: data.summary.accepted },
          {
            label: '部分采纳 / 不采纳',
            value: data.summary.partiallyAccepted + data.summary.rejected,
            hint: `部分采纳 ${data.summary.partiallyAccepted} · 不采纳 ${data.summary.rejected}`,
          },
        ].map((card) => (
          <div key={card.label} className="rounded-lg border border-border bg-card p-4">
            <p className="text-xs text-muted-foreground">{card.label}</p>
            <p className="mt-1 text-2xl font-semibold tabular-nums">{card.value}</p>
            {'hint' in card ? (
              <p className="mt-1 text-xs text-muted-foreground">{card.hint}</p>
            ) : null}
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
        {canViewProjects ? (
          <div className="flex items-center gap-2">
            <span className="shrink-0 whitespace-nowrap text-xs text-muted-foreground">团标题目</span>
            <Select
              value={filters.projectId}
              onChange={(value) => setFilters({ ...filters, projectId: value })}
              options={[
                { value: '', label: '全部项目' },
                ...(projectsQuery.data ?? []).map((item) => ({ value: item.id, label: item.name })),
              ]}
              ariaLabel="团标题目"
              className="w-40"
            />
          </div>
        ) : null}
        {canViewAssociations ? (
          <div className="flex items-center gap-2">
            <span className="shrink-0 whitespace-nowrap text-xs text-muted-foreground">归口协会</span>
            <Select
              value={filters.associationId}
              onChange={(value) => setFilters({ ...filters, associationId: value })}
              options={[
                { value: '', label: '全部协会' },
                ...(associationsQuery.data ?? []).map((item) => ({
                  value: item.id,
                  label: item.shortName || item.name,
                })),
              ]}
              ariaLabel="归口协会"
              className="w-32"
            />
          </div>
        ) : null}
        {canViewMembers ? (
          <div className="flex items-center gap-2">
            <span className="shrink-0 whitespace-nowrap text-xs text-muted-foreground">提出单位</span>
            <Select
              value={filters.memberId}
              onChange={(value) => setFilters({ ...filters, memberId: value })}
              options={[
                { value: '', label: '全部单位' },
                ...(membersQuery.data ?? []).map((item) => ({ value: item.id, label: item.name })),
              ]}
              ariaLabel="提出单位"
              className="w-36"
            />
          </div>
        ) : null}
        <div className="flex items-center gap-2">
          <span className="shrink-0 whitespace-nowrap text-xs text-muted-foreground">条款编号</span>
          <Input
            value={filters.clauseNo}
            onChange={(event) => setFilters({ ...filters, clauseNo: event.target.value })}
            placeholder="条款编号"
            className="h-8 w-28"
          />
        </div>
        <div className="flex items-center gap-2">
          <span className="shrink-0 whitespace-nowrap text-xs text-muted-foreground">提交开始日</span>
          <DatePicker
            value={filters.submittedFrom}
            onChange={(value) => setFilters({ ...filters, submittedFrom: value })}
            placeholder="提交开始日"
            className="w-32"
          />
        </div>
        <div className="flex items-center gap-2">
          <span className="shrink-0 whitespace-nowrap text-xs text-muted-foreground">提交结束日</span>
          <DatePicker
            value={filters.submittedTo}
            onChange={(value) => setFilters({ ...filters, submittedTo: value })}
            placeholder="提交结束日"
            className="w-32"
          />
        </div>
        <div className="flex items-center gap-2">
          <span className="shrink-0 whitespace-nowrap text-xs text-muted-foreground">处理状态</span>
          <Select
            value={filters.status}
            onChange={(value) => setFilters({ ...filters, status: value })}
            options={OPINION_STATUS_OPTIONS}
            ariaLabel="处理状态"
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
              setCreateOpen(true);
            }}
          >
            <PlusIcon className="size-4" />
            新增意见
          </Button>
        ) : null}
        {canImport ? (
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              clearAction();
              setImportOpen(true);
            }}
          >
            <UploadIcon className="size-4" />
            导入意见表
          </Button>
        ) : null}
        {canExport ? (
          <DropdownMenu>
            <DropdownMenuTrigger render={<Button type="button" variant="outline" disabled={exporting} />}>
              <DownloadIcon className="size-4" />
              {exporting ? '导出中…' : '导出清单'}
              <ChevronDownIcon className="size-4" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="min-w-44">
              <DropdownMenuItem disabled={exporting} onClick={() => void exportOpinions('filtered')}>
                导出当前筛选结果
              </DropdownMenuItem>
              <DropdownMenuItem disabled={exporting} onClick={() => void exportOpinions('all')}>
                导出全部数据
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        ) : null}
      </div>

      {actionMessage ? <InlineFeedback text={actionMessage} tone={actionTone} /> : null}
      {listQuery.isError ? <p className="text-sm text-destructive">意见列表加载失败。</p> : null}

      <div className="min-h-60 flex-1 rounded-lg border border-border bg-card">
        <Table containerClassName="h-full overflow-y-auto">
          <TableHeader className="sticky top-0 z-10 [&_th]:bg-muted">
            <TableRow>
              <SortableTableHead label="意见编号" sortKey="code" activeKey={sortBy} order={sortOrder} onSort={toggleSort} />
              <SortableTableHead label="团标题目" sortKey="projectName" activeKey={sortBy} order={sortOrder} onSort={toggleSort} />
              <SortableTableHead label="提出单位" sortKey="memberName" activeKey={sortBy} order={sortOrder} onSort={toggleSort} />
              <SortableTableHead label="条款编号" sortKey="clauseNo" activeKey={sortBy} order={sortOrder} onSort={toggleSort} />
              <TableHead>修改建议</TableHead>
              <SortableTableHead label="提交时间" sortKey="submittedAt" activeKey={sortBy} order={sortOrder} onSort={toggleSort} />
              <SortableTableHead label="处理状态" sortKey="status" activeKey={sortBy} order={sortOrder} onSort={toggleSort} />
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
                  暂无意见
                </TableCell>
              </TableRow>
            ) : (
              data.items.map((opinion) => (
                <TableRow key={opinion.id}>
                  <TableCell>
                    <button
                      type="button"
                      className="cursor-pointer text-primary hover:underline"
                      onClick={() => setDetailOpinion(opinion)}
                    >
                      {opinion.code}
                    </button>
                  </TableCell>
                  <TableCell className="max-w-48 truncate">
                    <Link
                      href={`/admin/group-standards/projects/${opinion.projectId}`}
                      className="text-primary hover:underline"
                      title={opinion.projectName}
                    >
                      {opinion.projectName}
                    </Link>
                  </TableCell>
                  <TableCell>{opinion.memberName}</TableCell>
                  <TableCell>{opinion.clauseNo}</TableCell>
                  <TableCell className="max-w-60 truncate" title={opinion.suggestion}>
                    {opinion.suggestion}
                  </TableCell>
                  <TableCell>{opinion.submittedAt ?? '—'}</TableCell>
                  <TableCell>
                    {GROUP_STANDARD_OPINION_STATUS_LABELS[
                      opinion.status as GroupStandardOpinionStatus
                    ] ?? opinion.status}
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex items-center justify-end gap-1">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        aria-label="详情处理"
                        title="详情处理"
                        onClick={() => setDetailOpinion(opinion)}
                      >
                        <EyeIcon className="size-4" />
                      </Button>
                      {canManage ? (
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          aria-label="编辑意见"
                          title="编辑意见"
                          onClick={() => {
                            setEditingOpinion(opinion);
                            setEditOpen(true);
                          }}
                        >
                          <PencilIcon className="size-4" />
                        </Button>
                      ) : null}
                      {canManage ? (
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          aria-label="删除"
                          title="删除"
                          onClick={() => void removeOpinion(opinion)}
                        >
                          <Trash2Icon className="size-4" />
                        </Button>
                      ) : null}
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

      <OpinionDialog open={createOpen} onOpenChange={setCreateOpen} onSaved={reload} />

      <OpinionDetailDialog
        open={Boolean(detailOpinion)}
        onOpenChange={(open) => {
          if (!open) {
            setDetailOpinion(null);
          }
        }}
        opinion={detailOpinion}
        onEdit={(opinion) => {
          setDetailOpinion(null);
          setEditingOpinion(opinion);
          setEditOpen(true);
        }}
        onHandle={(opinion) => {
          setDetailOpinion(null);
          setHandlingOpinion(opinion);
        }}
      />

      <OpinionHandleDialog
        open={Boolean(handlingOpinion)}
        onOpenChange={(open) => {
          if (!open) {
            setHandlingOpinion(null);
          }
        }}
        opinion={handlingOpinion}
        onSaved={() => showAction('处理已保存')}
      />

      <OpinionDialog
        open={editOpen}
        onOpenChange={setEditOpen}
        initial={
          editingOpinion
            ? {
                id: editingOpinion.id,
                projectId: editingOpinion.projectId,
                memberId: editingOpinion.memberId,
                contactName: editingOpinion.contactName,
                contactPhone: editingOpinion.contactPhone,
                clauseNo: editingOpinion.clauseNo,
                currentText: editingOpinion.currentText,
                suggestion: editingOpinion.suggestion,
                reason: editingOpinion.reason,
                submittedAt: editingOpinion.submittedAt ?? null,
              }
            : undefined
        }
        onSaved={reload}
      />

      <Dialog
        open={importOpen}
        onOpenChange={(open) => {
          setImportOpen(open);
          if (!open) {
            setImportFile(null);
            setImportResult(null);
            setImportError(null);
          }
        }}
      >
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>导入意见表</DialogTitle>
            <DialogDescription>
              项目按「团标题目 + 所属协会」匹配，单位按名称匹配；匹配失败的行失败并给出原因，成功行生成待处理意见。
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-3">
            <Button type="button" variant="outline" className="self-start" onClick={() => void downloadTemplate()}>
              <DownloadIcon className="size-4" />
              下载模板
            </Button>
            <Input
              type="file"
              accept=".xlsx"
              onChange={(event) => {
                setImportFile(event.target.files?.[0] ?? null);
                setImportResult(null);
                setImportError(null);
              }}
            />
            {importError ? <InlineFeedback text={importError} tone="error" variant="compact" /> : null}
            {importResult ? (
              <div className="rounded-md border border-border p-3 text-sm">
                <p>
                  成功 {importResult.success} 行 · 跳过 {importResult.skipped} 行 · 失败{' '}
                  {importResult.failed} 行
                </p>
                {importResult.errors.length > 0 ? (
                  <ul className="mt-2 max-h-40 space-y-1 overflow-y-auto text-xs text-destructive">
                    {importResult.errors.map((item) => (
                      <li key={`${item.row}-${item.message}`}>
                        第 {item.row} 行：{item.message}
                      </li>
                    ))}
                  </ul>
                ) : null}
              </div>
            ) : null}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setImportOpen(false)}>
              关闭
            </Button>
            <Button type="button" disabled={importing || !importFile} onClick={() => void submitImport()}>
              {importing ? '导入中…' : '开始导入'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
