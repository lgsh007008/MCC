'use client';

import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  GROUP_STANDARD_OPINION_STATUS_LABELS,
  type ApiSchemas,
  type GroupStandardOpinionStatus,
} from '@mcc/shared';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { InlineFeedback } from '@/components/ui/inline-feedback';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { api } from '@/lib/api';
import { apiErrorMessage, networkErrorMessage } from '@/lib/api-error';

// 处理意见弹层（product/团标.md R-团标-004）：状态 + 处理说明，独立的业务动作。
// 从详情弹层状态切换进入；保存成功后关闭，由调用方给出页面级提示。

type Opinion = ApiSchemas['GroupStandardOpinionDto'];

const HANDLE_OPTIONS = Object.entries(GROUP_STANDARD_OPINION_STATUS_LABELS).map(([value, label]) => ({
  value,
  label,
}));

export function OpinionHandleDialog({
  open,
  onOpenChange,
  opinion,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  opinion: Opinion | null;
  onSaved?: () => void | Promise<void>;
}): React.ReactElement | null {
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<GroupStandardOpinionStatus>('pending');
  const [responseNote, setResponseNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open || !opinion) {
      return;
    }
    setStatus(opinion.status as GroupStandardOpinionStatus);
    setResponseNote(opinion.responseNote);
    setError(null);
  }, [open, opinion]);

  if (!opinion) {
    return null;
  }

  async function saveHandle(): Promise<void> {
    setError(null);
    if ((status === 'partially_accepted' || status === 'rejected') && !responseNote.trim()) {
      setError('部分采纳 / 不采纳必须填写处理说明');
      return;
    }
    setSaving(true);
    try {
      const { data, response, error: apiError } = await api.PATCH(
        '/api/v1/group-standard/opinions/{id}/handle',
        {
          params: { path: { id: opinion!.id } },
          body: { status, responseNote },
        },
      );
      if (!response.ok || !data) {
        setError(apiErrorMessage(apiError, response.status));
        return;
      }
      await queryClient.invalidateQueries({ queryKey: ['group-standard-opinions'] });
      await queryClient.invalidateQueries({ queryKey: ['group-standard-project'] });
      await queryClient.invalidateQueries({ queryKey: ['group-standard-projects'] });
      await queryClient.invalidateQueries({ queryKey: ['group-standard-dashboard'] });
      await onSaved?.();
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
          <DialogTitle>处理意见</DialogTitle>
          <DialogDescription>
            {opinion.code}（{opinion.projectName}）
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-3">
          <div className="grid gap-1 sm:max-w-56">
            <Label>处理状态</Label>
            <Select
              value={status}
              onChange={(value) => setStatus(value as GroupStandardOpinionStatus)}
              options={HANDLE_OPTIONS}
            />
          </div>
          <div className="grid gap-1">
            <Label>处理说明</Label>
            <Textarea
              rows={4}
              value={responseNote}
              onChange={(event) => setResponseNote(event.target.value)}
              placeholder={
                status === 'partially_accepted' || status === 'rejected'
                  ? '部分采纳 / 不采纳时必填'
                  : '选填'
              }
            />
          </div>
          {error ? <InlineFeedback text={error} tone="error" variant="compact" /> : null}
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            取消
          </Button>
          <Button type="button" disabled={saving} onClick={() => void saveHandle()}>
            {saving ? '保存中…' : '保存处理'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
