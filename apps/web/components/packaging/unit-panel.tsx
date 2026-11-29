'use client';

import * as React from 'react';
import { ChevronsRightIcon } from 'lucide-react';
import {
  PACKAGING_DEFAULT_TEMPLATES,
  PACKAGING_UNIT_TYPE_LABELS,
  PALLET_TEMPLATE_OPTIONS,
  type PackagingUnitType,
  type PalletGeometry,
} from '@mcc/shared';
import { cn } from '@/lib/utils';
import {
  createCrateDraft,
  createDividerDraft,
  createDunnageDraft,
  createExpakDraft,
  createFrameDraft,
  createPalletDraft,
  createSkidDraft,
  createSteelStrapDraft,
  type UnitDraft,
} from '@/lib/packaging/document';
import { buildGeometryForUnit } from '@/lib/packaging/geometry';
import { DrawingView2D } from './drawing-view-2d';
import { PanelHandle } from './panel-handle';

interface UnitPanelProps {
  unit: UnitDraft;
  editable: boolean;
  saved: boolean;
  started: boolean;
  collapsed: boolean;
  onToggleCollapsed: () => void;
  onSelectCatalog: (unitType: PackagingUnitType, templateCode: string) => void;
}

interface CatalogItem {
  templateCode: string;
  label: string;
  meta: string;
  geometry: PalletGeometry;
}

interface CatalogGroup {
  unitType: PackagingUnitType;
  label: string;
  items: CatalogItem[];
}

const PANEL_WIDTH = 320;
const COLLAPSED_WIDTH = 48;
// 列表缩略图固定 4:3 取景；常量引用保证 memo 化的缩略图不会因新对象重建。
const THUMB_VIEW_BOX = { x: 0, y: 0, width: 1000, height: 750 };

const CATALOG_ORDER: PackagingUnitType[] = [
  'PALLET',
  'CRATE',
  'SKID',
  'FRAME',
  'DIVIDER',
  'DUNNAGE',
  'STEEL_STRAP',
  'EXPAK',
];

// 非托盘类型当前各只有一个系统模板，规格取模板默认尺寸（与参数页默认值一致）。
const DEFAULT_META: Partial<Record<PackagingUnitType, string>> = {
  CRATE: '内 1200×800×900',
  SKID: '内 1200×800×900',
  FRAME: '内 1200×800×900',
  DIVIDER: '内 1200×800',
  DUNNAGE: '1200×90×90',
  STEEL_STRAP: '内 1200×800×900',
  EXPAK: '内 1200×800×900',
};

const CREATORS: Record<PackagingUnitType, (templateCode: string) => UnitDraft> = {
  PALLET: (templateCode) => createPalletDraft(templateCode),
  CRATE: () => createCrateDraft(),
  SKID: () => createSkidDraft(),
  FRAME: () => createFrameDraft(),
  DIVIDER: () => createDividerDraft(),
  DUNNAGE: () => createDunnageDraft(),
  STEEL_STRAP: () => createSteelStrapDraft(),
  EXPAK: (templateCode) => createExpakDraft(templateCode),
};

const metaOf = (unitType: PackagingUnitType, templateCode: string): string => {
  if (unitType === 'PALLET') {
    const option = PALLET_TEMPLATE_OPTIONS.find((item) => item.value === templateCode);
    return option ? `${option.defaultLengthMm}×${option.defaultWidthMm}` : '';
  }
  return DEFAULT_META[unitType] ?? '';
};

const buildCatalog = (): CatalogGroup[] =>
  CATALOG_ORDER.map((unitType) => ({
    unitType,
    label: PACKAGING_UNIT_TYPE_LABELS[unitType],
    items: PACKAGING_DEFAULT_TEMPLATES.filter(
      (template) => template.unitType === unitType && template.code !== 'custom',
    ).map((template) => ({
      templateCode: template.code,
      label: template.name,
      meta: metaOf(unitType, template.code),
      geometry: buildGeometryForUnit(CREATORS[unitType](template.code)),
    })),
  }));

// 目录几何只依赖系统模板常量：首次展开时构建一次，之后跨展开 / 收起复用。
let catalogCache: CatalogGroup[] | null = null;
const getCatalog = (): CatalogGroup[] => {
  if (!catalogCache) catalogCache = buildCatalog();
  return catalogCache;
};

interface TemplateRowProps {
  groupLabel: string;
  unitType: PackagingUnitType;
  item: CatalogItem;
  current: boolean;
  locked: boolean;
  onSelect: (unitType: PackagingUnitType, templateCode: string) => void;
}

