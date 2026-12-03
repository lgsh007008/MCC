'use client';

import {
  GROUP_STANDARD_MEMBER_INTENTION_LABELS,
  GROUP_STANDARD_MEMBER_ROLE_LABELS,
  GROUP_STANDARD_MEMBER_SOURCE_LABELS,
  GROUP_STANDARD_MEMBER_TYPE_LABELS,
  type ApiSchemas,
  type GroupStandardMemberIntention,
  type GroupStandardMemberSource,
  type GroupStandardMemberType,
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
import { maskPhone } from '@/lib/group-standard';

// 参编单位只读详情弹层（product/团标.md R-团标-005）：列表主列与行操作共用。
// 详情不在弹层内编辑；编辑为独立动作，由调用方关闭详情后打开编辑弹层。

type Member = ApiSchemas['GroupStandardMemberDto'];

export function MemberDetailDialog({
  open,
  onOpenChange,
  member,
  onEdit,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  member: Member | null;
  onEdit?: (member: Member) => void;
}): React.ReactElement | null {
  const canManage = useCan('group_standard:member:manage');

  if (!member) {
    return null;
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>
            {member.code}
            <span className="ml-1 text-xs font-normal text-muted-foreground">（{member.name}）</span>
          </DialogTitle>
          <DialogDescription>参编单位详情只读；编辑使用底部操作。</DialogDescription>
        </DialogHeader>

        <div className="grid max-h-[calc(100vh-15rem)] gap-3 overflow-y-auto pr-1 text-sm">
          <div className="grid gap-2 rounded-lg border border-border bg-card p-4 sm:grid-cols-2">
            <span>
              单位名称：<strong>{member.name}</strong>
            </span>
            <span>
              单位类型：
              <strong>
                {GROUP_STANDARD_MEMBER_TYPE_LABELS[member.type as GroupStandardMemberType] ?? member.type}
              </strong>
            </span>
            <span>
              联系人 / 职务：<strong>{member.contact}</strong>
            </span>
            <span>
              联系电话：<strong>{maskPhone(member.phone)}</strong>
            </span>
            <span>
              来源渠道：
              <strong>
                {GROUP_STANDARD_MEMBER_SOURCE_LABELS[member.sourceChannel as GroupStandardMemberSource] ??
                  member.sourceChannel}
              </strong>
            </span>
            <span>
              意向状态：
              <strong>
                {GROUP_STANDARD_MEMBER_INTENTION_LABELS[
                  member.intentionStatus as GroupStandardMemberIntention
                ] ?? member.intentionStatus}
              </strong>
            </span>
            <span>
              参与角色：
              <strong>
                {member.participationRole
                  ? (GROUP_STANDARD_MEMBER_ROLE_LABELS[
                      member.participationRole as keyof typeof GROUP_STANDARD_MEMBER_ROLE_LABELS
                    ] ?? member.participationRole)
                  : '未设置'}
              </strong>
            </span>
            <span>
              贡献度：<strong>{member.contribution}</strong>
            </span>
            <span>
              创建时间：<strong>{member.createdAt.slice(0, 10)}</strong>
            </span>
            <span>
              更新时间：<strong>{member.updatedAt.slice(0, 10)}</strong>
            </span>
          </div>

          <section className="rounded-lg border border-border bg-card p-4">
            <p className="text-xs text-muted-foreground">所属项目（{member.projectCount} 个）</p>
            {member.projects.length > 0 ? (
              <div className="mt-2 flex flex-wrap gap-1">
                {member.projects.map((project) => (
                  <span
                    key={project.id}
                    className="rounded-full border border-border bg-muted px-2 py-0.5 text-xs"
                  >
                    {project.name}
                  </span>
                ))}
              </div>
            ) : (
              <p className="mt-1 text-muted-foreground">暂无关联项目</p>
            )}
          </section>

          <section className="rounded-lg border border-border bg-card p-4">
            <p className="text-xs text-muted-foreground">备注</p>
            <p className="mt-1 whitespace-pre-wrap">{member.note || '—'}</p>
          </section>
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            关闭
          </Button>
          {canManage && onEdit ? (
            <Button type="button" onClick={() => onEdit(member)}>
              编辑单位
            </Button>
          ) : null}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
