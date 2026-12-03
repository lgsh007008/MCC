'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronDownIcon, DownloadIcon, EyeIcon, PencilIcon, UploadIcon } from 'lucide-react';
import {
  GROUP_STANDARD_DIMENSION_LABELS,
  GROUP_STANDARD_STAGE_LABELS,
  type ApiSchemas,
  type GroupStandardDimension,
  type GroupStandardStage,
} from '@mcc/shared';
import { useCan } from '@/components/auth/permission-context';
import { Button, buttonVariants } from '@/components/ui/button';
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
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { api } from '@/lib/api';
import { apiErrorMessage, networkErrorMessage } from '@/lib/api-error';
import { useTransientMessage } from '@/lib/use-transient-message';
import {
  DIMENSION_OPTIONS,
  STAGE_OPTIONS,
  saveBlobResponse,
} from '@/lib/group-standard';

// 项目台账（product/团标.md R-团标-002）：无新建入口，项目只能由选题批准或导入产生。
// 页面形态按平台列表页模式：筛选 → 批量操作 → 表格 → 分页，不设页面标题。

type ProjectRow = ApiSchemas['GroupStandardProjectDto'];
type ProjectList = ApiSchemas['GroupStandardProjectListDto'];
type ImportResult = ApiSchemas['GroupStandardImportResultDto'];

const EMPTY_LIST: ProjectList = { total: 0, items: [], summary: { memberCountTotal: 0 } };
const PAGE_SIZE = 20;

type SortKey =
  | 'name'
  | 'dimension'
  | 'associationName'
  | 'stage'
  | 'filingDate'
  | 'opinionDeadline'
  | 'publishDate'
  | 'updatedAt';

interface Filters {
  keyword: string;
  dimension: string;
  associationId: string;
  stage: string;
  memberId: string;
  ownerId: string;
}

const EMPTY_FILTERS: Filters = {
  keyword: '',
  dimension: '',
  associationId: '',
  stage: '',
  memberId: '',
  ownerId: '',
};

