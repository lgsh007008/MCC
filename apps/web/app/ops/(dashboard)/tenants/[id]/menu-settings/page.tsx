'use client';

import { use, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { ChevronRight, GripVertical } from 'lucide-react';
import type { ApiSchemas } from '@mcc/shared';
import { PageFrame } from '@/components/admin/page-frame';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { InlineFeedback } from '@/components/ui/inline-feedback';
import { opsApi } from '@/lib/ops/api';
import { apiErrorMessage, networkErrorMessage } from '@/lib/api-error';
import { useTransientMessage } from '@/lib/use-transient-message';
import {
  buildMenuForm,
  enabledMenuItems,
  isMenuGroupShown,
  pendingMenuItems,
  reorderMenuGroups,
  reorderMenuItems,
  restoreDefaultMenuForm,
  toMenuSettingsBody,
  type MenuGroupForm,
  type MenuItemForm,
} from '@/lib/menu-settings';

// 租户菜单设置（product/租户.md R-租户-004 / design/租户.md §7）：
// 只展示当前租户可用模块的菜单；可用但未启用的菜单项折叠在组内。
// 分组可整组拖拽，菜单项只能在本组内拖拽；保存为全量覆盖，
// 按当前顺序归一化为 10/20/30…，未展示节点保留原配置。

type MenuSettingsView = ApiSchemas['TenantMenuSettingsViewDto'];
type ExtensionModuleList = ApiSchemas['TenantExtensionModuleListDto'];

const handleClassName =
  'inline-flex size-7 shrink-0 touch-none select-none items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring active:cursor-grabbing';

function DragHandle({
  label,
  attributes,
  listeners,
}: {
  label: string;
  attributes: ReturnType<typeof useSortable>['attributes'];
  listeners: ReturnType<typeof useSortable>['listeners'];
}): React.ReactElement {
  return (
    <button
      type="button"
      className={`${handleClassName} cursor-grab`}
      aria-label={`拖动排序：${label}`}
      title="拖动排序"
      {...attributes}
      {...listeners}
    >
      <GripVertical className="size-4" aria-hidden />
    </button>
  );
}

function ItemMeta({
  item,
  pending = false,
}: {
  item: MenuItemForm;
  pending?: boolean;
}): React.ReactElement {
  return (
    <>
      <span className="truncate">{item.title}</span>
      <span className="font-mono text-xs text-muted-foreground">{item.key}</span>
      <span className="text-xs text-muted-foreground">
        {pending ? `${item.moduleKey}（未启用）` : item.moduleKey}
      </span>
      <span className="hidden font-mono text-xs text-muted-foreground lg:inline">
        {item.scope}
      </span>
      <span className="hidden truncate font-mono text-xs text-muted-foreground md:inline">
        {item.href}
      </span>
    </>
  );
}

function SortableGroupRow({
  group,
  onToggleVisible,
}: {
  group: MenuGroupForm;
  onToggleVisible: (visible: boolean) => void;
}): React.ReactElement {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: group.key,
  });
  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={`flex items-center justify-between gap-3 rounded-md border border-border bg-card px-3 py-2 ${
        isDragging ? 'opacity-70 shadow-md' : ''
      }`}
    >
      <div className="flex min-w-0 items-center gap-2">
        <DragHandle
          label={group.label}
          attributes={attributes}
          listeners={listeners}
        />
        <label className="flex min-w-0 items-center gap-2 text-sm">
          <Checkbox
            checked={group.visible}
            onCheckedChange={(value) => onToggleVisible(value === true)}
          />
          <span>{group.label}</span>
          <span className="font-mono text-xs text-muted-foreground">{group.key}</span>
        </label>
      </div>
    </div>
  );
}

function SortableItemRow({
  item,
  onToggleVisible,
}: {
  item: MenuItemForm;
  onToggleVisible: (visible: boolean) => void;
}): React.ReactElement {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: item.key,
  });
  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={`flex flex-wrap items-center justify-between gap-3 rounded-md border border-border bg-card px-3 py-2 ${
        isDragging ? 'shadow-md' : ''
      }`}
    >
      <div className="flex min-w-0 flex-1 items-center gap-2">
        <DragHandle label={item.title} attributes={attributes} listeners={listeners} />
        <label className="flex min-w-0 flex-1 items-center gap-2 text-sm">
          <Checkbox
            checked={item.visible}
            onCheckedChange={(value) => onToggleVisible(value === true)}
          />
          <ItemMeta item={item} />
        </label>
      </div>
    </div>
  );
}

