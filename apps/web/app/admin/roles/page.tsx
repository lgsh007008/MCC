'use client';

import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  DATA_SCOPE_TYPE_LABELS,
  dataScopeMetaForScope,
  isDataScopeType,
  isScope,
  normalizeScopes,
  roleCreateSchema,
  roleUpdateSchema,
  type ApiSchemas,
  type DataScopeType,
  type RoleDataScopeInput,
  type Scope,
  type ScopeDomainAvailability,
} from '@mcc/shared';
import { usePageCrumb } from '@/components/admin/page-breadcrumb';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { useConfirm } from '@/components/ui/confirm-dialog';
import { InlineFeedback } from '@/components/ui/inline-feedback';
import { apiErrorMessage, networkErrorMessage } from '@/lib/api-error';
import { useTransientMessage } from '@/lib/use-transient-message';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Tabs } from '@/components/ui/tabs';
import { api } from '@/lib/api';
import {
  buildPagePermissionSections,
  pageSectionScopes,
  setScopesChecked,
  type PagePermissionSection,
} from '@/lib/role-permission-view';
import { cn } from '@/lib/utils';
import { randomUuid } from '@/lib/uuid';

// 角色管理页（product/账号与权限.md R-账号与权限-006；页面模式见 product/平台布局.md「主从编辑页」）：
// 左侧角色主列表（系统 ADMIN 置顶、只读；自定义角色按名称排序），右侧角色详情 / 编辑器。
// 仅 account:manage 可见；一个用户一个角色；自定义角色不能含 account:manage。

type RoleRow = ApiSchemas['RoleDto'];
type PermissionCatalog = ApiSchemas['PermissionCatalogDto'];
type DataScopeResourceRow = ApiSchemas['DataScopeResourceDto'];
type DataScopeActionRow = ApiSchemas['DataScopeActionDto'];
type UserOption = ApiSchemas['UserOptionDto'];

interface DataScopeDraftRow {
  scopeType: DataScopeType;
  userIds: string[];
}

interface RoleDraft {
  name: string;
  code: string;
  description: string;
  scopes: Scope[];
  /** key 为功能 scope；未出现的动作按元数据默认值提交 */
  dataScopes: Record<string, DataScopeDraftRow>;
}

const EMPTY_DRAFT: RoleDraft = {
  name: '',
  code: '',
  description: '',
  scopes: [],
  dataScopes: {},
};

// 权限目录由服务端按当前租户启用扩展计算可用标记：
// 只展示当前租户已开通的域；未开通域中已配置的 scope 不展示，但随草稿原样保存、不丢失。
const roleTypeLabel = (role: RoleRow): string => {
  if (role.isSystem) {
    return '系统';
  }
  return role.isMigration ? '迁移' : '自定义';
};

function draftFromRole(role: RoleRow): RoleDraft {
  const dataScopes: Record<string, DataScopeDraftRow> = {};
  for (const row of role.dataScopes) {
    if (!isScope(row.scope)) {
      continue;
    }
    dataScopes[row.scope] = {
      scopeType: isDataScopeType(row.scopeType) ? row.scopeType : 'ALL',
      userIds: [...row.userIds],
    };
  }
  return {
    name: role.name,
    code: role.code,
    description: role.description,
    scopes: normalizeScopes(role.scopes),
    dataScopes,
  };
}

const isAssignable = (scope: Scope): boolean => scope !== 'account:manage';

/** 提交用的数据范围：覆盖全部已授权且有数据范围元数据的 scope，未配置按默认值 */
function buildDataScopeInputs(draft: RoleDraft): RoleDataScopeInput[] {
  const result: RoleDataScopeInput[] = [];
  for (const scope of draft.scopes) {
    const meta = dataScopeMetaForScope(scope);
    if (!meta) {
      continue;
    }
    const row = draft.dataScopes[scope];
    const scopeType = row?.scopeType ?? meta.action.defaultType;
    result.push({
      scope,
      scopeType,
      userIds: scopeType === 'CUSTOM' ? (row?.userIds ?? []) : [],
    });
  }
  return result;
}

/** 维护 / 删除类动作（默认仅本人）被放宽到全部或指定人员时的提示项 */
function widenedDataScopeLabels(
  draft: RoleDraft,
  resources: readonly DataScopeResourceRow[],
): string[] {
  const granted = new Set(draft.scopes);
  const labels: string[] = [];
  for (const resource of resources) {
    if (resource.scopeMode === 'SHARED') {
      continue;
    }
    for (const action of resource.actions) {
      if (!granted.has(action.scope as Scope) || action.defaultType !== 'SELF') {
        continue;
      }
      const scopeType = draft.dataScopes[action.scope]?.scopeType ?? action.defaultType;
      if (scopeType === 'ALL' || scopeType === 'CUSTOM') {
        labels.push(
          `${resource.label} · ${action.label}（${DATA_SCOPE_TYPE_LABELS[scopeType]}）`,
        );
      }
    }
  }
  return labels;
}

