'use client';

import { useQuery } from '@tanstack/react-query';
import {
  GROUP_STANDARD_OPINION_STATUS_LABELS,
  type ApiSchemas,
  type GroupStandardOpinionStatus,
} from '@mcc/shared';
import { useCan } from '@/components/auth/permission-context';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { api } from '@/lib/api';
import { currentRole, currentUserId } from '@/lib/auth/session';
import { maskPhone } from '@/lib/group-standard';

// 意见详情弹层（product/团标.md R-团标-004）：只读展示，不在弹层内编辑。
// 处理与编辑是独立动作，操作区回调用「先关详情、再开对应弹层」的状态切换，不嵌套。

type Opinion = ApiSchemas['GroupStandardOpinionDto'];
type Project = ApiSchemas['GroupStandardProjectDto'];

export function OpinionDetailDialog({
  open,
  onOpenChange,
  opinion,
  onEdit,
  onHandle,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  opinion: Opinion | null;
  onEdit?: (opinion: Opinion) => void;
  onHandle?: (opinion: Opinion) => void;
}): React.ReactElement | null {
  const canManage = useCan('group_standard:opinion:manage');
  const canViewProject = useCan('group_standard:project:view');

  const projectQuery = useQuery({
    queryKey: ['group-standard-project', opinion?.projectId],
    enabled: open && Boolean(opinion?.projectId) && canManage && canViewProject,
    queryFn: async (): Promise<Project> => {
      const { data, response } = await api.GET('/api/v1/group-standard/projects/{id}', {
        params: { path: { id: opinion!.projectId } },
      });
      if (!response.ok || !data) {
        throw new Error('加载失败');
      }
      return data;
    },
  });

  if (!opinion) {
    return null;
  }

  const isAdmin = currentRole()?.code === 'ADMIN';
  const actorId = currentUserId();
  const isOwner = Boolean(actorId && projectQuery.data?.ownerId === actorId);
  const canHandle = canManage && (isAdmin || (canViewProject && isOwner));
  const statusLabel =
    GROUP_STANDARD_OPINION_STATUS_LABELS[opinion.status as GroupStandardOpinionStatus] ?? opinion.status;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle className="flex flex-wrap items-center gap-2">
            <span className="min-w-0 truncate">
              {opinion.code}
              <span className="ml-1 text-xs font-normal text-muted-foreground">
                （{opinion.projectName}）
              </span>
            </span>
            <span className="shrink-0 rounded-full border border-border bg-muted px-2 py-0.5 text-xs font-normal text-muted-foreground">
              {statusLabel}
            </span>
          </DialogTitle>
          <DialogDescription>意见详情只读；处理与编辑使用底部操作。</DialogDescription>
        </DialogHeader>

        <div className="grid max-h-[calc(100vh-15rem)] gap-3 overflow-y-auto pr-1">
          <div className="grid gap-2 rounded-lg border border-border bg-card p-4 text-sm sm:grid-cols-2">
            <span>
              提出单位：<strong>{opinion.memberName}</strong>
            </span>
            <span>
              所属协会：<strong>{opinion.associationName ?? '其他'}</strong>
            </span>
            <span>
              联系人：<strong>{opinion.contactName}</strong>
            </span>
            <span>
              联系电话：<strong>{maskPhone(opinion.contactPhone)}</strong>
            </span>
            <span>
              条款编号：<strong>{opinion.clauseNo}</strong>
            </span>
            <span>
              提交时间：<strong>{opinion.submittedAt ?? '—'}</strong>
            </span>
          </div>

          <section className="rounded-lg border border-border bg-card p-4 text-sm">
            <p className="text-xs text-muted-foreground">现稿内容</p>
            <p className="mt-1 whitespace-pre-wrap">{opinion.currentText}</p>
          </section>

          <section className="rounded-lg border border-border bg-card p-4 text-sm">
            <p className="text-xs text-muted-foreground">修改建议</p>
            <p className="mt-1 whitespace-pre-wrap">{opinion.suggestion}</p>
          </section>

          <section className="rounded-lg border border-border bg-card p-4 text-sm">
            <p className="text-xs text-muted-foreground">理由 / 依据</p>
            <p className="mt-1 whitespace-pre-wrap">{opinion.reason}</p>
          </section>

          <section className="rounded-lg border border-border bg-card p-4 text-sm">
            <p className="text-xs text-muted-foreground">处理说明</p>
            <p className="mt-1 whitespace-pre-wrap">{opinion.responseNote || '—'}</p>
          </section>
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            关闭
          </Button>
          {canHandle && onEdit ? (
            <Button type="button" variant="outline" onClick={() => onEdit(opinion)}>
              编辑意见
            </Button>
          ) : null}
          {canHandle && onHandle ? (
            <Button type="button" onClick={() => onHandle(opinion)}>
              处理意见
            </Button>
          ) : null}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
