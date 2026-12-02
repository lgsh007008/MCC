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
import { GripVertical } from 'lucide-react';
import type { ApiSchemas } from '@mcc/shared';
import { PageFrame } from '@/components/admin/page-frame';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { InlineFeedback } from '@/components/ui/inline-feedback';
import { opsApi } from '@/lib/ops/api';
import { apiErrorMessage, networkErrorMessage } from '@/lib/api-error';
import { useTransientMessage } from '@/lib/use-transient-message';
import {
  moveByKey,
  sortByDefaultOrder,
  sortByEffectiveOrder,
  withNormalizedSort,
} from '@/lib/menu-order';

// 租户菜单设置（product/租户.md R-租户-004 / design/租户.md §7）：
// 分组与菜单项均用拖拽排序；分组可整组移动，菜单项只能在本组内移动。
// 保存为全量覆盖，按当前顺序归一化为 10/20/30…；租户重新登录或会话刷新后生效。

type MenuSettingsView = ApiSchemas['TenantMenuSettingsViewDto'];
type MenuItemView = ApiSchemas['TenantMenuItemViewDto'];
type MenuGroupView = ApiSchemas['TenantMenuGroupViewDto'];

interface MenuItemForm {
  key: string;
  title: string;
  moduleKey: string;
  moduleActive: boolean;
  href: string;
  scope: string;
  defaultSort: number;
  visible: boolean;
}

interface MenuGroupForm {
  key: string;
  label: string;
  defaultSort: number;
  visible: boolean;
  items: MenuItemForm[];
}

const toForm = (view: MenuSettingsView): MenuGroupForm[] =>
  sortByEffectiveOrder(view.groups).map((group: MenuGroupView) => ({
    key: group.key,
    label: group.label,
    defaultSort: group.defaultSort,
    visible: group.visible,
    items: sortByEffectiveOrder(group.items).map((item: MenuItemView) => ({
      key: item.key,
      title: item.title,
      moduleKey: item.moduleKey,
      moduleActive: item.moduleActive,
      href: item.href,
      scope: item.scope,
      defaultSort: item.defaultSort,
      visible: item.visible,
    })),
  }));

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
        item.moduleActive ? '' : 'opacity-60'
      } ${isDragging ? 'shadow-md' : ''}`}
    >
      <div className="flex min-w-0 flex-1 items-center gap-2">
        <DragHandle label={item.title} attributes={attributes} listeners={listeners} />
        <label className="flex min-w-0 flex-1 items-center gap-2 text-sm">
          <Checkbox
            checked={item.visible}
            disabled={!item.moduleActive}
            onCheckedChange={(value) => onToggleVisible(value === true)}
          />
          <span className="truncate">{item.title}</span>
          <span className="font-mono text-xs text-muted-foreground">{item.key}</span>
          <span className="text-xs text-muted-foreground">
            {item.moduleActive ? item.moduleKey : `${item.moduleKey}（未启用）`}
          </span>
          <span className="hidden font-mono text-xs text-muted-foreground lg:inline">
            {item.scope}
          </span>
          <span className="hidden truncate font-mono text-xs text-muted-foreground md:inline">
            {item.href}
          </span>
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

  useEffect(() => {
    if (settingsQuery.data) {
      setForm(toForm(settingsQuery.data));
    }
  }, [settingsQuery.data]);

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
      prev ? moveByKey(prev, String(active.id), String(over.id)) ?? prev : prev,
    );
  }

  function handleItemDragEnd(groupKey: string, event: DragEndEvent): void {
    const { active, over } = event;
    if (!over || active.id === over.id) {
      return;
    }
    setForm((prev) => {
      if (!prev) {
        return prev;
      }
      const group = prev.find((candidate) => candidate.key === groupKey);
      if (!group) {
        return prev;
      }
      const items = moveByKey(group.items, String(active.id), String(over.id));
      if (!items) {
        return prev;
      }
      return prev.map((candidate) =>
        candidate.key === groupKey ? { ...candidate, items } : candidate,
      );
    });
  }

  function restoreDefaults(): void {
    setForm((prev) =>
      prev
        ? sortByDefaultOrder(prev).map((group) => ({
            ...group,
            visible: true,
            items: sortByDefaultOrder(group.items).map((item) => ({
              ...item,
              visible: true,
            })),
          }))
        : prev,
    );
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
          body: {
            groups: withNormalizedSort(form).map(({ key, sort, visible }) => ({
              key,
              sort,
              visible,
            })),
            items: form.flatMap((group) =>
              withNormalizedSort(group.items).map(({ key, sort, visible }) => ({
                key,
                sort,
                visible,
              })),
            ),
          },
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

  if (settingsQuery.isError) {
    return <p className="text-sm text-destructive">加载失败，请稍后重试</p>;
  }
  if (!form) {
    return <p className="text-sm text-muted-foreground">加载中…</p>;
  }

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
          分组与菜单项由代码目录决定，运营只配置排序与显示；拖动左侧手柄排序，菜单项只能在所属分组内移动。保存后租户重新登录或会话刷新生效。
        </p>

        <section className="rounded-lg border border-border bg-card p-4">
          <h2 className="text-sm font-medium">分组排序</h2>
          <p className="mt-1 text-xs text-muted-foreground">
            拖动分组手柄整组移动，组内菜单项随分组一起移动。
          </p>
          <div className="mt-3 space-y-2">
            <DndContext
              sensors={sensors}
              collisionDetection={closestCenter}
              onDragEnd={handleGroupDragEnd}
            >
              <SortableContext
                items={form.map((group) => group.key)}
                strategy={verticalListSortingStrategy}
              >
                {form.map((group) => (
                  <SortableGroupRow
                    key={group.key}
                    group={group}
                    onToggleVisible={(visible) => updateGroup(group.key, { visible })}
                  />
                ))}
              </SortableContext>
            </DndContext>
          </div>
        </section>

        <section className="rounded-lg border border-border bg-card p-4">
          <h2 className="text-sm font-medium">菜单项</h2>
          <p className="mt-1 text-xs text-muted-foreground">
            拖动菜单项手柄调整组内顺序；菜单项不能拖到其他分组。
          </p>
          <div className="mt-3 space-y-4">
            {form.map((group) => (
              <div key={group.key} className="space-y-2">
                <p className="text-xs font-medium text-muted-foreground">
                  {group.label}
                  {group.visible ? '' : '（分组已隐藏）'}
                </p>
                <DndContext
                  sensors={sensors}
                  collisionDetection={closestCenter}
                  onDragEnd={(event) => handleItemDragEnd(group.key, event)}
                >
                  <SortableContext
                    items={group.items.map((item) => item.key)}
                    strategy={verticalListSortingStrategy}
                  >
                    <div className="space-y-2">
                      {group.items.map((item) => (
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
              </div>
            ))}
          </div>
        </section>
      </div>
    </PageFrame>
  );
}