function toggleScope(scopes: Scope[], scope: Scope, checked: boolean): Scope[] {
  if (!isAssignable(scope)) {
    return scopes;
  }
  if (scope.endsWith(':manage')) {
    const view = scope.replace(':manage', ':view') as Scope;
    return checked
      ? normalizeScopes([...scopes, scope, ...(isScope(view) ? [view] : [])])
      : scopes.filter((item) => item !== scope);
  }
  if (!scope.endsWith(':view')) {
    return checked ? normalizeScopes([...scopes, scope]) : scopes.filter((item) => item !== scope);
  }
  const manage = `${scope.slice(0, -':view'.length)}:manage`;
  if (checked) {
    return normalizeScopes([...scopes, scope]);
  }
  // 取消查看时，同域 manage 一并取消（manage 自动包含 view）
  return scopes.filter((item) => item !== scope && item !== manage);
}

/** 按页面视图：侧边分组 → 权限行；动作级权限随所属页面展示，勾选框统一左对齐 */
function PageScopeMatrix({
  sections,
  scopes,
  disabled,
  onChange,
}: {
  sections: PagePermissionSection[];
  scopes: readonly Scope[];
  disabled: boolean;
  onChange?: (scopes: Scope[]) => void;
}): React.ReactElement {
  return (
    <div className="space-y-3">
      {sections.map((section) => {
        const targets = pageSectionScopes(section);
        return (
          <div
            key={section.key}
            role="group"
            aria-label={section.label}
            className="rounded-lg border border-border p-3"
          >
            <div className="mb-2 flex items-center justify-between gap-2">
              <div className="text-sm font-medium">{section.label}</div>
              {!disabled && targets.length > 0 ? (
                <div className="flex items-center gap-1">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => onChange?.(setScopesChecked(scopes, targets, true))}
                  >
                    全选
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => onChange?.(setScopesChecked(scopes, targets, false))}
                  >
                    清空
                  </Button>
                </div>
              ) : null}
            </div>
            <div className="space-y-1.5">
              {section.rows.map((row) => (
                <div
                  key={row.key}
                  className="grid items-center gap-x-4 gap-y-1 text-sm md:grid-cols-[minmax(180px,1fr)_minmax(0,2fr)]"
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <span className="truncate text-muted-foreground">{row.title}</span>
                    {row.shared ? (
                      <span className="shrink-0 rounded border border-border px-1 py-0.5 text-[10px] text-muted-foreground">
                        共用权限
                      </span>
                    ) : null}
                    {row.systemOnly ? (
                      <span className="shrink-0 text-[10px] text-muted-foreground">系统专属</span>
                    ) : null}
                  </span>
                  <span className="grid grid-cols-2 items-center gap-x-4 gap-y-1 sm:grid-cols-4">
                    {row.columns.map((column) => {
                      const assignable = isAssignable(column.scope);
                      return (
                        <label
                          key={column.scope}
                          className="flex items-center gap-2 text-sm text-muted-foreground"
                        >
                          <Checkbox
                            checked={scopes.includes(column.scope)}
                            disabled={disabled || !assignable}
                            onCheckedChange={(next) =>
                              onChange?.(toggleScope([...scopes], column.scope, next === true))
                            }
                          />
                          <span>{column.label}</span>
                        </label>
                      );
                    })}
                    {row.actions.map((action) => (
                      <label
                        key={action.scope}
                        className="flex items-center gap-2 text-sm text-muted-foreground"
                      >
                        <Checkbox
                          checked={scopes.includes(action.scope)}
                          disabled={disabled}
                          onCheckedChange={(next) =>
                            onChange?.(toggleScope([...scopes], action.scope, next === true))
                          }
                        />
                        <span>{action.label}</span>
                      </label>
                    ))}
                  </span>
                </div>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}

/** 归属字段中文名（与 shared 资源注册表一致） */
const OWNER_FIELD_LABELS: Record<string, string> = {
  ownerId: '负责人',
  'project.ownerId': '所属项目负责人',
  'projectLinks.project.ownerId': '关联项目负责人',
  uploadedById: '上传人',
};

function ownerFieldLabel(field: string | null): string {
  if (!field) {
    return '—';
  }
  return OWNER_FIELD_LABELS[field] ?? field;
}

function UserPickerDialog({
  open,
  onOpenChange,
  title,
  selected,
  options,
  directory,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  selected: readonly string[];
  options: readonly UserOption[];
  directory: Map<string, { name: string; active: boolean }>;
  onConfirm: (userIds: string[]) => void;
}): React.ReactElement {
  const [keyword, setKeyword] = useState('');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const selectedKey = selected.join('\u0001');

  // 每次打开时从已保存值生成草稿；取消 / 关闭不落盘，确定才提交。
  useEffect(() => {
    if (open) {
      setKeyword('');
      setSelectedIds(new Set(selectedKey ? selectedKey.split('\u0001') : []));
    }
  }, [open, selectedKey]);

  const merged = new Map<string, { name: string; active: boolean }>();
  for (const option of options) {
    merged.set(option.id, { name: option.name, active: true });
  }
  for (const userId of selectedIds) {
    if (!merged.has(userId)) {
      const entry = directory.get(userId);
      merged.set(userId, { name: entry?.name ?? userId, active: entry?.active ?? true });
    }
  }
  const rows = [...merged.entries()]
    .filter(([, user]) => !keyword || user.name.toLowerCase().includes(keyword.toLowerCase()))
    .slice(0, 100);

  const toggle = (userId: string): void => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(userId)) {
        next.delete(userId);
      } else {
        next.add(userId);
      }
      return next;
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[520px]">
        <DialogHeader>
          <DialogTitle>选择指定人员</DialogTitle>
          <DialogDescription>
            {title}：仅对这些人员负责的数据生效，至少选择 1 人。
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <Input
            value={keyword}
            onChange={(event) => setKeyword(event.target.value)}
            placeholder="搜索姓名"
            autoFocus
          />
          <div className="max-h-72 overflow-y-auto rounded-md border border-border">
            {rows.length === 0 ? (
              <p className="px-3 py-4 text-xs text-muted-foreground">没有匹配的人员</p>
            ) : (
              rows.map(([userId, user]) => (
                <label
                  key={userId}
                  className={cn(
                    'flex cursor-pointer items-center gap-2 border-b border-border px-3 py-2 text-sm last:border-b-0 hover:bg-muted',
                    !user.active && 'opacity-60',
                  )}
                >
                  <Checkbox
                    checked={selectedIds.has(userId)}
                    onCheckedChange={() => toggle(userId)}
                  />
                  <span>{user.name}</span>
                  {!user.active ? (
                    <span className="ml-auto text-[10px] text-muted-foreground">已停用</span>
                  ) : null}
                </label>
              ))
            )}
          </div>
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>已选 {selectedIds.size} 人</span>
            {selectedIds.size > 0 ? (
              <button
                type="button"
                className="text-link hover:underline"
                onClick={() => setSelectedIds(new Set())}
              >
                清空
              </button>
            ) : null}
          </div>
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            取消
          </Button>
          <Button
            type="button"
            disabled={selectedIds.size === 0}
            onClick={() => onConfirm([...selectedIds])}
          >
            确定
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function DataScopePanel({
  resources,
  scopeDomainLabels,
  granted,
  values,
  readOnly,
  system,
  onOpenPicker,
  onChangeType,
  onRemoveUser,
  userDirectory,
}: {
  resources: readonly DataScopeResourceRow[];
  scopeDomainLabels: Map<string, string>;
  granted: readonly Scope[];
  values: Record<string, DataScopeDraftRow>;
  readOnly: boolean;
  system: boolean;
  onOpenPicker: (scope: Scope) => void;
  onChangeType: (scope: Scope, type: DataScopeType) => void;
  onRemoveUser: (scope: Scope, userId: string) => void;
  userDirectory: Map<string, { name: string; active: boolean }>;
}): React.ReactElement {
  const grantedSet = new Set<Scope>(granted);
  const groups = new Map<string, Array<{ resource: DataScopeResourceRow; action: DataScopeActionRow }>>();
  for (const resource of resources) {
    for (const action of resource.actions) {
      if (!grantedSet.has(action.scope as Scope)) {
        continue;
      }
      const rows = groups.get(resource.scopeDomain) ?? [];
      rows.push({ resource, action });
      groups.set(resource.scopeDomain, rows);
    }
  }

  if (groups.size === 0) {
    return (
      <div className="rounded-lg border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
        该角色还没有数据类功能权限，数据范围无需配置。
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="rounded-lg border border-border bg-muted/40 px-3 py-2 text-xs leading-6 text-muted-foreground">
        {system
          ? '系统 ADMIN 始终拥有全部功能权限与全部数据范围，不需要配置。'
          : '数据范围只收窄可见 / 可操作的数据，不扩大功能权限；只展示该角色已获得的功能权限对应的动作，「跟随查看」表示复用查看动作的范围。'}
      </div>
      {[...groups.entries()].map(([scopeDomain, rows]) => (
        <section key={scopeDomain} className="overflow-hidden rounded-lg border border-border">
          <div className="flex items-center justify-between border-b border-border bg-muted/40 px-3 py-2 text-sm font-medium">
            <span>{scopeDomainLabels.get(scopeDomain) ?? scopeDomain}</span>
            <span className="text-xs font-normal text-muted-foreground">
              {rows.length} 个动作
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs text-muted-foreground">
                  <th className="px-3 py-2 font-medium">数据对象</th>
                  <th className="px-3 py-2 font-medium">动作</th>
                  <th className="px-3 py-2 font-medium">归属字段</th>
                  <th className="px-3 py-2 font-medium">数据范围</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(({ resource, action }) => {
                  const shared = resource.scopeMode === 'SHARED';
                  const stored = values[action.scope];
                  const type: DataScopeType = shared
                    ? 'ALL'
                    : (stored?.scopeType ??
                      (isDataScopeType(action.defaultType) ? action.defaultType : 'ALL'));
                  const options: DataScopeType[] = action.inheritScope
                    ? ['INHERIT', 'ALL', 'SELF', 'CUSTOM']
                    : ['ALL', 'SELF', 'CUSTOM'];
                  const customUserIds = type === 'CUSTOM' ? (stored?.userIds ?? []) : [];
                  return (
                    <tr key={action.scope} className="border-b border-border last:border-b-0">
                      <td className="px-3 py-2 align-top">
                        <div className="font-medium">{resource.label}</div>
                      </td>
                      <td className="px-3 py-2 align-top">{action.label}</td>
                      <td className="px-3 py-2 align-top text-muted-foreground">
                        {ownerFieldLabel(resource.ownerField)}
                      </td>
                      <td className="px-3 py-2 align-top">
                        {shared ? (
                          <span className="inline-flex rounded border border-border px-2 py-0.5 text-xs text-muted-foreground">
                            全部（共享数据）
                          </span>
                        ) : readOnly ? (
                          <div className="space-y-1">
                            <span className="inline-flex rounded border border-border px-2 py-0.5 text-xs">
                              {DATA_SCOPE_TYPE_LABELS[type]}
                            </span>
                            {type === 'CUSTOM' ? (
                              <div className="flex flex-wrap gap-1">
                                {customUserIds.slice(0, 2).map((userId) => (
                                  <span
                                    key={userId}
                                    className="rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground"
                                  >
                                    {userDirectory.get(userId)?.name ?? userId}
                                  </span>
                                ))}
                                {customUserIds.length > 2 ? (
                                  <span className="rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground">
                                    +{customUserIds.length - 2}
                                  </span>
                                ) : null}
                              </div>
                            ) : null}
                          </div>
                        ) : (
                          <div>
                            <div className="inline-flex flex-wrap overflow-hidden rounded-md border border-border">
                              {options.map((option) => (
                                <button
                                  key={option}
                                  type="button"
                                  aria-pressed={type === option}
                                  onClick={() => onChangeType(action.scope as Scope, option)}
                                  className={cn(
                                    'border-r border-border px-2.5 py-1 text-xs last:border-r-0',
                                    type === option
                                      ? 'bg-primary text-primary-foreground'
                                      : 'text-muted-foreground hover:bg-muted',
                                  )}
                                >
                                  {DATA_SCOPE_TYPE_LABELS[option]}
                                </button>
                              ))}
                            </div>
                            {type === 'CUSTOM' ? (
                              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                                {customUserIds.slice(0, 2).map((userId) => {
                                  const entry = userDirectory.get(userId);
                                  return (
                                    <span
                                      key={userId}
                                      className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-xs"
                                    >
                                      {entry?.name ?? userId}
                                      {entry && !entry.active ? (
                                        <span className="text-[10px] text-muted-foreground">
                                          已停用
                                        </span>
                                      ) : null}
                                      <button
                                        type="button"
                                        aria-label="移除人员"
                                        className="text-muted-foreground hover:text-destructive"
                                        onClick={() => onRemoveUser(action.scope as Scope, userId)}
                                      >
                                        ×
                                      </button>
                                    </span>
                                  );
                                })}
                                {customUserIds.length > 2 ? (
                                  <span className="rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground">
                                    +{customUserIds.length - 2}
                                  </span>
                                ) : null}
                                {customUserIds.length === 0 ? (
                                  <span className="text-xs text-destructive">
                                    请至少选择 1 人
                                  </span>
                                ) : null}
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  onClick={() => onOpenPicker(action.scope as Scope)}
                                >
                                  {customUserIds.length > 0
                                    ? `指定人员（${customUserIds.length}）`
                                    : '选择人员'}
                                </Button>
                              </div>
                            ) : null}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      ))}
    </div>
  );
}

function StatusBadge({ active }: { active: boolean }): React.ReactElement {
  return (
    <span
      className={cn(
        'shrink-0 rounded border px-1 py-0.5 text-[10px]',
        active
          ? 'border-border text-muted-foreground'
          : 'border-destructive/30 text-destructive',
      )}
    >
      {active ? '启用' : '停用'}
    </span>
  );
}

export default function RolesPage(): React.ReactElement {
  const confirm = useConfirm();
  const queryClient = useQueryClient();
  usePageCrumb([{ title: '角色管理' }]);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [draft, setDraft] = useState<RoleDraft | null>(null);
  const { message: feedback, tone: feedbackTone, show: showFeedback, clear: clearFeedback } =
    useTransientMessage();
  const [dialogError, setDialogError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [cloneOpen, setCloneOpen] = useState(false);
  const [cloneSource, setCloneSource] = useState<RoleRow | null>(null);
  const [cloneForm, setCloneForm] = useState({ name: '', code: '' });
  const [activeTab, setActiveTab] = useState<'permissions' | 'data'>('permissions');
  const [pickerScope, setPickerScope] = useState<Scope | null>(null);
  const [dataScopeError, setDataScopeError] = useState(false);

  const rolesQuery = useQuery({
    queryKey: ['roles'],
    queryFn: async (): Promise<RoleRow[]> => {
      const { data: res, response } = await api.GET('/api/v1/roles');
      if (!response.ok || !res) {
        throw new Error('角色加载失败');
      }
      return res.items;
    },
  });
  const catalogQuery = useQuery({
    queryKey: ['permissions'],
    queryFn: async (): Promise<PermissionCatalog> => {
      const { data: res, response } = await api.GET('/api/v1/permissions');
      if (!response.ok || !res) {
        throw new Error('权限目录加载失败');
      }
      return res;
    },
  });
  const usersQuery = useQuery({
    queryKey: ['user-options'],
    queryFn: async (): Promise<UserOption[]> => {
      const { data: res, response } = await api.GET('/api/v1/users/options');
      if (!response.ok || !res) {
        throw new Error('人员目录加载失败');
      }
      return res.items;
    },
  });

  const roles = rolesQuery.data ?? [];
  const selected = roles.find((role) => role.id === selectedId) ?? null;
  const domains = (catalogQuery.data?.groups ?? []) as ScopeDomainAvailability[];
  const pageSections = buildPagePermissionSections(domains);
  const dataScopeResources = catalogQuery.data?.dataScopeResources ?? [];
  const userOptions = usersQuery.data ?? [];
  const scopeDomainLabels = new Map(domains.map((domain) => [domain.domain, domain.label]));
  const userDirectory = new Map<string, { name: string; active: boolean }>();
  for (const option of userOptions) {
    userDirectory.set(option.id, { name: option.name, active: true });
  }
  for (const role of roles) {
    for (const dataScope of role.dataScopes) {
      for (const user of dataScope.users) {
        if (!userDirectory.has(user.id)) {
          userDirectory.set(user.id, { name: user.name, active: user.status === 'active' });
        }
      }
    }
  }
  const pickerMeta = pickerScope ? dataScopeMetaForScope(pickerScope) : undefined;
  const pickerSelected = pickerScope ? (draft?.dataScopes[pickerScope]?.userIds ?? []) : [];

  useEffect(() => {
    if (selectedId === null && draft === null && roles.length > 0) {
      setSelectedId(roles[0]!.id);
    }
  }, [draft, roles, selectedId]);

  const reload = async (): Promise<void> => {
    await queryClient.invalidateQueries({ queryKey: ['roles'] });
    await queryClient.invalidateQueries({ queryKey: ['users'] });
  };

  const clearMessages = (): void => {
    clearFeedback();
    setDialogError(null);
  };

  const selectRole = (role: RoleRow): void => {
    clearMessages();
    setSelectedId(role.id);
    setDraft(null);
    setActiveTab('permissions');
    setPickerScope(null);
    setDataScopeError(false);
  };

  const startCreate = (): void => {
    clearMessages();
    setSelectedId(null);
    setDraft({ ...EMPTY_DRAFT, dataScopes: {} });
    setActiveTab('permissions');
    setPickerScope(null);
    setDataScopeError(false);
  };

  const startEdit = (role: RoleRow): void => {
    clearMessages();
    setSelectedId(role.id);
    setDraft(draftFromRole(role));
    setActiveTab('permissions');
    setPickerScope(null);
    setDataScopeError(false);
  };

  const startClone = (role: RoleRow): void => {
    clearMessages();
    setCloneSource(role);
    // 默认副本名称 / code 不得超过字段上限（名称 32 字、code 32 位）
    const nameSuffix = ' 副本';
    const codeSuffix = '_COPY';
    const name =
      role.name.length + nameSuffix.length > 32
        ? `${role.name.slice(0, 32 - nameSuffix.length)}${nameSuffix}`
        : `${role.name}${nameSuffix}`;
    const code = `${role.code.slice(0, 32 - codeSuffix.length)}${codeSuffix}`;
    setCloneForm({ name, code });
    setCloneOpen(true);
  };

  const setDataScopeType = (scope: Scope, scopeType: DataScopeType): void => {
    setDataScopeError(false);
    setDraft((prev) => {
      if (!prev) {
        return prev;
      }
      const current = prev.dataScopes[scope];
      return {
        ...prev,
        dataScopes: {
          ...prev.dataScopes,
          [scope]: {
            scopeType,
            userIds: scopeType === 'CUSTOM' ? (current?.userIds ?? []) : [],
          },
        },
      };
    });
    if (scopeType !== 'CUSTOM' && pickerScope === scope) {
      setPickerScope(null);
    }
  };

  const setDataScopeUsers = (scope: Scope, userIds: string[]): void => {
    setDataScopeError(false);
    setDraft((prev) =>
      prev
        ? {
            ...prev,
            dataScopes: {
              ...prev.dataScopes,
              [scope]: { scopeType: 'CUSTOM', userIds },
            },
          }
        : prev,
    );
  };

  const removeDataScopeUser = (scope: Scope, userId: string): void => {
    setDataScopeError(false);
    setDraft((prev) => {
      if (!prev) {
        return prev;
      }
      const current = prev.dataScopes[scope];
      if (!current) {
        return prev;
      }
      return {
        ...prev,
        dataScopes: {
          ...prev.dataScopes,
          [scope]: {
            scopeType: current.scopeType,
            userIds: current.userIds.filter((id) => id !== userId),
          },
        },
      };
    });
  };

  async function handleSave(event: React.FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (!draft) {
      return;
    }
    clearMessages();
    const dataScopes = buildDataScopeInputs(draft);
    const emptyCustom = dataScopes.find(
      (row) => row.scopeType === 'CUSTOM' && row.userIds.length === 0,
    );
    if (emptyCustom) {
      setActiveTab('data');
      setDataScopeError(true);
      const meta = dataScopeMetaForScope(emptyCustom.scope);
      showFeedback(
        `「${meta?.resource.label ?? emptyCustom.scope} · ${meta?.action.label ?? '数据范围'}」选择“指定人员”后至少选择 1 人`,
        'error',
      );
      return;
    }
    const widened = widenedDataScopeLabels(draft, dataScopeResources);
    if (widened.length > 0) {
      const ok = await confirm({
        title: '确认放宽数据范围？',
        description: `以下动作将从「仅本人」放宽：${widened.join('、')}。保存后，拥有该角色的账号可以操作非本人负责的记录。`,
        confirmText: '确认保存',
        tone: 'danger',
      });
      if (!ok) {
        return;
      }
    }
    setSubmitting(true);
    try {
      if (selected) {
        const parsed = roleUpdateSchema.safeParse({
          name: draft.name,
          description: draft.description,
          scopes: draft.scopes,
          dataScopes,
        });
        if (!parsed.success) {
          showFeedback(parsed.error.issues[0]?.message ?? '输入不合法', 'error');
          return;
        }
        const { error: apiError, response } = await api.PUT('/api/v1/roles/{id}', {
          params: { path: { id: selected.id } },
          body: parsed.data,
        });
        if (!response.ok) {
          showFeedback(apiErrorMessage(apiError, response.status), 'error');
          return;
        }
        showFeedback('角色已保存，权限与数据范围变更对已分配账号下一次请求生效');
      } else {
        const parsed = roleCreateSchema.safeParse({
          name: draft.name,
          code: draft.code,
          description: draft.description,
          scopes: draft.scopes,
          dataScopes,
        });
        if (!parsed.success) {
          showFeedback(parsed.error.issues[0]?.message ?? '输入不合法', 'error');
          return;
        }
        const { error: apiError, response } = await api.POST('/api/v1/roles', {
          body: parsed.data,
          headers: { 'Idempotency-Key': randomUuid() },
        });
        if (!response.ok) {
          showFeedback(apiErrorMessage(apiError, response.status), 'error');
          return;
        }
        showFeedback('角色已创建');
      }
      setDraft(null);
      setDataScopeError(false);
      await reload();
    } catch {
      showFeedback(networkErrorMessage(), 'error');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete(role: RoleRow): Promise<void> {
    clearMessages();
    if (role.assignedUserCount > 0) {
      showFeedback(`该角色已分配给 ${role.assignedUserCount} 个账号，请先改派后再删除`, 'error');
      return;
    }
    const ok = await confirm({
      title: '删除角色',
      description: `删除角色 ${role.name} 后不可恢复；已分配的账号不受影响。`,
      confirmText: '删除',
      tone: 'danger',
    });
    if (!ok) {
      return;
    }
    try {
      const { error: apiError, response } = await api.DELETE('/api/v1/roles/{id}', {
        params: { path: { id: role.id } },
      });
      if (!response.ok) {
        showFeedback(apiErrorMessage(apiError, response.status), 'error');
        return;
      }
      showFeedback('角色已删除');
      if (selectedId === role.id) {
        setSelectedId(null);
      }
      await reload();
    } catch {
      showFeedback(networkErrorMessage(), 'error');
    }
  }

  async function handleToggleStatus(role: RoleRow): Promise<void> {
    clearMessages();
    const next = !role.isActive;
    if (!next) {
      const ok = await confirm({
        title: '停用角色',
        description: `停用角色 ${role.name} 后不可再分配，已分配账号下一次请求将被拒绝，请先改派。`,
        confirmText: '停用',
        tone: 'danger',
      });
      if (!ok) {
        return;
      }
    }
    try {
      const { error: apiError, response } = await api.PATCH('/api/v1/roles/{id}/status', {
        params: { path: { id: role.id } },
        body: { isActive: next },
      });
      if (!response.ok) {
        showFeedback(apiErrorMessage(apiError, response.status), 'error');
        return;
      }
      showFeedback(next ? '角色已启用' : '角色已停用');
      await reload();
    } catch {
      showFeedback(networkErrorMessage(), 'error');
    }
  }

  async function handleClone(event: React.FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (!cloneSource) {
      return;
    }
    setDialogError(null);
    setSubmitting(true);
    try {
      const { error: apiError, response } = await api.POST('/api/v1/roles/{id}/clone', {
        params: { path: { id: cloneSource.id } },
        body: cloneForm,
      });
      if (!response.ok) {
        setDialogError(apiErrorMessage(apiError, response.status));
        return;
      }
      setCloneOpen(false);
      setDialogError(null);
      showFeedback('角色已复制');
      await reload();
    } catch {
      setDialogError(networkErrorMessage());
    } finally {
      setSubmitting(false);
    }
  }

  const pageError = rolesQuery.isError
    ? '角色加载失败，请稍后重试'
    : catalogQuery.isError
      ? '权限目录加载失败，请稍后重试'
      : usersQuery.isError
        ? '人员目录加载失败，请稍后重试'
        : null;

  return (
    <div className="flex h-full min-h-0 overflow-hidden rounded-lg border border-border bg-card">
      <aside className="flex w-60 shrink-0 flex-col border-r border-border">
        <div className="flex h-12 shrink-0 items-center justify-between border-b border-border px-3">
          <h2 className="text-sm font-medium">角色</h2>
          <Button size="sm" onClick={startCreate}>
            新建
          </Button>
        </div>
        <div className="scroll-area min-h-0 flex-1 overflow-y-auto">
          {roles.length === 0 ? (
            <p className="p-3 text-sm text-muted-foreground">还没有自定义角色，先创建一个。</p>
          ) : (
            roles.map((role) => (
              <button
                key={role.id}
                type="button"
                aria-current={selectedId === role.id ? 'true' : undefined}
                onClick={() => selectRole(role)}
                className={cn(
                  'relative flex w-full cursor-pointer flex-col items-start border-l-2 px-3 py-2 text-left transition-colors outline-none focus-visible:bg-muted/60',
                  selectedId === role.id
                    ? 'border-primary bg-muted'
                    : 'border-transparent hover:bg-muted/60',
                )}
              >
                <div className="flex w-full items-center gap-2">
                  <span className="truncate text-sm font-medium">{role.name}</span>
                  <StatusBadge active={role.isActive} />
                </div>
                <div className="mt-0.5 w-full truncate text-xs text-muted-foreground">
                  {role.code} · {roleTypeLabel(role)} · {role.assignedUserCount} 人
                </div>
              </button>
            ))
          )}
        </div>
      </aside>

      <section className="flex min-w-0 flex-1 flex-col">
        {draft ? (
          <>
            <div className="flex h-12 shrink-0 items-center border-b border-border px-4">
              <h2 className="text-sm font-medium">{selected ? '编辑角色' : '新建角色'}</h2>
            </div>
            <form
              id="role-editor"
              className="flex min-h-0 flex-1 flex-col"
              onSubmit={(event) => void handleSave(event)}
            >
              <div className="scroll-area min-h-0 flex-1 space-y-4 overflow-y-auto p-4">
              {pageError ? <InlineFeedback text={pageError} tone="error" /> : null}
              <InlineFeedback text={feedback} tone={feedbackTone} />

              <div className="grid gap-3 lg:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="roleName">名称</Label>
                  <Input
                    id="roleName"
                    value={draft.name}
                    onChange={(event) =>
                      setDraft((prev) => (prev ? { ...prev, name: event.target.value } : prev))
                    }
                    maxLength={32}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="roleCode">code（创建后不可改）</Label>
                  <Input
                    id="roleCode"
                    value={draft.code}
                    disabled={Boolean(selected)}
                    onChange={(event) =>
                      setDraft((prev) => (prev ? { ...prev, code: event.target.value } : prev))
                    }
                    maxLength={32}
                    placeholder="如 SALES_LEAD"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="roleDescription">描述</Label>
                <Textarea
                  id="roleDescription"
                  value={draft.description}
                  onChange={(event) =>
                    setDraft((prev) => (prev ? { ...prev, description: event.target.value } : prev))
                  }
                  maxLength={200}
                  rows={2}
                />
              </div>

              <Tabs
                value={activeTab}
                items={[
                  { value: 'permissions', label: '功能权限' },
                  {
                    value: 'data',
                    label: (
                      <span className="inline-flex items-center gap-1">
                        数据范围
                        {dataScopeError ? (
                          <span className="text-destructive" aria-label="数据范围需处理">
                            ●
                          </span>
                        ) : null}
                      </span>
                    ),
                  },
                ]}
                onValueChange={(value) => {
                  setActiveTab(value === 'data' ? 'data' : 'permissions');
                  setPickerScope(null);
                }}
              />

              {activeTab === 'permissions' ? (
                <PageScopeMatrix
                  sections={pageSections}
                  scopes={draft.scopes}
                  disabled={false}
                  onChange={(scopes) => setDraft((prev) => (prev ? { ...prev, scopes } : prev))}
                />
              ) : (
                <DataScopePanel
                  resources={dataScopeResources}
                  scopeDomainLabels={scopeDomainLabels}
                  granted={draft.scopes}
                  values={draft.dataScopes}
                  readOnly={false}
                  system={false}
                  onOpenPicker={setPickerScope}
                  onChangeType={setDataScopeType}
                  onRemoveUser={removeDataScopeUser}
                  userDirectory={userDirectory}
                />
              )}
              </div>
              <div className="flex shrink-0 items-center justify-end gap-2 border-t border-border px-4 py-3">
                <Button type="button" variant="outline" size="sm" onClick={() => setDraft(null)}>
                  取消
                </Button>
                <Button type="submit" size="sm" disabled={submitting}>
                  {submitting ? '保存中…' : '保存'}
                </Button>
              </div>
            </form>
          </>
        ) : selected ? (
          <>
            <div className="flex h-12 shrink-0 items-center justify-between gap-3 border-b border-border px-4">
              <div className="flex min-w-0 items-center gap-2">
                <h2 className="truncate text-base font-medium">{selected.name}</h2>
                <span className="shrink-0 rounded border border-border px-1 py-0.5 text-[10px] text-muted-foreground">
                  {roleTypeLabel(selected)}
                </span>
                <StatusBadge active={selected.isActive} />
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <Button variant="outline" size="sm" onClick={() => startClone(selected)}>
                  复制
                </Button>
                {!selected.isSystem ? (
                  <>
                    <Button variant="outline" size="sm" onClick={() => startEdit(selected)}>
                      编辑
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => void handleToggleStatus(selected)}
                    >
                      {selected.isActive ? '停用' : '启用'}
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => void handleDelete(selected)}
                      disabled={selected.assignedUserCount > 0}
                    >
                      删除
                    </Button>
                  </>
                ) : null}
              </div>
            </div>
            <div className="scroll-area min-h-0 flex-1 space-y-3 overflow-y-auto p-4">
              {pageError ? <InlineFeedback text={pageError} tone="error" /> : null}
              <InlineFeedback text={feedback} tone={feedbackTone} />
              <p className="text-xs text-muted-foreground">
                {selected.code} · 已分配 {selected.assignedUserCount} 人
                {selected.description ? ` · ${selected.description}` : ''}
              </p>
              <Tabs
                value={activeTab}
                items={[
                  { value: 'permissions', label: '功能权限' },
                  { value: 'data', label: '数据范围' },
                ]}
                onValueChange={(value) => setActiveTab(value === 'data' ? 'data' : 'permissions')}
              />
              {activeTab === 'permissions' ? (
                <PageScopeMatrix
                  sections={pageSections}
                  scopes={normalizeScopes(selected.scopes)}
                  disabled
                />
              ) : (
                <DataScopePanel
                  resources={dataScopeResources}
                  scopeDomainLabels={scopeDomainLabels}
                  granted={normalizeScopes(selected.scopes)}
                  values={draftFromRole(selected).dataScopes}
                  readOnly
                  system={selected.isSystem}
                  onOpenPicker={() => undefined}
                  onChangeType={() => undefined}
                  onRemoveUser={() => undefined}
                  userDirectory={userDirectory}
                />
              )}
              {selected.isSystem ? (
                <p className="text-xs text-muted-foreground">
                  系统管理员角色拥有全部权限与全部数据范围，不可编辑或删除；如需调整请复制后编辑。
                </p>
              ) : null}
            </div>
          </>
        ) : (
          <div className="flex flex-1 items-center justify-center text-sm text-muted-foreground">
            选择左侧角色查看详情，或新建角色。
          </div>
        )}
      </section>

      <UserPickerDialog
        open={pickerScope !== null}
        onOpenChange={(open) => {
          if (!open) {
            setPickerScope(null);
          }
        }}
        title={
          pickerMeta ? `${pickerMeta.resource.label} · ${pickerMeta.action.label}` : '指定人员'
        }
        selected={pickerSelected}
        options={userOptions}
        directory={userDirectory}
        onConfirm={(userIds) => {
          if (pickerScope) {
            setDataScopeUsers(pickerScope, userIds);
          }
          setPickerScope(null);
        }}
      />

      <Dialog
        open={cloneOpen}
        onOpenChange={(open) => {
          setCloneOpen(open);
          if (!open) {
            setDialogError(null);
          }
        }}
      >
        <DialogContent className="sm:max-w-[520px]">
          <DialogHeader>
            <DialogTitle>复制角色</DialogTitle>
            <DialogDescription>
              复制 {cloneSource?.name} 的权限为新的自定义角色；保存后可继续编辑。
            </DialogDescription>
          </DialogHeader>
          <form className="space-y-3" onSubmit={(event) => void handleClone(event)}>
            <div className="space-y-2">
              <Label htmlFor="cloneName">名称</Label>
              <Input
                id="cloneName"
                value={cloneForm.name}
                onChange={(event) =>
                  setCloneForm((prev) => ({ ...prev, name: event.target.value }))
                }
                maxLength={32}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="cloneCode">code（创建后不可改）</Label>
              <Input
                id="cloneCode"
                value={cloneForm.code}
                onChange={(event) =>
                  setCloneForm((prev) => ({ ...prev, code: event.target.value }))
                }
                maxLength={32}
              />
            </div>
            <InlineFeedback text={dialogError} tone="error" />
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setCloneOpen(false)}>
                取消
              </Button>
              <Button type="submit" disabled={submitting}>
                {submitting ? '保存中…' : '复制'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