export default function GroupStandardProjectsPage(): React.ReactElement {
  const canManage = useCan('group_standard:project:manage');
  const canImport = useCan('group_standard:project:import');
  const canExport = useCan('group_standard:project:export');
  const canViewAssociations = useCan('group_standard:association:view');
  const canViewMembers = useCan('group_standard:member:view');
  const queryClient = useQueryClient();

  const [filters, setFilters] = useState<Filters>(EMPTY_FILTERS);
  const [applied, setApplied] = useState<Filters>(EMPTY_FILTERS);
  const [page, setPage] = useState(1);
  const [sortBy, setSortBy] = useState<SortKey>('updatedAt');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');
  const [exporting, setExporting] = useState(false);
  const { message: actionMessage, tone: actionTone, show: showAction, clear: clearAction } =
    useTransientMessage();

  const [importOpen, setImportOpen] = useState(false);
  const [importFile, setImportFile] = useState<File | null>(null);
  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState<ImportResult | null>(null);
  const [importError, setImportError] = useState<string | null>(null);

  const query = useMemo(
    () => ({
      keyword: applied.keyword || undefined,
      dimension: (applied.dimension || undefined) as GroupStandardDimension | undefined,
      associationId: applied.associationId || undefined,
      stage: (applied.stage || undefined) as GroupStandardStage | undefined,
      memberId: applied.memberId || undefined,
      ownerId: applied.ownerId || undefined,
    }),
    [applied],
  );

  const listQuery = useQuery({
    queryKey: ['group-standard-projects', page, query, sortBy, sortOrder],
    queryFn: async (): Promise<ProjectList> => {
      const { data, response } = await api.GET('/api/v1/group-standard/projects', {
        params: {
          query: { page, pageSize: PAGE_SIZE, sortBy, sortOrder, ...query },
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

  const usersQuery = useQuery({
    queryKey: ['user-options'],
    queryFn: async () => {
      const { data, response } = await api.GET('/api/v1/users/options');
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
  const memberOptions = [
    { value: '', label: '全部' },
    ...(membersQuery.data ?? []).map((item) => ({ value: item.id, label: item.name })),
  ];
  const ownerOptions = [
    { value: '', label: '全部' },
    ...(usersQuery.data ?? []).map((item) => ({ value: item.id, label: item.name })),
  ];

  function applyFilters(): void {
    setApplied({ ...filters });
    setPage(1);
  }

  function resetFilters(): void {
    setFilters(EMPTY_FILTERS);
    setApplied(EMPTY_FILTERS);
    setPage(1);
  }

  function toggleSort(next: SortKey): void {
    if (next === sortBy) {
      setSortOrder((current) => (current === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(next);
      setSortOrder('asc');
    }
    setPage(1);
  }

  async function exportProjects(range: 'filtered' | 'all'): Promise<void> {
    clearAction();
    setExporting(true);
    try {
      const { data: blob, response } = await api.GET('/api/v1/group-standard/projects/export', {
        params: { query: { ...query, range } },
        parseAs: 'blob',
      });
      if (!response.ok || !(blob instanceof Blob)) {
        throw new Error(`导出失败（HTTP ${response.status}）`);
      }
      const name = await saveBlobResponse(blob, response, '团标项目清单.xlsx');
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
      const { data: blob, response } = await api.GET('/api/v1/group-standard/projects/import-template', {
        parseAs: 'blob',
      });
      if (!response.ok || !(blob instanceof Blob)) {
        throw new Error(`下载失败（HTTP ${response.status}）`);
      }
      await saveBlobResponse(blob, response, '团标项目导入模板.xlsx');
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
      // openapi-fetch 对 FormData 原样发送；契约中的二进制字段在类型上按 string 描述。
      const { data: result, error: apiError, response } = await api.POST(
        '/api/v1/group-standard/projects/import',
        {
          body: formData as unknown as { file: string },
        },
      );
      if (!response.ok || !result) {
        setImportError(apiErrorMessage(apiError, response.status));
        return;
      }
      setImportResult(result);
      await queryClient.invalidateQueries({ queryKey: ['group-standard-projects'] });
      await queryClient.invalidateQueries({ queryKey: ['group-standard-dashboard'] });
    } catch {
      setImportError(networkErrorMessage());
    } finally {
      setImporting(false);
    }
  }

  return (
    <div className="flex h-full min-h-0 flex-col gap-3">
      <form
        className="flex flex-wrap items-center gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          applyFilters();
        }}
      >
        <div className="flex items-center gap-2">
          <span className="shrink-0 whitespace-nowrap text-xs text-muted-foreground">团标题目</span>
          <Input
            value={filters.keyword}
            onChange={(event) => setFilters({ ...filters, keyword: event.target.value })}
            placeholder="团标题目关键词"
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
            <span className="shrink-0 whitespace-nowrap text-xs text-muted-foreground">所属协会</span>
            <Select
              value={filters.associationId}
              onChange={(value) => setFilters({ ...filters, associationId: value })}
              options={associationOptions}
              ariaLabel="所属协会"
              className="w-36"
            />
          </div>
        ) : null}
        <div className="flex items-center gap-2">
          <span className="shrink-0 whitespace-nowrap text-xs text-muted-foreground">当前阶段</span>
          <Select
            value={filters.stage}
            onChange={(value) => setFilters({ ...filters, stage: value })}
            options={STAGE_OPTIONS}
            ariaLabel="当前阶段"
            className="w-32"
          />
        </div>
        {canViewMembers ? (
          <div className="flex items-center gap-2">
            <span className="shrink-0 whitespace-nowrap text-xs text-muted-foreground">参编单位</span>
            <Select
              value={filters.memberId}
              onChange={(value) => setFilters({ ...filters, memberId: value })}
              options={memberOptions}
              ariaLabel="参编单位"
              className="w-36"
            />
          </div>
        ) : null}
        <div className="flex items-center gap-2">
          <span className="shrink-0 whitespace-nowrap text-xs text-muted-foreground">负责人</span>
          <Select
            value={filters.ownerId}
            onChange={(value) => setFilters({ ...filters, ownerId: value })}
            options={ownerOptions}
            ariaLabel="负责人"
            className="w-32"
          />
        </div>
        <Button type="submit" variant="secondary">
          查询
        </Button>
        <Button type="button" variant="outline" onClick={resetFilters}>
          重置
        </Button>
      </form>

      <div className="flex items-center gap-2">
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
            导入 Excel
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
              <DropdownMenuItem disabled={exporting} onClick={() => void exportProjects('filtered')}>
                导出当前筛选结果
              </DropdownMenuItem>
              <DropdownMenuItem disabled={exporting} onClick={() => void exportProjects('all')}>
                导出全部数据
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        ) : null}
      </div>

      {actionMessage ? <InlineFeedback text={actionMessage} tone={actionTone} /> : null}
      {listQuery.isError ? <p className="text-sm text-destructive">项目列表加载失败。</p> : null}

      <div className="min-h-60 flex-1 rounded-lg border border-border bg-card">
        <Table containerClassName="h-full overflow-y-auto">
          <TableHeader className="sticky top-0 z-10 [&_th]:bg-muted">
            <TableRow>
              <SortableTableHead label="团标题目" sortKey="name" activeKey={sortBy} order={sortOrder} onSort={toggleSort} />
              <TableHead>标准编号</TableHead>
              <TableHead>所属维度</TableHead>
              <TableHead>所属协会</TableHead>
              <TableHead>当前阶段</TableHead>
              <SortableTableHead label="立项时间" sortKey="filingDate" activeKey={sortBy} order={sortOrder} onSort={toggleSort} />
              <SortableTableHead label="意见截止日" sortKey="opinionDeadline" activeKey={sortBy} order={sortOrder} onSort={toggleSort} />
              <SortableTableHead label="发布时间" sortKey="publishDate" activeKey={sortBy} order={sortOrder} onSort={toggleSort} />
              <TableHead>负责人</TableHead>
              <TableHead className="text-right">参编单位</TableHead>
              <TableHead className="text-right">操作</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {listQuery.isPending ? (
              <TableRow>
                <TableCell colSpan={11} className="text-muted-foreground">
                  加载中…
                </TableCell>
              </TableRow>
            ) : data.items.length === 0 ? (
              <TableRow>
                <TableCell colSpan={11} className="text-muted-foreground">
                  暂无项目
                </TableCell>
              </TableRow>
            ) : (
              data.items.map((project: ProjectRow) => (
                <TableRow key={project.id}>
                  <TableCell className="max-w-56 truncate">
                    <Link
                      href={`/admin/group-standards/projects/${project.id}`}
                      className="text-primary hover:underline"
                      title={project.name}
                    >
                      {project.name}
                    </Link>
                  </TableCell>
                  <TableCell>{project.standardCode ?? '待编制'}</TableCell>
                  <TableCell>
                    {GROUP_STANDARD_DIMENSION_LABELS[project.dimension as GroupStandardDimension] ??
                      project.dimension}
                  </TableCell>
                  <TableCell>
                    {project.associationName ?? '其他'}
                    {project.associationStatus === 'inactive' ? (
                      <span className="ml-1 text-xs text-muted-foreground">（已停用）</span>
                    ) : null}
                  </TableCell>
                  <TableCell>
                    {GROUP_STANDARD_STAGE_LABELS[project.stage as GroupStandardStage] ?? project.stage}
                  </TableCell>
                  <TableCell>{project.filingDate ?? '—'}</TableCell>
                  <TableCell>{project.opinionDeadline ?? '—'}</TableCell>
                  <TableCell>{project.publishDate ?? '—'}</TableCell>
                  <TableCell>{project.ownerName}</TableCell>
                  <TableCell className="text-right tabular-nums">{project.memberCount}</TableCell>
                  <TableCell>
                    <div className="flex items-center justify-end gap-1">
                      <Link
                        href={`/admin/group-standards/projects/${project.id}`}
                        aria-label="查看"
                        title="查看"
                        className={buttonVariants({ variant: 'ghost', size: 'icon-sm' })}
                      >
                        <EyeIcon className="size-4" />
                      </Link>
                      {canManage ? (
                        <Link
                          href={`/admin/group-standards/projects/${project.id}?edit=1`}
                          className={buttonVariants({ variant: 'ghost', size: 'icon-sm' })}
                          aria-label="编辑"
                          title="编辑"
                        >
                          <PencilIcon className="size-4" />
                        </Link>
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
              <TableCell />
              <TableCell />
              <TableCell className="text-right tabular-nums">{data.summary.memberCountTotal}</TableCell>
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
        <Button
          variant="outline"
          size="sm"
          disabled={page >= totalPages}
          onClick={() => setPage(page + 1)}
        >
          下一页
        </Button>
      </div>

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
            <DialogTitle>导入项目</DialogTitle>
            <DialogDescription>
              仅用于初始化迁移；只新建、不更新。以「团标题目 + 所属协会」判重，重复行跳过并给出原因。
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
