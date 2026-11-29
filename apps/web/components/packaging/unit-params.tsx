'use client';

import * as React from 'react';
import {
  PACKAGING_DEFAULT_TEMPLATES,
  PACKAGING_GB_PALLET_PRESETS,
  PACKAGING_UNIT_TYPE_LABELS,
  PALLET_DECK_MAX,
  PALLET_ROLE_LABELS,
  PALLET_TEMPLATE_OPTIONS,
  palletDeckDefaults,
  palletDeckResolvedCount,
  type PackagingLoadType,
  type PalletComponentRole,
  type PalletDeckMode,
  type PalletEntryDirection,
  type TemplateConfigField,
  type TemplateDefinition,
} from '@mcc/shared';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import type { UnitDraft } from '@/lib/packaging/document';
import { resolveInnerDimensions } from '@/lib/packaging/document';

const CRATE_TEMPLATE_CODE = 'crate-g';
const SKID_TEMPLATE_CODE = 'skid-g';
const STEEL_STRAP_TEMPLATE_CODE = 'steel-strap-g';
const FRAME_TEMPLATE_CODE = 'frame-g';
const DIVIDER_TEMPLATE_CODE = 'divider-g';
const DUNNAGE_TEMPLATE_CODE = 'dunnage-g';

function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}): React.ReactElement {
  return (
    <section className="mb-4 last:mb-0">
      <div className="mb-2 flex items-center gap-2 text-wb-body font-semibold text-foreground">
        <span aria-hidden className="h-3.5 w-0.5 shrink-0 rounded-full bg-primary" />
        {title}
      </div>
      <div className="grid gap-2.5">{children}</div>
    </section>
  );
}

function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}): React.ReactElement {
  return (
    <label className="grid gap-2">
      <span className="text-wb-meta text-foreground/70">{label}</span>
      {children}
    </label>
  );
}

// 参数输入 150ms 防抖（product/包装设计.md R-包装设计-016）：
// 连续键入只在停顿后触发一次派生，避免每敲一位就重建构件与历史。
const INPUT_DEBOUNCE_MS = 150;

