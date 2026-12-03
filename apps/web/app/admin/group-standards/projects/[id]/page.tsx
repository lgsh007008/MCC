'use client';

import { useEffect, useState } from 'react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query';
import { DownloadIcon, EyeIcon, PencilIcon, PlusIcon, Trash2Icon, UploadIcon } from 'lucide-react';
import {
  GROUP_STANDARD_DIMENSION_LABELS,
  GROUP_STANDARD_DOCUMENT_CATEGORY_LABELS,
  GROUP_STANDARD_STAGE_LABELS,
  GROUP_STANDARD_STAGE_ORDER,
  type ApiSchemas,
  type GroupStandardDimension,
  type GroupStandardDocumentCategory,
  type GroupStandardStage,
} from '@mcc/shared';
import { PageFrame } from '@/components/admin/page-frame';
import { usePageCrumb } from '@/components/admin/page-breadcrumb';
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
import { InlineFeedback } from '@/components/ui/inline-feedback';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { MultiSelect } from '@/components/ui/multi-select';
import { Select } from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Tabs } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { api } from '@/lib/api';
import { apiErrorMessage, networkErrorMessage } from '@/lib/api-error';
import { currentRole, currentUserId } from '@/lib/auth/session';
import { useTransientMessage } from '@/lib/use-transient-message';
import {
  DIMENSION_OPTIONS,
  DOCUMENT_CATEGORY_OPTIONS,
  STAGE_OPTIONS,
  formatFileSize,
} from '@/lib/group-standard';

// 项目详情（product/团标.md R-团标-002）：阶段条 + 基本信息 / 征集意见 Tab + 附件。
// 页面形态按平台详情页模式：固定标题区（名称 + 标准编号括注 / 关键属性副标题）→ 可滚内容区 → 固定操作区；
// 编辑为页内编辑态，保存 / 取消固定在操作区；Tab 用共享组件并写入 ?tab=。

type Project = ApiSchemas['GroupStandardProjectDto'];
type DocumentRow = ApiSchemas['GroupStandardDocumentDto'];
type Opinion = ApiSchemas['GroupStandardOpinionDto'];
type OpinionList = ApiSchemas['GroupStandardOpinionListDto'];

const OPINION_STATUS_LABELS: Record<string, string> = {
  pending: '待处理',
  accepted: '采纳',
  partially_accepted: '部分采纳',
  rejected: '不采纳',
};

type TabKey = 'basics' | 'opinions';

interface ProjectFormState {
  name: string;
  dimension: string;
  associationId: string;
  standardCode: string;
  stage: string;
  ownerId: string;
  filingDate: string;
  opinionDeadline: string;
  publishDate: string;
  summary: string;
  memberIds: string[];
}

function toProjectForm(project: Project): ProjectFormState {
  return {
    name: project.name,
    dimension: project.dimension,
    associationId: project.associationId ?? '',
    standardCode: project.standardCode ?? '',
    stage: project.stage,
    ownerId: project.ownerId,
    filingDate: project.filingDate ?? '',
    opinionDeadline: project.opinionDeadline ?? '',
    publishDate: project.publishDate ?? '',
    summary: project.summary,
    memberIds: project.members.map((item) => item.id),
  };
}