function PendingItemRow({ item }: { item: MenuItemForm }): React.ReactElement {
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-md border border-border bg-card px-3 py-2 opacity-60">
      <div className="flex min-w-0 flex-1 items-center gap-2">
        <span className="size-7 shrink-0" aria-hidden />
        <label className="flex min-w-0 flex-1 items-center gap-2 text-sm">
          <Checkbox checked={item.visible} disabled />
          <ItemMeta item={item} pending />
        </label>
      </div>
    </div>
  );
}

export default function OpsTenantMenuSettingsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}): React.ReactElement {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { id } = use(params);
  const tenantId = useMemo(() => id, [id]);
  const { message: feedback, tone: feedbackTone, show: showFeedback } = useTransientMessage();
  const [form, setForm] = useState<MenuGroupForm[] | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const settingsQuery = useQuery({
    queryKey: ['ops-tenant-menu-settings', tenantId],
    enabled: tenantId !== '',
    queryFn: async (): Promise<MenuSettingsView> => {
      const { data, response } = await opsApi.GET(
        '/api/v1/ops/tenants/{tenantId}/menu-settings',
        { params: { path: { tenantId } } },
      );
      if (!response.ok || !data) {
        throw new Error('菜单设置加载失败');
      }
      return data;
    },
  });

  const modulesQuery = useQuery({
    queryKey: ['ops-tenant-extension-modules', tenantId],
    enabled: tenantId !== '',
    queryFn: async (): Promise<ExtensionModuleList> => {
      const { data, response } = await opsApi.GET(
        '/api/v1/ops/tenants/{tenantId}/extension-modules',
        { params: { path: { tenantId } } },
      );
      if (!response.ok || !data) {
        throw new Error('可用模块加载失败');
      }
      return data;
    },
  });

  useEffect(() => {
    if (settingsQuery.data && modulesQuery.data) {
      setForm(
        buildMenuForm(
          settingsQuery.data,
          new Set(modulesQuery.data.items.map((item) => item.moduleKey)),
        ),
      );
    }
  }, [settingsQuery.data, modulesQuery.data]);

  function updateGroup(key: string, patch: Partial<MenuGroupForm>): void {
    setForm((prev) =>
      prev
        ? prev.map((group) => (group.key === key ? { ...group, ...patch } : group))
        : prev,
    );
  }

  function updateItem(groupKey: string, itemKey: string, patch: Partial<MenuItemForm>): void {
    setForm((prev) =>
      prev
        ? prev.map((group) =>
            group.key === groupKey
              ? {
                  ...group,
                  items: group.items.map((item) =>
                    item.key === itemKey ? { ...item, ...patch } : item,
                  ),
                }
              : group,
          )
        : prev,
    );
  }

  function handleGroupDragEnd(event: DragEndEvent): void {
    const { active, over } = event;
    if (!over || active.id === over.id) {
      return;
    }
    setForm((prev) =>
      prev ? reorderMenuGroups(prev, String(active.id), String(over.id)) ?? prev : prev,
    );
  }

  function handleItemDragEnd(groupKey: string, event: DragEndEvent): void {
    const { active, over } = event;
    if (!over || active.id === over.id) {
      return;
    }
    setForm((prev) =>
      prev
        ? reorderMenuItems(prev, groupKey, String(active.id), String(over.id)) ?? prev
        : prev,
    );
  }

  function restoreDefaults(): void {
    setForm((prev) => (prev ? restoreDefaultMenuForm(prev) : prev));
    showFeedback('已恢复为代码默认排序与显示，保存后生效');
  }

  async function handleSave(): Promise<void> {
    if (!form) {
      return;
    }
    setSubmitting(true);
    try {
      const { error: apiError, response } = await opsApi.PUT(
        '/api/v1/ops/tenants/{tenantId}/menu-settings',
        {
          params: { path: { tenantId } },
          body: toMenuSettingsBody(form),
        },
      );
      if (!response.ok) {
        showFeedback(apiErrorMessage(apiError, response.status), 'error');
        return;
      }
      showFeedback('菜单设置已保存，租户重新登录或会话刷新后生效');
      await queryClient.invalidateQueries({
        queryKey: ['ops-tenant-menu-settings', tenantId],
      });
    } catch {
      showFeedback(networkErrorMessage(), 'error');
    } finally {
      setSubmitting(false);
    }
  }

  if (settingsQuery.isError || modulesQuery.isError) {
    return <p className="text-sm text-destructive">加载失败，请稍后重试</p>;
  }
  if (!form) {
    return <p className="text-sm text-muted-foreground">加载中…</p>;
  }

  const groups = form.filter(isMenuGroupShown);

  return (
    <PageFrame
      title="菜单设置"
      actions={
        <>
          <Button type="button" onClick={() => void handleSave()} disabled={submitting}>
            {submitting ? '保存中…' : '保存'}
          </Button>
          <Button type="button" variant="outline" onClick={restoreDefaults}>
            恢复默认
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={() => router.push(`/ops/tenants/${tenantId}`)}
          >
            返回详情
          </Button>
        </>
      }
    >
      <div className="space-y-5">
        <InlineFeedback text={feedback} tone={feedbackTone} />
        <p className="text-sm text-muted-foreground">
          分组与菜单项由代码目录决定，运营只配置排序与显示；当前只展示该租户可用的模块菜单，未启用模块折叠在组内。保存后租户重新登录或会话刷新生效。
        </p>

        <section className="rounded-lg border border-border bg-card p-4">
          <h2 className="text-sm font-medium">分组排序</h2>
          <p className="mt-1 text-xs text-muted-foreground">
            拖动分组手柄整组移动，组内菜单项随分组一起移动。
          </p>
          {groups.length === 0 ? (
            <p className="mt-3 text-sm text-muted-foreground">
              当前租户没有可用的菜单模块。
            </p>
          ) : (
            <div className="mt-3 space-y-2">
              <DndContext
                sensors={sensors}
                collisionDetection={closestCenter}
                onDragEnd={handleGroupDragEnd}
              >
                <SortableContext
                  items={groups.map((group) => group.key)}
                  strategy={verticalListSortingStrategy}
                >
                  {groups.map((group) => (
                    <SortableGroupRow
                      key={group.key}
                      group={group}
                      onToggleVisible={(visible) => updateGroup(group.key, { visible })}
                    />
                  ))}
                </SortableContext>
              </DndContext>
            </div>
          )}
        </section>

        <section className="rounded-lg border border-border bg-card p-4">
          <h2 className="text-sm font-medium">菜单项</h2>
          <p className="mt-1 text-xs text-muted-foreground">
            拖动已启用菜单项的手柄调整组内顺序；菜单项不能拖到其他分组。
          </p>
          <div className="mt-3 space-y-4">
            {groups.map((group) => {
              const enabled = enabledMenuItems(group);
              const pending = pendingMenuItems(group);
              return (
                <div key={group.key} className="space-y-2">
                  <p className="text-xs font-medium text-muted-foreground">
                    {group.label}
                    {group.visible ? '' : '（分组已隐藏）'}
                  </p>
                  {enabled.length > 0 ? (
                    <DndContext
                      sensors={sensors}
                      collisionDetection={closestCenter}
                      onDragEnd={(event) => handleItemDragEnd(group.key, event)}
                    >
                      <SortableContext
                        items={enabled.map((item) => item.key)}
                        strategy={verticalListSortingStrategy}
                      >
                        <div className="space-y-2">
                          {enabled.map((item) => (
                            <SortableItemRow
                              key={item.key}
                              item={item}
                              onToggleVisible={(visible) =>
                                updateItem(group.key, item.key, { visible })
                              }
                            />
                          ))}
                        </div>
                      </SortableContext>
                    </DndContext>
                  ) : null}
                  {pending.length > 0 ? (
                    <details className="group rounded-md border border-border bg-card">
                      <summary className="flex cursor-pointer list-none items-center gap-2 px-3 py-2 text-xs text-muted-foreground [&::-webkit-details-marker]:hidden">
                        <ChevronRight
                          className="size-3.5 transition-transform group-open:rotate-90"
                          aria-hidden
                        />
                        未启用菜单项（{pending.length}）
                      </summary>
                      <div className="space-y-2 border-t border-border p-2">
                        {pending.map((item) => (
                          <PendingItemRow key={item.key} item={item} />
                        ))}
                      </div>
                    </details>
                  ) : null}
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </PageFrame>
  );
}