function NumberField({
  label,
  value,
  disabled,
  min = 1,
  max,
  onChange,
  hint,
}: {
  label: string;
  value: number;
  disabled: boolean;
  min?: number;
  max?: number;
  onChange: (value: number) => void;
  hint?: string;
}): React.ReactElement {
  const [text, setText] = React.useState(String(value));
  const focused = React.useRef(false);
  const latest = React.useRef({ value, onChange });
  latest.current = { value, onChange };

  React.useEffect(() => {
    if (!focused.current) setText(String(value));
  }, [value]);

  React.useEffect(() => {
    if (!focused.current) return;
    const timer = window.setTimeout(() => {
      const parsed = Number(text);
      if (text.trim() === '' || !Number.isFinite(parsed)) return;
      if (parsed !== latest.current.value) latest.current.onChange(parsed);
    }, INPUT_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [text]);

  const commit = (): void => {
    focused.current = false;
    const parsed = Number(text);
    if (text.trim() === '' || !Number.isFinite(parsed)) {
      setText(String(value));
      return;
    }
    setText(String(parsed));
    if (parsed !== value) onChange(parsed);
  };

  return (
    <Field label={label}>
      <Input
        type="number"
        min={min}
        max={max}
        value={text}
        onChange={(event) => setText(event.target.value)}
        onFocus={() => {
          focused.current = true;
        }}
        onBlur={commit}
        disabled={disabled}
        className="h-8 text-wb-body"
      />
      {hint ? <span className="text-wb-meta text-muted-foreground">{hint}</span> : null}
    </Field>
  );
}

function ReadonlyRow({ label, value }: { label: string; value: string }): React.ReactElement {
  return (
    <div className="flex items-center justify-between gap-2 text-wb-meta">
      <span className="text-foreground/70">{label}</span>
      <span className="truncate text-wb-body tabular-nums text-foreground">{value}</span>
    </div>
  );
}

interface UnitParamsProps {
  unit: UnitDraft;
  outerSize: { lengthMm: number; widthMm: number; heightMm: number };
  editable: boolean;
  saved: boolean;
  onUpdateUnit: (patch: Partial<UnitDraft>) => void;
  onApplyPalletDims: (patch: Partial<Pick<UnitDraft, 'lengthMm' | 'widthMm'>>) => void;
  onApplyCrateParams: (
    patch: Partial<
      Pick<
        UnitDraft,
        | 'innerLengthMm'
        | 'innerWidthMm'
        | 'innerHeightMm'
        | 'thicknessMm'
        | 'bottomThicknessMm'
        | 'baseHeightMm'
        | 'frameThicknessMm'
        | 'steelStrapCount'
        | 'runnerCount'
        | 'runnerWidthMm'
        | 'strapWidthMm'
        | 'strapWidthMode'
        | 'strapDirection'
        | 'strapTonguePitchMm'
        | 'steelCornerGuard'
        | 'steelLiftIron'
        | 'sizeBasis'
        | 'productLengthMm'
        | 'productWidthMm'
        | 'productHeightMm'
        | 'clearanceMm'
        | 'bottomBufferMm'
      >
    >,
  ) => void;
  onConfigureDeck: (deck: 'top' | 'bottom', mode: PalletDeckMode, count?: number | null) => void;
  onApplyExpakParams: (
    patch: Partial<
      Pick<
        UnitDraft,
        | 'innerLengthMm'
        | 'innerWidthMm'
        | 'innerHeightMm'
        | 'expakLidThicknessMm'
        | 'expakBaseThicknessMm'
        | 'expakSideThicknessMm'
        | 'expakEndThicknessMm'
        | 'expakTongueGroove'
        | 'expakFoldSteelEdge'
        | 'steelStrapCount'
        | 'strapWidthMm'
        | 'strapWidthMode'
        | 'strapDirection'
        | 'strapTonguePitchMm'
        | 'steelCornerGuard'
        | 'steelLiftIron'
        | 'sizeBasis'
        | 'productLengthMm'
        | 'productWidthMm'
        | 'productHeightMm'
        | 'clearanceMm'
        | 'bottomBufferMm'
      >
    >,
  ) => void;
  onApplyFrameParams: (
    patch: Partial<
      Pick<
        UnitDraft,
        | 'innerLengthMm'
        | 'innerWidthMm'
        | 'innerHeightMm'
        | 'frameThicknessMm'
        | 'bottomThicknessMm'
        | 'baseHeightMm'
        | 'runnerWidthMm'
        | 'panelThicknessMm'
        | 'panelCoverage'
        | 'hasLid'
        | 'steelStrapCount'
        | 'sizeBasis'
        | 'productLengthMm'
        | 'productWidthMm'
        | 'productHeightMm'
        | 'clearanceMm'
        | 'bottomBufferMm'
      >
    >,
  ) => void;
  onApplyDividerParams: (
    patch: Partial<
      Pick<
        UnitDraft,
        | 'innerLengthMm'
        | 'innerWidthMm'
        | 'layerHeightMm'
        | 'layerCount'
        | 'thicknessMm'
        | 'lapWidthMm'
        | 'hingeCount'
      >
    >,
  ) => void;
  onApplyDunnageParams: (
    patch: Partial<
      Pick<
        UnitDraft,
        | 'dunnageLengthMm'
        | 'dunnageWidthMm'
        | 'dunnageThicknessMm'
        | 'dunnageQuantity'
        | 'dunnageArrangement'
      >
    >,
  ) => void;
  onChangeTemplate: (templateCode: string) => void;
  onOpenParts: () => void;
}

// 右栏「参数」页（product/包装设计.md R-包装设计-006 · 参数分组 / design §9.2）：
// 承接原左栏参数，由模板 config 驱动分组与顺序；左栏只负责目录与模板选择。
export function UnitParams({
  unit,
  outerSize,
  editable,
  saved,
  onUpdateUnit,
  onApplyPalletDims,
  onApplyCrateParams,
  onApplyExpakParams,
  onConfigureDeck,
  onApplyFrameParams,
  onApplyDividerParams,
  onApplyDunnageParams,
  onChangeTemplate,
  onOpenParts,
}: UnitParamsProps): React.ReactElement {
  const templateOptions =
    unit.unitType === 'CRATE'
      ? [{ value: CRATE_TEMPLATE_CODE, label: '普通木箱 G 型' }]
      : unit.unitType === 'SKID'
        ? [{ value: SKID_TEMPLATE_CODE, label: '滑木箱 G 型' }]
        : unit.unitType === 'FRAME'
          ? [{ value: FRAME_TEMPLATE_CODE, label: '框架箱 G 型' }]
          : unit.unitType === 'DIVIDER'
            ? [{ value: DIVIDER_TEMPLATE_CODE, label: '围板 G 型' }]
            : unit.unitType === 'DUNNAGE'
              ? [{ value: DUNNAGE_TEMPLATE_CODE, label: '垫木 G 型' }]
              : unit.unitType === 'STEEL_STRAP'
                ? [{ value: STEEL_STRAP_TEMPLATE_CODE, label: '钢带箱 G 型' }]
                : unit.unitType === 'EXPAK'
                  ? PACKAGING_DEFAULT_TEMPLATES.filter(
                      (template) => template.unitType === 'EXPAK',
                    ).map((template) => ({ value: template.code, label: template.name }))
                  : PALLET_TEMPLATE_OPTIONS.map((option) => ({ value: option.value, label: option.label }));

  const deckDefaults = React.useMemo(
    () =>
      palletDeckDefaults(
        unit.templateCode as Parameters<typeof palletDeckDefaults>[0],
        unit.lengthMm,
        unit.widthMm,
      ),
    [unit.templateCode, unit.lengthMm, unit.widthMm],
  );
  const hasTopDeck = unit.parts.some((part) => part.role === 'topDeck');
  const hasBottomDeck = unit.parts.some((part) => part.role === 'bottomDeck');

  const roleTotals = React.useMemo(() => {
    const totals = new Map<PalletComponentRole, number>();
    for (const part of unit.parts) {
      totals.set(part.role, (totals.get(part.role) ?? 0) + part.quantity);
    }
    return Array.from(totals.entries());
  }, [unit.parts]);

  const templateDefinition = React.useMemo(() => {
    const code =
      unit.unitType === 'CRATE'
        ? CRATE_TEMPLATE_CODE
        : unit.unitType === 'SKID'
          ? SKID_TEMPLATE_CODE
          : unit.unitType === 'FRAME'
            ? FRAME_TEMPLATE_CODE
            : unit.unitType === 'DIVIDER'
              ? DIVIDER_TEMPLATE_CODE
              : unit.unitType === 'DUNNAGE'
                ? DUNNAGE_TEMPLATE_CODE
                : unit.unitType === 'STEEL_STRAP'
                  ? STEEL_STRAP_TEMPLATE_CODE
                  : unit.templateCode;
    const seed = PACKAGING_DEFAULT_TEMPLATES.find((template) => template.code === code);
    return (seed?.definition ?? {}) as unknown as TemplateDefinition;
  }, [unit.unitType, unit.templateCode]);

  const crateLike =
    unit.unitType === 'CRATE' ||
    unit.unitType === 'SKID' ||
    unit.unitType === 'STEEL_STRAP' ||
    unit.unitType === 'FRAME' ||
    unit.unitType === 'EXPAK';
  const sizeBasis = unit.sizeBasis === 'product' ? 'product' : 'inner';
  const innerDims = resolveInnerDimensions(unit);
  const applySizeBasis = (
    patch: Partial<
      Pick<
        UnitDraft,
        | 'sizeBasis'
        | 'productLengthMm'
        | 'productWidthMm'
        | 'productHeightMm'
        | 'clearanceMm'
        | 'bottomBufferMm'
        | 'innerLengthMm'
        | 'innerWidthMm'
        | 'innerHeightMm'
      >
    >,
  ): void => {
    if (unit.unitType === 'FRAME') onApplyFrameParams(patch);
    else if (unit.unitType === 'EXPAK') onApplyExpakParams(patch);
    else onApplyCrateParams(patch);
  };
  const switchBasis = (next: 'inner' | 'product'): void => {
    const clearance = unit.clearanceMm ?? 0;
    const bottomBuffer = unit.bottomBufferMm ?? 0;
    const current = resolveInnerDimensions(unit);
    applySizeBasis({
      sizeBasis: next,
      innerLengthMm: current.innerLengthMm,
      innerWidthMm: current.innerWidthMm,
      innerHeightMm: current.innerHeightMm,
      productLengthMm: Math.max(1, current.innerLengthMm - 2 * clearance),
      productWidthMm: Math.max(1, current.innerWidthMm - 2 * clearance),
      productHeightMm: Math.max(1, current.innerHeightMm - clearance - bottomBuffer),
    });
  };

  const configGroups = React.useMemo(() => {
    const groups = new Map<string, TemplateConfigField[]>();
    for (const field of templateDefinition.config ?? []) {
      if (field.key === 'topDeck' && !hasTopDeck) continue;
      if (field.key === 'bottomDeck' && !hasBottomDeck) continue;
      if (
        sizeBasis === 'product' &&
        ['innerLengthMm', 'innerWidthMm', 'innerHeightMm'].includes(field.key)
      ) {
        continue;
      }
      const list = groups.get(field.group) ?? [];
      list.push(field);
      groups.set(field.group, list);
    }
    return Array.from(groups.entries()).map(([title, fields]) => ({ title, fields }));
  }, [templateDefinition, hasTopDeck, hasBottomDeck, sizeBasis]);

  const crateNumericKeys = [
    'innerLengthMm',
    'innerWidthMm',
    'innerHeightMm',
    'thicknessMm',
    'bottomThicknessMm',
    'baseHeightMm',
    'frameThicknessMm',
    'steelStrapCount',
    'runnerCount',
    'runnerWidthMm',
    'strapWidthMm',
    'strapTonguePitchMm',
  ] as const;
  type CrateNumericKey = (typeof crateNumericKeys)[number];

  const frameNumericKeys = [
    'innerLengthMm',
    'innerWidthMm',
    'innerHeightMm',
    'frameThicknessMm',
    'bottomThicknessMm',
    'baseHeightMm',
    'runnerWidthMm',
    'panelThicknessMm',
    'steelStrapCount',
  ] as const;
  type FrameNumericKey = (typeof frameNumericKeys)[number];

  type ExpakNumericKey =
    | 'innerLengthMm'
    | 'innerWidthMm'
    | 'innerHeightMm'
    | 'expakLidThicknessMm'
    | 'expakBaseThicknessMm'
    | 'expakSideThicknessMm'
    | 'expakEndThicknessMm'
    | 'steelStrapCount'
    | 'strapWidthMm'
    | 'strapTonguePitchMm';

  type SteelParamPatch = {
    strapWidthMm?: number;
    strapWidthMode?: 'auto' | 'manual';
    strapDirection?: 'horizontal' | 'both';
    strapTonguePitchMm?: number;
    steelCornerGuard?: boolean;
    steelLiftIron?: boolean;
  };
  const applySteelPatch = (patch: SteelParamPatch): void => {
    if (unit.unitType === 'EXPAK') onApplyExpakParams(patch);
    else onApplyCrateParams(patch);
  };

  const dividerNumericKeys = [
    'innerLengthMm',
    'innerWidthMm',
    'layerHeightMm',
    'layerCount',
    'thicknessMm',
    'lapWidthMm',
    'hingeCount',
  ] as const;
  type DividerNumericKey = (typeof dividerNumericKeys)[number];

  const renderDeck = (
    field: TemplateConfigField,
    deck: 'top' | 'bottom',
  ): React.ReactElement => {
    const mode = deck === 'top' ? unit.topDeckMode : unit.bottomDeckMode;
    const count = deck === 'top' ? unit.topDeckCount : unit.bottomDeckCount;
    const defaultCount = deck === 'top' ? deckDefaults.top : deckDefaults.bottom;
    const tightCount = palletDeckResolvedCount(
      unit.templateCode as Parameters<typeof palletDeckResolvedCount>[0],
      unit.lengthMm,
      unit.widthMm,
      deck,
      'tight',
    );
    const label = deck === 'top' ? '上铺板' : '下铺板';
    return (
      <React.Fragment key={field.key}>
        <Field label={field.label}>
          <Select
            value={mode}
            onChange={(value) =>
              onConfigureDeck(deck, value as PalletDeckMode, count ?? defaultCount)
            }
            options={[
              { value: 'auto', label: `自动 · 均分 ${defaultCount ?? 1} 块` },
              { value: 'tight', label: `密排 · ${tightCount ?? 1} 块` },
              { value: 'manual', label: '手动数量' },
              { value: 'sheet', label: '整板 · 1 块' },
            ]}
            disabled={!editable}
            ariaLabel={`${label}模式`}
            className="h-8 text-wb-body"
          />
        </Field>
        {mode === 'manual' ? (
          <NumberField
            label={`${label}数量`}
            value={count ?? defaultCount ?? 1}
            max={PALLET_DECK_MAX}
            disabled={!editable}
            onChange={(value) => onConfigureDeck(deck, 'manual', value)}
            hint={`手动上限 ${PALLET_DECK_MAX} 块；超出按 ${PALLET_DECK_MAX} 块计算。`}
          />
        ) : null}
      </React.Fragment>
    );
  };

  const renderConfigField = (field: TemplateConfigField): React.ReactElement | null => {
    if (unit.unitType === 'DUNNAGE') {
      const dunnageKey =
        field.key === 'lengthMm'
          ? 'dunnageLengthMm'
          : field.key === 'widthMm'
            ? 'dunnageWidthMm'
            : field.key === 'thicknessMm'
              ? 'dunnageThicknessMm'
              : field.key === 'quantity'
                ? 'dunnageQuantity'
                : null;
      if (dunnageKey) {
        return (
          <NumberField
            key={field.key}
            label={field.label}
            value={unit[dunnageKey]}
            min={field.min}
            max={field.max}
            disabled={!editable}
            onChange={(value) => onApplyDunnageParams({ [dunnageKey]: value })}
            hint={field.help}
          />
        );
      }
      if (field.key === 'arrangement') {
        return (
          <Field key={field.key} label={field.label}>
            <Select
              value={unit.dunnageArrangement}
              onChange={(value) =>
                onApplyDunnageParams({
                  dunnageArrangement: value === 'cross' ? 'cross' : 'parallel',
                })
              }
              options={
                field.options ?? [
                  { value: 'parallel', label: '平行' },
                  { value: 'cross', label: '交叉' },
                ]
              }
              disabled={!editable}
              ariaLabel={field.label}
              className="h-8 text-wb-body"
            />
          </Field>
        );
      }
    }
    if (field.key === 'gbSize') {
      const currentPreset =
        PACKAGING_GB_PALLET_PRESETS.find(
          (preset) => preset.lengthMm === unit.lengthMm && preset.widthMm === unit.widthMm,
        )?.value ?? '';
      return (
        <Field key={field.key} label={field.label}>
          <Select
            value={currentPreset}
            onChange={(value) => {
              const preset = PACKAGING_GB_PALLET_PRESETS.find((item) => item.value === value);
              if (preset) {
                onApplyPalletDims({ lengthMm: preset.lengthMm, widthMm: preset.widthMm });
              }
            }}
            options={field.options ?? [{ value: '', label: '自定义' }]}
            disabled={!editable}
            ariaLabel={field.label}
            className="h-8 text-wb-body"
          />
        </Field>
      );
    }
    if (field.key === 'lengthMm' || field.key === 'widthMm') {
      return (
        <NumberField
          key={field.key}
          label={field.label}
          value={field.key === 'lengthMm' ? unit.lengthMm : unit.widthMm}
          min={field.min}
          max={field.max}
          disabled={!editable}
          onChange={(value) => onApplyPalletDims({ [field.key]: value })}
        />
      );
    }
    if (field.key === 'entryDirection') {
      return (
        <Field key={field.key} label={field.label}>
          <Select
            value={unit.entryDirection}
            onChange={(value) =>
              onUpdateUnit({ entryDirection: value as PalletEntryDirection })
            }
            options={
              field.options ?? [
                { value: '4', label: '四向进叉' },
                { value: '2', label: '两向进叉' },
              ]
            }
            disabled={!editable}
            ariaLabel={field.label}
            className="h-8 text-wb-body"
          />
        </Field>
      );
    }
    if (field.key === 'strapWidthMode') {
      return (
        <Field key={field.key} label={field.label}>
          <Select
            value={unit.strapWidthMode === 'auto' ? 'auto' : 'manual'}
            onChange={(value) =>
              applySteelPatch({ strapWidthMode: value === 'auto' ? 'auto' : 'manual' })
            }
            options={
              field.options ?? [
                { value: 'auto', label: '自动（≥1200 取 42，否则 36）' },
                { value: 'manual', label: '手动' },
              ]
            }
            disabled={!editable}
            ariaLabel={field.label}
            className="h-8 text-wb-body"
          />
        </Field>
      );
    }
    if (field.key === 'steelCornerGuard') {
      return (
        <Field key={field.key} label={field.label}>
          <Select
            value={unit.steelCornerGuard !== false ? '1' : '0'}
            onChange={(value) => applySteelPatch({ steelCornerGuard: value !== '0' })}
            options={
              field.options ?? [
                { value: '1', label: '有（8 件）' },
                { value: '0', label: '无' },
              ]
            }
            disabled={!editable}
            ariaLabel={field.label}
            className="h-8 text-wb-body"
          />
        </Field>
      );
    }
    if (field.key === 'steelLiftIron') {
      return (
        <Field key={field.key} label={field.label}>
          <Select
            value={unit.steelLiftIron !== false ? '1' : '0'}
            onChange={(value) => applySteelPatch({ steelLiftIron: value !== '0' })}
            options={
              field.options ?? [
                { value: '1', label: '有（4 件）' },
                { value: '0', label: '无' },
              ]
            }
            disabled={!editable}
            ariaLabel={field.label}
            className="h-8 text-wb-body"
          />
        </Field>
      );
    }
    if (field.key === 'tongueGroove') {
      return (
        <Field key={field.key} label={field.label}>
          <Select
            value={unit.expakTongueGroove !== false ? '1' : '0'}
            onChange={(value) => onApplyExpakParams({ expakTongueGroove: value !== '0' })}
            options={
              field.options ?? [
                { value: '1', label: '有' },
                { value: '0', label: '无' },
              ]
            }
            disabled={!editable}
            ariaLabel={field.label}
            className="h-8 text-wb-body"
          />
        </Field>
      );
    }
    if (field.key === 'foldSteelEdge') {
      return (
        <Field key={field.key} label={field.label}>
          <Select
            value={unit.expakFoldSteelEdge !== false ? '1' : '0'}
            onChange={(value) => onApplyExpakParams({ expakFoldSteelEdge: value !== '0' })}
            options={
              field.options ?? [
                { value: '1', label: '有（钢带兼铰链）' },
                { value: '0', label: '无' },
              ]
            }
            disabled={!editable}
            ariaLabel={field.label}
            className="h-8 text-wb-body"
          />
        </Field>
      );
    }
    if (field.key === 'strapDirection') {
      return (
        <Field key={field.key} label={field.label}>
          <Select
            value={unit.strapDirection}
            onChange={(value) =>
              applySteelPatch({ strapDirection: value === 'both' ? 'both' : 'horizontal' })
            }
            options={
              field.options ?? [
                { value: 'horizontal', label: '横向' },
                { value: 'both', label: '纵横' },
              ]
            }
            disabled={!editable}
            ariaLabel={field.label}
            className="h-8 text-wb-body"
          />
        </Field>
      );
    }
    if (field.key === 'panelCoverage') {
      return (
        <Field key={field.key} label={field.label}>
          <Select
            value={unit.panelCoverage}
            onChange={(value) =>
              onApplyFrameParams({
                panelCoverage:
                  value === 'sides' || value === 'full' ? value : 'none',
              })
            }
            options={
              field.options ?? [
                { value: 'none', label: '无' },
                { value: 'sides', label: '侧端' },
                { value: 'full', label: '全包' },
              ]
            }
            disabled={!editable}
            ariaLabel={field.label}
            className="h-8 text-wb-body"
          />
        </Field>
      );
    }
    if (field.key === 'hasLid') {
      return (
        <Field key={field.key} label={field.label}>
          <Select
            value={unit.hasLid ? '1' : '0'}
            onChange={(value) => onApplyFrameParams({ hasLid: value !== '0' })}
            options={
              field.options ?? [
                { value: '1', label: '有' },
                { value: '0', label: '无' },
              ]
            }
            disabled={!editable}
            ariaLabel={field.label}
            className="h-8 text-wb-body"
          />
        </Field>
      );
    }
    if (field.key === 'topDeck' || field.key === 'bottomDeck') {
      return renderDeck(field, field.key === 'topDeck' ? 'top' : 'bottom');
    }
    if (unit.unitType === 'DIVIDER' && dividerNumericKeys.includes(field.key as DividerNumericKey)) {
      const key = field.key as DividerNumericKey;
      return (
        <NumberField
          key={field.key}
          label={field.label}
          value={unit[key]}
          min={field.min}
          max={field.max}
          disabled={!editable}
          onChange={(value) => onApplyDividerParams({ [key]: value })}
          hint={field.help}
        />
      );
    }
    if (unit.unitType === 'FRAME' && frameNumericKeys.includes(field.key as FrameNumericKey)) {
      const key = field.key as FrameNumericKey;
      return (
        <NumberField
          key={field.key}
          label={field.label}
          value={unit[key]}
          min={field.min}
          max={field.max}
          disabled={!editable}
          onChange={(value) => onApplyFrameParams({ [key]: value })}
          hint={field.help}
        />
      );
    }
    if (unit.unitType === 'EXPAK') {
      const expakFieldKeys: Record<string, ExpakNumericKey> = {
        innerLengthMm: 'innerLengthMm',
        innerWidthMm: 'innerWidthMm',
        innerHeightMm: 'innerHeightMm',
        lidThicknessMm: 'expakLidThicknessMm',
        baseThicknessMm: 'expakBaseThicknessMm',
        sideThicknessMm: 'expakSideThicknessMm',
        endThicknessMm: 'expakEndThicknessMm',
        steelStrapCount: 'steelStrapCount',
        strapWidthMm: 'strapWidthMm',
        strapTonguePitchMm: 'strapTonguePitchMm',
      };
      const key = expakFieldKeys[field.key];
      if (key) {
        const fallback =
          key === 'steelStrapCount'
            ? 4
            : key === 'strapTonguePitchMm'
              ? 150
              : key === 'strapWidthMm'
                ? 30
                : key.startsWith('expak')
                  ? 12
                  : 1200;
        return (
          <NumberField
            key={field.key}
            label={field.label}
            value={unit[key] ?? fallback}
            min={field.min}
            max={field.max}
            disabled={!editable}
            onChange={(value) => onApplyExpakParams({ [key]: value })}
            hint={field.help}
          />
        );
      }
    }
    if (crateNumericKeys.includes(field.key as CrateNumericKey)) {
      const key = field.key as CrateNumericKey;
      return (
        <NumberField
          key={field.key}
          label={field.label}
          value={unit[key] ?? (key === 'strapTonguePitchMm' ? 150 : 0)}
          min={field.min}
          max={field.max}
          disabled={!editable}
          onChange={(value) => onApplyCrateParams({ [key]: value })}
          hint={field.help}
        />
      );
    }
    return null;
  };

  return (
    <>
      <Section title="基本参数">
        <ReadonlyRow label="单元类型" value={PACKAGING_UNIT_TYPE_LABELS[unit.unitType]} />
        <Field label="结构模板">
          <Select
            value={unit.templateCode}
            onChange={onChangeTemplate}
            options={templateOptions}
            disabled={!editable}
            ariaLabel="结构模板"
            className="h-8 text-wb-body"
          />
        </Field>
        {!editable ? (
          <p className="text-wb-meta text-muted-foreground">当前角色只读，不能更换结构模板。</p>
        ) : saved ? (
          <p className="text-wb-meta text-muted-foreground">
            更换模板会重新生成构件，手动修改过的构件将丢失。
          </p>
        ) : null}
        <NumberField
          label="制作数量（件）"
          value={unit.productionQuantity ?? 1}
          min={1}
          disabled={!editable}
          onChange={(value) => onUpdateUnit({ productionQuantity: Math.max(1, Math.round(value)) })}
          hint="只放大 BOM / 报告 / 项目合计，不改变单件几何。"
        />
      </Section>

      {crateLike ? (
        <Section title="尺寸口径">
          <Field label="尺寸口径">
            <Select
              value={sizeBasis}
              onChange={(value) => switchBasis(value as 'inner' | 'product')}
              options={[
                { value: 'inner', label: '内尺寸（默认）' },
                { value: 'product', label: '产品净尺寸' },
              ]}
              disabled={!editable}
              ariaLabel="尺寸口径"
              className="h-8 text-wb-body"
            />
          </Field>
          {sizeBasis === 'product' ? (
            <>
              <div className="grid grid-cols-3 gap-2">
                <NumberField
                  label="产品长（mm）"
                  value={unit.productLengthMm ?? innerDims.innerLengthMm}
                  min={1}
                  disabled={!editable}
                  onChange={(value) => applySizeBasis({ productLengthMm: value })}
                />
                <NumberField
                  label="产品宽（mm）"
                  value={unit.productWidthMm ?? innerDims.innerWidthMm}
                  min={1}
                  disabled={!editable}
                  onChange={(value) => applySizeBasis({ productWidthMm: value })}
                />
                <NumberField
                  label="产品高（mm）"
                  value={unit.productHeightMm ?? innerDims.innerHeightMm}
                  min={1}
                  disabled={!editable}
                  onChange={(value) => applySizeBasis({ productHeightMm: value })}
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <NumberField
                  label="四周间隙（mm）"
                  value={unit.clearanceMm ?? 0}
                  min={0}
                  disabled={!editable}
                  onChange={(value) => applySizeBasis({ clearanceMm: Math.max(0, value) })}
                />
                <NumberField
                  label="底部缓冲（mm）"
                  value={unit.bottomBufferMm ?? 0}
                  min={0}
                  disabled={!editable}
                  onChange={(value) => applySizeBasis({ bottomBufferMm: Math.max(0, value) })}
                />
              </div>
              <ReadonlyRow
                label="推导内尺寸（只读）"
                value={`${innerDims.innerLengthMm} × ${innerDims.innerWidthMm} × ${innerDims.innerHeightMm} mm`}
              />
              <p className="text-wb-meta text-muted-foreground">
                内长 / 内宽 = 产品长 / 宽 + 2 × 四周间隙；内高 = 产品高 + 四周间隙 + 底部缓冲。
              </p>
            </>
          ) : (
            <p className="text-wb-meta text-muted-foreground">
              直接填写内尺寸；外尺寸由板厚、框架与底部支承派生。
            </p>
          )}
        </Section>
      ) : null}

      {configGroups.map((group) => (
        <Section key={group.title} title={group.title}>
          {group.fields.map((field) => renderConfigField(field))}
        </Section>
      ))}

      <Section title="派生结果">
        <ReadonlyRow
          label={unit.unitType === 'PALLET' ? '外形尺寸（只读）' : '外尺寸（只读）'}
          value={`${outerSize.lengthMm} × ${outerSize.widthMm} × ${outerSize.heightMm} mm`}
        />
        {unit.unitType === 'PALLET' ? (
          <ReadonlyRow label="外形高度（只读）" value={`${outerSize.heightMm} mm`} />
        ) : unit.unitType === 'EXPAK' ? (
          <p className="text-wb-meta text-muted-foreground">
            外长 = 内长 + 2 × 端板厚；外宽 = 内宽 + 2 × 侧板厚；外高 = 内高 + 盖板厚 + 底板厚。
          </p>
        ) : unit.unitType === 'FRAME' ? (
          <p className="text-wb-meta text-muted-foreground">
            外长 / 外宽 = 内尺寸 + 2 × 框架厚度 +（有面板时 2 × 面板厚）；外高 = 滑木高度 + 底板厚 +
            内高 + 框架厚度 +（有盖板时 面板厚）。
          </p>
        ) : unit.unitType === 'DIVIDER' ? (
          <p className="text-wb-meta text-muted-foreground">
            外长 / 外宽 = 内尺寸 + 2 × 板厚；外高 = 单层高度 × 层数。
          </p>
        ) : unit.unitType === 'DUNNAGE' ? (
          <p className="text-wb-meta text-muted-foreground">
            平行：外形 = 长度 ×（数量 × 宽度）× 厚度；交叉：外形 = 长度 × 宽度 ×（2 × 厚度）。
          </p>
        ) : (
          <p className="text-wb-meta text-muted-foreground">
            外长 / 外宽 = 内尺寸 + 2 ×（面板厚 + 框架厚度）；外高 = 内高 + 底板 + 盖板 + 底部支承。
          </p>
        )}
      </Section>

      <Section title="载荷">
        <NumberField
          label="目标载荷（kg）"
          value={unit.targetLoadKg ?? 0}
          min={0}
          disabled={!editable}
          onChange={(value) => onUpdateUnit({ targetLoadKg: value > 0 ? value : null })}
        />
        <Field label="载荷形式">
          <Select
            value={unit.loadType}
            onChange={(value) => onUpdateUnit({ loadType: value as PackagingLoadType })}
            options={[
              { value: 'uniform', label: '均布' },
              { value: 'concentrated', label: '集中' },
            ]}
            disabled={!editable}
            ariaLabel="载荷形式"
            className="h-8 text-wb-body"
          />
        </Field>
        <p className="text-wb-meta text-muted-foreground">
          载重参与筛查级构件推导，不做强度校核。
        </p>
      </Section>

      <Section title="构件概览">
        <div>
          {roleTotals.length === 0 ? (
            <p className="py-1 text-wb-meta text-muted-foreground">暂无构件</p>
          ) : (
            roleTotals.map(([role, count]) => (
              <div
                key={role}
                className="flex items-center justify-between gap-2 border-b border-border/60 py-1.5 text-wb-meta last:border-b-0"
              >
                <span className="truncate">{PALLET_ROLE_LABELS[role] ?? role}</span>
                <span className="text-wb-meta text-muted-foreground">×{count}</span>
              </div>
            ))
          )}
        </div>
        <button
          type="button"
          onClick={onOpenParts}
          className="justify-self-start text-wb-meta font-medium text-primary hover:underline"
        >
          在「构件」中编辑 →
        </button>
      </Section>
    </>
  );
}
