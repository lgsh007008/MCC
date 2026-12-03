'use client';

import type { ApiSchemas } from '@mcc/shared';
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

// 归口协会只读详情弹层（product/团标.md R-团标-006）：列表主列与行操作共用。
// 详情不在弹层内编辑；编辑为独立动作，由调用方关闭详情后打开编辑弹层。

type Association = ApiSchemas['GroupStandardAssociationDto'];

export function AssociationDetailDialog({
  open,
  onOpenChange,
  association,
  onEdit,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  association: Association | null;
  onEdit?: (association: Association) => void;
}): React.ReactElement | null {
  const canManage = useCan('group_standard:association:manage');

  if (!association) {
    return null;
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {association.associationCode ?? association.code}
            <span className="ml-1 text-xs font-normal text-muted-foreground">
              （{association.name}）
            </span>
          </DialogTitle>
          <DialogDescription>归口协会详情只读；编辑使用底部操作。</DialogDescription>
        </DialogHeader>

        <div className="grid gap-2 rounded-lg border border-border bg-card p-4 text-sm sm:grid-cols-2">
          <span>
            协会全称：<strong>{association.name}</strong>
          </span>
          <span>
            简称：<strong>{association.shortName || '—'}</strong>
          </span>
          <span>
            状态：<strong>{association.status === 'active' ? '启用' : '停用'}</strong>
          </span>
          <span>
            关联项目数：<strong>{association.projectCount}</strong>
          </span>
          <span>
            排序：<strong>{association.sort}</strong>
          </span>
          <span>
            创建时间：<strong>{association.createdAt.slice(0, 10)}</strong>
          </span>
        </div>

        <section className="rounded-lg border border-border bg-card p-4 text-sm">
          <p className="text-xs text-muted-foreground">备注</p>
          <p className="mt-1 whitespace-pre-wrap">{association.note || '—'}</p>
        </section>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            关闭
          </Button>
          {canManage && onEdit ? (
            <Button type="button" onClick={() => onEdit(association)}>
              编辑协会
            </Button>
          ) : null}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
