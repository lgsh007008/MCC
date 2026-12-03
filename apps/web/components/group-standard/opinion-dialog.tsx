'use client';

import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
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
import { Textarea } from '@/components/ui/textarea';
import { api } from '@/lib/api';
import { apiErrorMessage, networkErrorMessage } from '@/lib/api-error';
import { currentRole, currentUserId } from '@/lib/auth/session';

// 新增 / 编辑意见弹层（product/团标.md R-团标-004）：全局列表与项目详情 Tab 共用。

export interface OpinionDialogInitial {
  id: string;
  projectId: string;
  memberId: string;
  contactName: string;
  contactPhone: string;
  clauseNo: string;
  currentText: string;
  suggestion: string;
  reason: string;
  submittedAt: string | null;
}

interface FormState {
  projectId: string;
  memberId: string;
  contactName: string;
  contactPhone: string;
  clauseNo: string;
  currentText: string;
  suggestion: string;
  reason: string;
  submittedAt: string;
}

const EMPTY_FORM: FormState = {
  projectId: '',
  memberId: '',
  contactName: '',
  contactPhone: '',
  clauseNo: '',
  currentText: '',
  suggestion: '',
  reason: '',
  submittedAt: '',
};

export function OpinionDialog({
  open,
  onOpenChange,
  initial,
  fixedProjectId,
  fixedProjectName,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initial?: OpinionDialogInitial;
  fixedProjectId?: string;
  fixedProjectName?: string;
  onSaved?: () => void | Promise<void>;
}): React.ReactElement {
  const queryClient = useQueryClient();
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const projectsQuery = useQuery({
    queryKey: ['group-standard-project-options', currentRole()?.code ?? 'member'],
    enabled: open && !fixedProjectId,
    queryFn: async () => {
      const isAdmin = currentRole()?.code === 'ADMIN';
      const { data, response } = await api.GET('/api/v1/group-standard/projects', {
        params: {
          query: {
            page: 1,
            pageSize: 100,
            ownerId: isAdmin ? undefined : (currentUserId() ?? undefined),
          },
        },
      });
      return response.ok && data ? data.items : [];
    },
  });

  const membersQuery = useQuery({
    queryKey: ['group-standard-member-options'],
    enabled: open,
    queryFn: async () => {
      const { data, response } = await api.GET('/api/v1/group-standard/members', {
        params: { query: { page: 1, pageSize: 100 } },
      });
      return response.ok && data ? data.items : [];
    },
  });

  useEffect(() => {
    if (!open) {
      return;
    }
    setError(null);
    setForm(
      initial
        ? {
            projectId: initial.projectId,
            memberId: initial.memberId,
            contactName: initial.contactName,
            contactPhone: initial.contactPhone,
            clauseNo: initial.clauseNo,
            currentText: initial.currentText,
            suggestion: initial.suggestion,
            reason: initial.reason,
            submittedAt: initial.submittedAt ?? '',
          }
        : { ...EMPTY_FORM, projectId: fixedProjectId ?? '' },
    );
  }, [open, initial, fixedProjectId]);

  const members = membersQuery.data ?? [];
  const projects = projectsQuery.data ?? [];

  function selectMember(memberId: string): void {
    const member = members.find((item) => item.id === memberId);
    setForm((current) => ({
      ...current,
      memberId,
      contactName: initial && memberId === initial.memberId ? current.contactName : (member?.contact ?? current.contactName),
      contactPhone:
        initial && memberId === initial.memberId ? current.contactPhone : (member?.phone ?? current.contactPhone),
    }));
  }

  async function submit(event: React.FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setError(null);
    if (!form.projectId) {
      setError('请选择所属项目');
      return;
    }
    if (!form.memberId) {
      setError('请选择提出单位');
      return;
    }
    setSaving(true);
    try {
      const body = {
        memberId: form.memberId,
        contactName: form.contactName,
        contactPhone: form.contactPhone,
        clauseNo: form.clauseNo,
        currentText: form.currentText,
        suggestion: form.suggestion,
        reason: form.reason,
        submittedAt: form.submittedAt || null,
      };
      const result = initial
        ? await api.PUT('/api/v1/group-standard/opinions/{id}', {
            params: { path: { id: initial.id } },
            body,
          })
        : await api.POST('/api/v1/group-standard/opinions', {
            body: { ...body, projectId: form.projectId },
          });
      if (!result.response.ok || !result.data) {
        setError(apiErrorMessage(result.error, result.response.status));
        return;
      }
      await queryClient.invalidateQueries({ queryKey: ['group-standard-opinions'] });
      await queryClient.invalidateQueries({ queryKey: ['group-standard-projects'] });
      await queryClient.invalidateQueries({ queryKey: ['group-standard-project'] });
      await queryClient.invalidateQueries({ queryKey: ['group-standard-project-options'] });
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
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{initial ? '编辑意见' : '新增意见'}</DialogTitle>
          <DialogDescription>意见必须归属一个项目；提出单位来自参编单位库。</DialogDescription>
        </DialogHeader>
        <form className="grid gap-3" onSubmit={(event) => void submit(event)}>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="grid gap-1">
              <Label>所属项目</Label>
              {fixedProjectId ? (
                <Input value={fixedProjectName ?? '当前项目'} disabled />
              ) : (
                <Select
                  value={form.projectId}
                  onChange={(value) => setForm({ ...form, projectId: value })}
                  options={projects.map((item) => ({ value: item.id, label: item.name }))}
                  placeholder="选择项目"
                  disabled={Boolean(initial)}
                />
              )}
            </div>
            <div className="grid gap-1">
              <Label>提出单位</Label>
              <Select
                value={form.memberId}
                onChange={selectMember}
                options={members.map((item) => ({ value: item.id, label: item.name }))}
                placeholder="选择单位"
              />
            </div>
            <div className="grid gap-1">
              <Label>联系人</Label>
              <Input
                value={form.contactName}
                onChange={(event) => setForm({ ...form, contactName: event.target.value })}
                placeholder="联系人"
              />
            </div>
            <div className="grid gap-1">
              <Label>联系电话</Label>
              <Input
                value={form.contactPhone}
                onChange={(event) => setForm({ ...form, contactPhone: event.target.value })}
                placeholder="手机号或座机"
              />
            </div>
            <div className="grid gap-1">
              <Label>条款编号</Label>
              <Input
                value={form.clauseNo}
                onChange={(event) => setForm({ ...form, clauseNo: event.target.value })}
                placeholder="如 5.2.1"
              />
            </div>
            <div className="grid gap-1">
              <Label>提交时间</Label>
              <DatePicker
                value={form.submittedAt}
                onChange={(value) => setForm({ ...form, submittedAt: value })}
                placeholder="选择日期（可空）"
              />
            </div>
          </div>
          <div className="grid gap-1">
            <Label>现稿内容</Label>
            <Textarea
              rows={3}
              value={form.currentText}
              onChange={(event) => setForm({ ...form, currentText: event.target.value })}
            />
          </div>
          <div className="grid gap-1">
            <Label>修改建议</Label>
            <Textarea
              rows={3}
              value={form.suggestion}
              onChange={(event) => setForm({ ...form, suggestion: event.target.value })}
            />
          </div>
          <div className="grid gap-1">
            <Label>理由 / 依据</Label>
            <Textarea
              rows={3}
              value={form.reason}
              onChange={(event) => setForm({ ...form, reason: event.target.value })}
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