export default function GroupStandardProjectDetailPage(): React.ReactElement {
  const params = useParams<{ id: string }>();
  const id = params.id;
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();
  const confirm = useConfirm();

  const canManage = useCan('group_standard:project:manage');
  const canUploadDocument = useCan('group_standard:document:upload');
  const canDeleteDocument = useCan('group_standard:document:delete');
  const canViewOpinions = useCan('group_standard:opinion:view');
  const canManageOpinions = useCan('group_standard:opinion:manage');
  const canViewAssociations = useCan('group_standard:association:view');
  const canViewMembers = useCan('group_standard:member:view');

  const { message: actionMessage, tone: actionTone, show: showAction, clear: clearAction } =
    useTransientMessage();
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState<ProjectFormState | null>(null);
  const [memberSearch, setMemberSearch] = useState('');
  const [memberSearchTerm, setMemberSearchTerm] = useState('');
  const [editError, setEditError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [suggesting, setSuggesting] = useState(false);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [preview, setPreview] = useState<{ name: string; url: string; mimeType: string } | null>(null);
  const [opinionOpen, setOpinionOpen] = useState(false);
  const [detailOpinion, setDetailOpinion] = useState<Opinion | null>(null);
  const [editOpen, setEditOpen] = useState(false);
  const [editingOpinion, setEditingOpinion] = useState<Opinion | null>(null);
  const [handlingOpinion, setHandlingOpinion] = useState<Opinion | null>(null);

  const tab: TabKey = searchParams.get('tab') === 'opinions' ? 'opinions' : 'basics';

  const projectQuery = useQuery({
    queryKey: ['group-standard-project', id],
    queryFn: async (): Promise<Project> => {
      const { data, response } = await api.GET('/api/v1/group-standard/projects/{id}', {
        params: { path: { id } },
      });
      if (!response.ok || !data) {
        throw new Error('加载失败');
      }
      return data;
    },
  });
  const project = projectQuery.data;
  usePageCrumb(project ? [{ title: project.name }] : []);

  const opinionsQuery = useQuery({
    queryKey: ['group-standard-opinions', 'project', id],
    enabled: tab === 'opinions' && canViewOpinions,
    queryFn: async (): Promise<OpinionList> => {
      const { data, response } = await api.GET('/api/v1/group-standard/projects/{id}/opinions', {
        params: { path: { id }, query: { page: 1, pageSize: 100 } },
      });
      if (!response.ok || !data) {
        throw new Error('加载失败');
      }
      return data;
    },
  });

  const associationsQuery = useQuery({
    queryKey: ['group-standard-association-options'],
    enabled: editing && canViewAssociations,
    queryFn: async () => {
      const { data, response } = await api.GET('/api/v1/group-standard/associations', {
        params: { query: { page: 1, pageSize: 100 } },
      });
      return response.ok && data ? data.items : [];
    },
  });

  const usersQuery = useQuery({
    queryKey: ['user-options'],
    enabled: editing,
    queryFn: async () => {
      const { data, response } = await api.GET('/api/v1/users/options');
      return response.ok && data ? data.items : [];
    },
  });

  const confirmedMembersQuery = useInfiniteQuery({
    queryKey: ['group-standard-confirmed-members', memberSearchTerm],
    enabled: editing && canViewMembers,
    initialPageParam: 1,
    queryFn: async ({ pageParam }) => {
      const { data, response } = await api.GET('/api/v1/group-standard/members', {
        params: {
          query: {
            page: pageParam,
            pageSize: 20,
            intentionStatus: 'confirmed',
            ...(memberSearchTerm ? { keyword: memberSearchTerm } : {}),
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

  useEffect(() => {
    if (!editing) {
      return;
    }
    setMemberSearch('');
    setMemberSearchTerm('');
  }, [editing]);

  useEffect(() => {
    if (!editing) {
      return;
    }
    const timer = setTimeout(() => setMemberSearchTerm(memberSearch.trim()), 300);
    return () => clearTimeout(timer);
  }, [memberSearch, editing]);

  const isAdmin = currentRole()?.code === 'ADMIN';
  const actorId = currentUserId();

  useEffect(() => {
    if (!project || editing) {
      return;
    }
    const canEdit = canManage && (isAdmin || Boolean(actorId && project.ownerId === actorId));
    if (!canEdit) {
      return;
    }
    if (searchParams.get('edit') === '1') {
      setForm(toProjectForm(project));
      setEditError(null);
      setEditing(true);
      router.replace(`/admin/group-standards/projects/${id}`, { scroll: false });
    }
  }, [project, editing, canManage, isAdmin, actorId, searchParams, router, id]);

  const dirty = Boolean(
    editing &&
      form &&
      project &&
      JSON.stringify(form) !== JSON.stringify(toProjectForm(project)),
  );

  useEffect(() => {
    if (!dirty) {
      return;
    }
    const handler = (event: BeforeUnloadEvent): void => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [dirty]);

  async function reloadProject(): Promise<void> {
    await queryClient.invalidateQueries({ queryKey: ['group-standard-project', id] });
    await queryClient.invalidateQueries({ queryKey: ['group-standard-projects'] });
    await queryClient.invalidateQueries({ queryKey: ['group-standard-dashboard'] });
  }

  async function removeDocument(document: DocumentRow): Promise<void> {
    clearAction();
    try {
      const ok = await confirm({
        title: '删除附件',
        description: `将删除附件「${document.fileName}」及其文件，删除后不可恢复。仅上传人可删除。`,
        confirmText: '删除',
        tone: 'danger',
        onConfirm: async () => {
          const { response } = await api.DELETE('/api/v1/group-standard/documents/{id}', {
            params: { path: { id: document.id } },
          });
          if (!response.ok) {
            throw new Error('删除失败');
          }
        },
      });
      if (ok) {
        await reloadProject();
      }
    } catch {
      showAction('附件删除失败，请稍后重试', 'error');
    }
  }

  async function fetchDocument(document: DocumentRow): Promise<Blob | null> {
    clearAction();
    try {
      const { data, response } = await api.GET('/api/v1/group-standard/documents/{id}/download', {
        params: { path: { id: document.id } },
        parseAs: 'blob',
      });
      if (!response.ok || !(data instanceof Blob)) {
        showAction('附件下载失败', 'error');
        return null;
      }
      return data;
    } catch {
      showAction(networkErrorMessage(), 'error');
      return null;
    }
  }

  async function downloadDocument(document: DocumentRow): Promise<void> {
    const blob = await fetchDocument(document);
    if (!blob) {
      return;
    }
    const url = URL.createObjectURL(blob);
    const anchor = window.document.createElement('a');
    anchor.href = url;
    anchor.download = document.fileName;
    window.document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
  }

  async function previewDocument(document: DocumentRow): Promise<void> {
    const isPdf = document.mimeType === 'application/pdf' || document.fileName.toLowerCase().endsWith('.pdf');
    if (!isPdf) {
      await downloadDocument(document);
      return;
    }
    const blob = await fetchDocument(document);
    if (!blob) {
      return;
    }
    setPreview({ name: document.fileName, url: URL.createObjectURL(blob), mimeType: document.mimeType });
  }

  useEffect(() => () => {
    if (preview) {
      URL.revokeObjectURL(preview.url);
    }
  }, [preview]);

  if (projectQuery.isPending) {
    return <p className="text-sm text-muted-foreground">加载中…</p>;
  }
  if (projectQuery.isError || !project) {
    return <p className="text-sm text-destructive">项目不存在或加载失败。</p>;
  }

  const isOwner = Boolean(actorId && project.ownerId === actorId);
  const canEditProject = canManage && (isAdmin || isOwner);
  const stageIndex = GROUP_STANDARD_STAGE_ORDER.indexOf(project.stage as GroupStandardStage);
  const stageLabel = GROUP_STANDARD_STAGE_LABELS[project.stage as GroupStandardStage] ?? project.stage;

  function changeTab(next: string): void {
    const key: TabKey = next === 'opinions' ? 'opinions' : 'basics';
    if (key === tab) {
      return;
    }
    clearAction();
    if (editing && dirty) {
      void confirm({
        title: '放弃未保存的修改？',
        description: '切换 Tab 将丢失当前未保存的修改。',
        confirmText: '放弃修改',
        tone: 'danger',
        onConfirm: async () => {
          setForm(null);
          setEditing(false);
          router.replace(key === 'opinions' ? '?tab=opinions' : `/admin/group-standards/projects/${id}`, {
            scroll: false,
          });
        },
      });
      return;
    }
    router.replace(key === 'opinions' ? '?tab=opinions' : `/admin/group-standards/projects/${id}`, {
      scroll: false,
    });
  }

  function startEditing(): void {
    setForm(toProjectForm(project!));
    setEditError(null);
    setEditing(true);
    if (tab !== 'basics') {
      router.replace(`/admin/group-standards/projects/${id}`, { scroll: false });
    }
  }

  async function cancelEditing(): Promise<void> {
    if (dirty) {
      const ok = await confirm({
        title: '放弃未保存的修改？',
        description: '取消编辑将丢失当前未保存的修改。',
        confirmText: '放弃修改',
        tone: 'danger',
        onConfirm: async () => undefined,
      });
      if (!ok) {
        return;
      }
    }
    setForm(null);
    setEditing(false);
    setEditError(null);
  }

  async function leavePage(): Promise<void> {
    if (dirty) {
      const ok = await confirm({
        title: '放弃未保存的修改？',
        description: '返回台账将丢失当前未保存的修改。',
        confirmText: '放弃并返回',
        tone: 'danger',
        onConfirm: async () => undefined,
      });
      if (!ok) {
        return;
      }
      setForm(null);
      setEditing(false);
    }
    router.push('/admin/group-standards/projects');
  }

  async function saveProject(): Promise<void> {
    if (!form) {
      return;
    }
    setSaving(true);
    setEditError(null);
    try {
      const { data, response, error: apiError } = await api.PUT(
        '/api/v1/group-standard/projects/{id}',
        {
          params: { path: { id: project!.id } },
          body: {
            name: form.name.trim(),
            dimension: form.dimension as GroupStandardDimension,
            associationId: form.associationId || null,
            standardCode: form.standardCode.trim() || null,
            stage: form.stage as GroupStandardStage,
            ownerId: form.ownerId,
            filingDate: form.filingDate || null,
            opinionDeadline: form.opinionDeadline || null,
            publishDate: form.publishDate || null,
            summary: form.summary,
            memberIds: form.memberIds,
          },
        },
      );
      if (!response.ok || !data) {
        setEditError(apiErrorMessage(apiError, response.status));
        return;
      }
      setEditing(false);
      setForm(null);
      await reloadProject();
    } catch {
      setEditError(networkErrorMessage());
    } finally {
      setSaving(false);
    }
  }

  async function suggestStandardCode(): Promise<void> {
    if (!form) {
      return;
    }
    setSuggesting(true);
    setEditError(null);
    try {
      const { data, response } = await api.GET(
        '/api/v1/group-standard/projects/standard-code-suggestion',
        {
          params: {
            query: {
              associationId: form.associationId || undefined,
              year: new Date().getFullYear(),
            },
          },
        },
      );
      if (!response.ok || !data) {
        setEditError('标准编号建议获取失败');
        return;
      }
      if (!data.suggestion) {
        setEditError('该协会未设置协会代码，请手动填写');
        return;
      }
      setForm({ ...form, standardCode: data.suggestion });
    } catch {
      setEditError(networkErrorMessage());
    } finally {
      setSuggesting(false);
    }
  }

  const associationOptions = [
    { value: '', label: '其他（不指定协会）' },
    ...(associationsQuery.data ?? [])
      .filter((item) => item.status === 'active' || item.id === project.associationId)
      .map((item) => ({
        value: item.id,
        label: `${item.shortName || item.name}${item.status === 'inactive' ? '（已停用）' : ''}`,
      })),
  ];
  const confirmedMemberOptions = (confirmedMembersQuery.data?.pages ?? [])
    .flatMap((page) => page.items)
    .filter((member, index, list) => list.findIndex((item) => item.id === member.id) === index)
    .map((member) => ({ value: member.id, label: member.name }));
  const ownerOptions = (usersQuery.data ?? []).map((item) => ({
    value: item.id,
    label: item.name,
  }));

  return (
    <PageFrame
      title={
        <span className="flex min-w-0 flex-col">
          <span className="truncate">
            {project.name}
            <span className="ml-1 text-xs font-normal text-muted-foreground">
              （{project.standardCode ?? '待编制'}）
            </span>
          </span>
          <span className="mt-0.5 truncate text-xs font-normal text-muted-foreground">
            {project.associationName ?? '其他'} · {stageLabel}
            {project.associationStatus === 'inactive' ? '（协会已停用）' : ''}
          </span>
        </span>
      }
      actions={
        editing ? (
          <>
            <Button type="button" disabled={saving} onClick={() => void saveProject()}>
              {saving ? '保存中…' : '保存'}
            </Button>
            <Button type="button" variant="outline" disabled={saving} onClick={() => void cancelEditing()}>
              取消
            </Button>
          </>
        ) : (
          <>
            {canEditProject ? (
              <Button type="button" onClick={startEditing}>
                编辑项目
              </Button>
            ) : null}
            <Button type="button" variant="outline" onClick={() => void leavePage()}>
              返回台账
            </Button>
          </>
        )
      }
    >
      <div className="flex flex-col gap-4">
        <section className="rounded-lg border border-border bg-card p-3">
          <ol className="grid grid-cols-4 gap-1 xl:grid-cols-8">
            {GROUP_STANDARD_STAGE_ORDER.map((stage, index) => {
              const done = index < stageIndex;
              const current = index === stageIndex;
              return (
                <li
                  key={stage}
                  className={`rounded-md px-2 py-1.5 text-center text-xs ${
                    current
                      ? 'bg-primary text-primary-foreground'
                      : done
                        ? 'bg-primary/10 text-primary'
                        : 'bg-muted text-muted-foreground'
                  }`}
                >
                  {GROUP_STANDARD_STAGE_LABELS[stage]}
                </li>
              );
            })}
          </ol>
        </section>

        {actionMessage ? <InlineFeedback text={actionMessage} tone={actionTone} /> : null}

        <Tabs
          value={tab}
          items={[
            { value: 'basics', label: '基本信息' },
            ...(canViewOpinions ? [{ value: 'opinions', label: '征集意见' }] : []),
          ]}
          onValueChange={changeTab}
        />

        {tab === 'basics' ? (
          <div className="flex flex-col gap-4">
            {editing && form ? (
              <section className="rounded-lg border border-border bg-card p-4">
                <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                  <div className="grid gap-1">
                    <Label>团标题目</Label>
                    <Input
                      value={form.name}
                      onChange={(event) => setForm({ ...form, name: event.target.value })}
                    />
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
                    <Label>所属协会</Label>
                    <Select
                      value={form.associationId}
                      onChange={(value) => setForm({ ...form, associationId: value })}
                      options={associationOptions}
                      disabled={!canViewAssociations}
                    />
                  </div>
                  <div className="grid gap-1">
                    <Label>标准编号</Label>
                    <div className="flex items-center gap-2">
                      <Input
                        value={form.standardCode}
                        onChange={(event) => setForm({ ...form, standardCode: event.target.value })}
                        placeholder="发布前可留空"
                      />
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={suggesting || !form.associationId}
                        onClick={() => void suggestStandardCode()}
                      >
                        {suggesting ? '生成中…' : '建议'}
                      </Button>
                    </div>
                  </div>
                  <div className="grid gap-1">
                    <Label>当前阶段</Label>
                    <Select
                      value={form.stage}
                      onChange={(value) => setForm({ ...form, stage: value })}
                      options={STAGE_OPTIONS.filter((item) => item.value)}
                    />
                  </div>
                  <div className="grid gap-1">
                    <Label>负责人</Label>
                    <Select
                      value={form.ownerId}
                      onChange={(value) => setForm({ ...form, ownerId: value })}
                      options={ownerOptions}
                    />
                  </div>
                  <div className="grid gap-1">
                    <Label>立项时间</Label>
                    <DatePicker
                      value={form.filingDate}
                      onChange={(value) => setForm({ ...form, filingDate: value })}
                      placeholder="选择日期"
                    />
                  </div>
                  <div className="grid gap-1">
                    <Label>意见截止日</Label>
                    <DatePicker
                      value={form.opinionDeadline}
                      onChange={(value) => setForm({ ...form, opinionDeadline: value })}
                      placeholder="选择日期"
                    />
                  </div>
                  <div className="grid gap-1">
                    <Label>发布时间</Label>
                    <DatePicker
                      value={form.publishDate}
                      onChange={(value) => setForm({ ...form, publishDate: value })}
                      placeholder="选择日期"
                    />
                  </div>
                </div>
                <div className="mt-3 grid gap-1">
                  <Label>项目简介</Label>
                  <Textarea
                    rows={3}
                    value={form.summary}
                    onChange={(event) => setForm({ ...form, summary: event.target.value })}
                  />
                </div>
                <div className="mt-3 grid gap-1">
                  <Label>最终参编单位（仅「已确认参加」）</Label>
                  {!canViewMembers ? (
                    <p className="text-xs text-muted-foreground">缺少参编单位查看权限。</p>
                  ) : (
                    <MultiSelect
                      values={form.memberIds}
                      onChange={(memberIds) => setForm({ ...form, memberIds })}
                      options={confirmedMemberOptions}
                      selectedOptions={(project?.members ?? []).map((member) => ({
                        value: member.id,
                        label: member.name,
                      }))}
                      searchValue={memberSearch}
                      onSearchChange={setMemberSearch}
                      placeholder="搜索参编单位名称…"
                      emptyText="暂无已确认参编单位。"
                      loading={confirmedMembersQuery.isFetching}
                      hasMore={confirmedMembersQuery.hasNextPage}
                      onLoadMore={() => void confirmedMembersQuery.fetchNextPage()}
                      ariaLabel="最终参编单位"
                    />
                  )}
                </div>
                {editError ? <InlineFeedback text={editError} tone="error" /> : null}
              </section>
            ) : (
              <>
                <div className="flex flex-wrap gap-6 rounded-lg border border-border bg-card p-4 text-sm">
                  <span>
                    所属维度：
                    <strong>
                      {GROUP_STANDARD_DIMENSION_LABELS[project.dimension as GroupStandardDimension] ??
                        project.dimension}
                    </strong>
                  </span>
                  <span>
                    负责人：<strong>{project.ownerName}</strong>
                  </span>
                  <span>
                    参编单位：<strong>{project.memberCount}</strong>
                  </span>
                  <span>
                    立项时间：<strong>{project.filingDate ?? '—'}</strong>
                  </span>
                  <span>
                    意见截止日：<strong>{project.opinionDeadline ?? '—'}</strong>
                  </span>
                  <span>
                    发布时间：<strong>{project.publishDate ?? '—'}</strong>
                  </span>
                </div>

                <section className="rounded-lg border border-border bg-card p-4 text-sm">
                  <p className="text-xs text-muted-foreground">项目简介</p>
                  <p className="mt-1 whitespace-pre-wrap">{project.summary || '—'}</p>
                </section>

                <section className="rounded-lg border border-border bg-card p-4 text-sm">
                  <p className="text-xs text-muted-foreground">最终参编单位</p>
                  <div className="mt-1 flex flex-wrap gap-1.5">
                    {project.members.length === 0 ? (
                      <span className="text-sm text-muted-foreground">—</span>
                    ) : (
                      project.members.map((member) => (
                        <span
                          key={member.id}
                          className="rounded-full border border-border bg-muted px-2 py-0.5 text-xs"
                        >
                          {member.name}
                        </span>
                      ))
                    )}
                  </div>
                </section>
              </>
            )}

            <section className="rounded-lg border border-border bg-card">
              <div className="flex items-center justify-between border-b border-border px-4 py-2">
                <h2 className="text-sm font-semibold">项目附件</h2>
                {canUploadDocument ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      clearAction();
                      setUploadOpen(true);
                    }}
                  >
                    <UploadIcon className="size-4" />
                    上传附件
                  </Button>
                ) : null}
              </div>
              <Table containerClassName="max-h-[420px] overflow-y-auto">
                <TableHeader className="sticky top-0 z-10 [&_th]:bg-muted">
                  <TableRow>
                    <TableHead>文件名称</TableHead>
                    <TableHead>材料类别</TableHead>
                    <TableHead>大小</TableHead>
                    <TableHead>上传人</TableHead>
                    <TableHead>上传时间</TableHead>
                    <TableHead className="text-right">操作</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {project.documents.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={6} className="text-muted-foreground">
                        暂无附件
                      </TableCell>
                    </TableRow>
                  ) : (
                    project.documents.map((document) => (
                      <TableRow key={document.id}>
                        <TableCell className="max-w-64 truncate" title={document.fileName}>
                          {document.fileName}
                        </TableCell>
                        <TableCell>
                          {GROUP_STANDARD_DOCUMENT_CATEGORY_LABELS[
                            document.category as GroupStandardDocumentCategory
                          ] ?? document.category}
                        </TableCell>
                        <TableCell>{formatFileSize(document.fileSize)}</TableCell>
                        <TableCell>{document.uploadedByName}</TableCell>
                        <TableCell>{document.createdAt.slice(0, 10)}</TableCell>
                        <TableCell>
                          <div className="flex items-center justify-end gap-1">
                            <Button
                              size="icon-sm"
                              variant="ghost"
                              aria-label="预览"
                              title="预览"
                              onClick={() => void previewDocument(document)}
                            >
                              <EyeIcon className="size-4" />
                            </Button>
                            <Button
                              size="icon-sm"
                              variant="ghost"
                              aria-label="下载"
                              title="下载"
                              onClick={() => void downloadDocument(document)}
                            >
                              <DownloadIcon className="size-4" />
                            </Button>
                            {canDeleteDocument && document.uploadedById === actorId ? (
                              <Button
                                size="icon-sm"
                                variant="ghost"
                                aria-label="删除"
                                title="删除"
                                className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                                onClick={() => void removeDocument(document)}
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
            </section>
          </div>
        ) : (
          <section className="flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold">
                征集意见清单
                <span className="ml-2 font-normal text-muted-foreground">
                  共 {opinionsQuery.data?.total ?? project.opinionCount} 条
                </span>
              </h2>
              {canManageOpinions && canEditProject ? (
                <Button type="button" size="sm" variant="outline" onClick={() => setOpinionOpen(true)}>
                  <PlusIcon className="size-4" />
                  新增意见
                </Button>
              ) : null}
            </div>
            {opinionsQuery.isError ? (
              <p className="text-sm text-destructive">意见列表加载失败。</p>
            ) : (
              <div className="rounded-lg border border-border bg-card">
                <Table containerClassName="max-h-[420px] overflow-y-auto">
                  <TableHeader className="sticky top-0 z-10 [&_th]:bg-muted">
                    <TableRow>
                      <TableHead>意见编号</TableHead>
                      <TableHead>提出单位</TableHead>
                      <TableHead>条款编号</TableHead>
                      <TableHead>修改建议</TableHead>
                      <TableHead>提交时间</TableHead>
                      <TableHead>处理状态</TableHead>
                      <TableHead className="text-right">操作</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {opinionsQuery.isPending ? (
                      <TableRow>
                        <TableCell colSpan={7} className="text-muted-foreground">
                          加载中…
                        </TableCell>
                      </TableRow>
                    ) : (opinionsQuery.data?.items.length ?? 0) === 0 ? (
                      <TableRow>
                        <TableCell colSpan={7} className="text-muted-foreground">
                          暂无意见
                        </TableCell>
                      </TableRow>
                    ) : (
                      opinionsQuery.data!.items.map((opinion) => (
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
                          <TableCell>{opinion.memberName}</TableCell>
                          <TableCell>{opinion.clauseNo}</TableCell>
                          <TableCell className="max-w-64 truncate" title={opinion.suggestion}>
                            {opinion.suggestion}
                          </TableCell>
                          <TableCell>{opinion.submittedAt ?? '—'}</TableCell>
                          <TableCell>{OPINION_STATUS_LABELS[opinion.status] ?? opinion.status}</TableCell>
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
                              {canManageOpinions ? (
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
                            </div>
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </div>
            )}
          </section>
        )}
      </div>

      {uploadOpen ? (
        <UploadDocumentDialog
          open={uploadOpen}
          onOpenChange={setUploadOpen}
          projectId={project.id}
          onSaved={reloadProject}
        />
      ) : null}

      <Dialog open={preview !== null} onOpenChange={(open) => !open && setPreview(null)}>
        <DialogContent className="sm:max-w-4xl">
          <DialogHeader>
            <DialogTitle className="truncate">{preview?.name}</DialogTitle>
            <DialogDescription>PDF 在线预览；Word / Excel 请下载后查看。</DialogDescription>
          </DialogHeader>
          {preview ? (
            <iframe title={preview.name} src={preview.url} className="h-[60vh] w-full rounded-md border border-border" />
          ) : null}
        </DialogContent>
      </Dialog>

      <OpinionDialog
        open={opinionOpen}
        onOpenChange={setOpinionOpen}
        fixedProjectId={project.id}
        fixedProjectName={project.name}
        onSaved={async () => {
          await queryClient.invalidateQueries({ queryKey: ['group-standard-opinions', 'project', id] });
          await reloadProject();
        }}
      />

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
        fixedProjectId={project.id}
        fixedProjectName={project.name}
        onSaved={async () => {
          await queryClient.invalidateQueries({ queryKey: ['group-standard-opinions', 'project', id] });
          await reloadProject();
        }}
      />
    </PageFrame>
  );
}

function UploadDocumentDialog({
  open,
  onOpenChange,
  projectId,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projectId: string;
  onSaved: () => Promise<void>;
}): React.ReactElement {
  const [category, setCategory] = useState('project_material');
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setCategory('project_material');
      setFile(null);
      setError(null);
    }
  }, [open]);

  async function submit(): Promise<void> {
    if (!file) {
      setError('请选择文件');
      return;
    }
    if (file.size > 50 * 1024 * 1024) {
      setError('单个文件不能超过 50MB');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('category', category);
      const { data, response, error: apiError } = await api.POST(
        '/api/v1/group-standard/projects/{id}/documents',
        {
          params: { path: { id: projectId } },
          body: formData as unknown as { file: string; category: string },
        },
      );
      if (!response.ok || !data) {
        setError(apiErrorMessage(apiError, response.status));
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
      <DialogContent>
        <DialogHeader>
          <DialogTitle>上传附件</DialogTitle>
          <DialogDescription>支持 PDF / Word / Excel，单文件 ≤50MB；不做版本管理。</DialogDescription>
        </DialogHeader>
        <div className="grid gap-3">
          <div className="grid gap-1">
            <Label>材料类别</Label>
            <Select
              value={category}
              onChange={setCategory}
              options={DOCUMENT_CATEGORY_OPTIONS.filter((item) => item.value)}
              placeholder="选择类别"
            />
          </div>
          <div className="grid gap-1">
            <Label>选择文件</Label>
            <Input
              type="file"
              accept=".pdf,.doc,.docx,.xls,.xlsx"
              onChange={(event) => setFile(event.target.files?.[0] ?? null)}
            />
          </div>
          {error ? <InlineFeedback text={error} tone="error" variant="compact" /> : null}
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            取消
          </Button>
          <Button type="button" disabled={saving || !file} onClick={() => void submit()}>
            {saving ? '上传中…' : '上传'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