const TemplateRow = React.memo(function TemplateRow({
  groupLabel,
  unitType,
  item,
  current,
  locked,
  onSelect,
}: TemplateRowProps): React.ReactElement {
  return (
    <button
      type="button"
      aria-label={`${groupLabel} · ${item.label}`}
      aria-pressed={current}
      disabled={locked}
      onClick={() => onSelect(unitType, item.templateCode)}
      className={cn(
        'flex w-full items-center gap-2.5 rounded-md border border-transparent px-1.5 py-1 text-left transition-colors',
        current ? 'border-primary/40 bg-primary/5' : 'hover:bg-muted/60',
        locked ? 'cursor-not-allowed opacity-50 hover:bg-transparent' : '',
      )}
    >
      <span className="relative h-[54px] w-[72px] shrink-0 overflow-hidden rounded border border-border bg-muted/20">
        <DrawingView2D
          geometry={item.geometry}
          view="iso"
          selectedIndex={-1}
          mini
          decorative
          viewBox={THUMB_VIEW_BOX}
        />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-wb-body font-medium">{item.label}</span>
        <span className="block truncate text-wb-meta text-muted-foreground">{item.meta}</span>
      </span>
      {current ? (
        <span className="shrink-0 rounded bg-primary/10 px-1 py-0.5 text-wb-meta font-medium text-primary">
          当前
        </span>
      ) : null}
    </button>
  );
});

// 左栏（product/包装设计.md R-包装设计-006 · 目录 / design/包装设计.md §9.2）：
// 类型小节标题 + 单列模板行（左缩略图、右模板名 / 默认规格）；选行即当前单元，
// 参数统一在右栏「参数」页；不提供增删 / 复制 / 排序。
export function UnitPanel({
  unit,
  editable,
  saved,
  started,
  collapsed,
  onToggleCollapsed,
  onSelectCatalog,
}: UnitPanelProps): React.ReactElement {
  // 收起态不构建目录；首次展开才生成缩略图几何，之后走模块级缓存。
  const catalog = React.useMemo(() => (collapsed ? null : getCatalog()), [collapsed]);
  const selectRef = React.useRef(onSelectCatalog);
  React.useEffect(() => {
    selectRef.current = onSelectCatalog;
  });
  const handleSelect = React.useCallback((unitType: PackagingUnitType, templateCode: string) => {
    selectRef.current(unitType, templateCode);
  }, []);

  return (
    <aside
      aria-label="单元面板"
      className="relative flex min-h-0 shrink-0 flex-col overflow-hidden border-r border-border bg-background"
      style={{ width: collapsed ? COLLAPSED_WIDTH : PANEL_WIDTH }}
    >
      {collapsed ? (
        <button
          type="button"
          onClick={onToggleCollapsed}
          aria-label="展开目录，选择结构类型"
          aria-expanded={false}
          title="展开目录，选择结构类型"
          className="flex h-full w-full flex-col items-center gap-3 pt-3 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          <ChevronsRightIcon className="size-3.5" />
          <span className="[writing-mode:vertical-rl] text-wb-meta tracking-[0.2em]">选择结构</span>
        </button>
      ) : (
        <>
          <div className="flex h-full min-h-0 flex-col">
            <div className="flex h-[52px] shrink-0 items-center gap-2 border-b border-border px-3">
              <span className="text-wb-body font-semibold">结构目录</span>
            </div>

            <div className="scroll-area min-h-0 flex-1 overflow-y-auto px-2.5 py-3">
              <div className="grid gap-3">
                {catalog?.map((group) => (
                  <section key={group.unitType} aria-label={group.label}>
                    <div className="mb-1 px-1.5 text-wb-body font-semibold">{group.label}</div>
                    <div className="grid gap-0.5">
                      {group.items.map((item) => {
                        const current =
                          started &&
                          unit.unitType === group.unitType &&
                          unit.templateCode === item.templateCode;
                        const locked =
                          !editable || (started && saved && group.unitType !== unit.unitType);
                        return (
                          <TemplateRow
                            key={item.templateCode}
                            groupLabel={group.label}
                            unitType={group.unitType}
                            item={item}
                            current={current}
                            locked={locked}
                            onSelect={handleSelect}
                          />
                        );
                      })}
                    </div>
                  </section>
                ))}
              </div>
            </div>
          </div>
          <PanelHandle side="left" label="收起左栏" onClick={onToggleCollapsed} />
        </>
      )}
    </aside>
  );
}
