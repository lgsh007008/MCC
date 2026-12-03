'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronDownIcon, CircleCheckIcon, Redo2Icon, SaveIcon, Undo2Icon } from 'lucide-react';
import {
  bomToCsv,
  buildCuttingPlan,
  buildUnitDrawingSheets,
  calcPalletBom,
  calcSteelHardwareBom,
  cuttingPlanToCsv,
  cuttingPlanToDxf,
  deriveCrateOuter,
  deriveCrateParts,
  deriveExpakOuter,
  deriveExpakParts,
  deriveDividerParts,
  deriveDunnageParts,
  deriveFrameParts,
  drawingToDxf,
  drawingToSvg,
  drawingToViewSvg,
  evaluatePackagingConclusion,
  hasPalletErrors,
  palletTemplateComponents,
  resolvePartSources,
  resolveSteelBandWidth,
  type ApiSchemas,
  type DrawingViewKind,
  type PackagingConclusion,
  type PalletComponentInput,
  type PalletComponentRole,
  type PalletMaterialLike,
  type PalletTemplateType,
} from '@mcc/shared';
import { useCan } from '@/components/auth/permission-context';
import { Button, buttonVariants } from '@/components/ui/button';
import { useConfirm } from '@/components/ui/confirm-dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { api } from '@/lib/api';
import { apiErrorMessage, networkErrorMessage } from '@/lib/api-error';
import { currentUserId, currentUsername } from '@/lib/auth/session';
import { cn } from '@/lib/utils';
import { randomUuid } from '@/lib/uuid';
import {
  createHistory,
  createNewDocument,
  crateParamsOf,
  dividerParamsOf,
  documentSignature,
  dunnageParamsOf,
  draftStorageKey,
  expakParamsOf,
  frameParamsOf,
  fromProjectDto,
  historyReducer,
  isProjectEditable,
  parseDraft,
  productionQuantityOf,
  projectPayload,
  serializeDraft,
  validateUnit,
  type DocumentAction,
  type PackagingDraft,
  type ProjectState,
  type UnitDraft,
} from '@/lib/packaging/document';
import { buildGeometryForUnit } from '@/lib/packaging/geometry';
import { fitViewBox, panViewBox, zoomViewBox, type ViewBox } from '@/lib/packaging/viewport';
import { CanvasToolbar, type CanvasDensity, type CanvasView } from './canvas-toolbar';
import { DrawingView2D, type PalletDrawingView } from './drawing-view-2d';
import { Inspector, type InspectorTab } from './inspector';
import { MaterialLegend } from './material-legend';
import { SaveSchemeDialog } from './save-scheme-dialog';
import { SheetView } from './sheet-view';
import { StartShowcase } from './start-showcase';
import { ToolRail } from './tool-rail';
import { UnitPanel } from './unit-panel';
import { Viewer3D, type Viewer3DHandle } from './viewer-3d';
import { WorkbenchShell } from './workbench-shell';

type PackagingProjectDto = ApiSchemas['PackagingProjectDto'];
type PackagingMaterialDto = ApiSchemas['PackagingMaterialDto'];

interface PackagingEditorProps {
  initial?: PackagingProjectDto;
}

const DEFAULT_RIGHT_WIDTH = 560;
// 切换材料后暂时隐藏选中高亮，留出观察材料效果的时间（design/包装设计.md §4.2 / §4.4）。
const MATERIAL_PREVIEW_SUPPRESS_MS = 1600;
const WIDE_DETAIL_TABS: InspectorTab[] = ['part', 'bom', 'cutting'];

// 宽表页签的自动宽屏宽度：min(760, 视口 × 0.55)，上限 960。
const wideRightWidth = (): number =>
  typeof window === 'undefined'
    ? 760
    : Math.round(Math.min(960, Math.max(560, Math.min(760, window.innerWidth * 0.55))));

const toMaterials = (items: PackagingMaterialDto[] | undefined): PalletMaterialLike[] =>
  (items ?? []).map((item) => ({
    code: item.code,
    name: item.name,
    densityKgM3: item.densityKgM3,
    pricePerM3: Number(item.unitPrice),
    wastePct: item.wastePct,
    fumigation: item.fumigation,
    color: item.color,
  }));

const isTypingTarget = (target: EventTarget | null): boolean => {
  const element = target as HTMLElement | null;
  return Boolean(
    element &&
      (element.tagName === 'INPUT' ||
        element.tagName === 'TEXTAREA' ||
        element.tagName === 'SELECT' ||
        element.isContentEditable),
  );
};

// 画布公共框（design/包装设计.md §9.2）：2D / 3D / 图纸 / 分屏共用同一层边框与圆角，
// 各视图只负责内部内容，不再各自套卡片；外层统一留 12px 画布内边距。
function ViewportFrame({ children }: { children: React.ReactNode }): React.ReactElement {
  return (
    <div className="h-full min-h-[200px] p-3">
      <div
        data-testid="viewport-frame"
        className="relative h-full min-h-[200px] w-full overflow-hidden rounded-lg border border-border bg-card"
      >
        {children}
      </div>
    </div>
  );
}

export function PackagingEditor({ initial }: PackagingEditorProps): React.ReactElement {
  const canManage = useCan('packaging:manage');
  const confirm = useConfirm();
  const router = useRouter();
  const queryClient = useQueryClient();
  const isNew = !initial;
  // 已落库（含草稿）：用于“草稿可换模板 / 保存后固定类型”的提示与类型锁定。
  const saved = Boolean(initial);
  // 新建工作台先进入引导态：未选结构前禁用设计相关操作。
  const [started, setStarted] = React.useState(!isNew);

  const [history, dispatchHistory] = React.useReducer(
    historyReducer,
    undefined,
    () => createHistory(initial ? fromProjectDto(initial) : createNewDocument(currentUserId() ?? '')),
  );
  const document = history.present;
  const [baseline, setBaseline] = React.useState(() => documentSignature(history.present));
  const dirty = documentSignature(document) !== baseline;
  const canUndo = history.past.length > 0;
  const canRedo = history.future.length > 0;

  const editable = isProjectEditable(canManage);
  const [selectedPart, setSelectedPart] = React.useState(-1);
  const [suppressSelection, setSuppressSelection] = React.useState(false);
  const selectionSuppressTimer = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  React.useEffect(
    () => () => {
      if (selectionSuppressTimer.current) {
        clearTimeout(selectionSuppressTimer.current);
        selectionSuppressTimer.current = null;
      }
    },
    [],
  );
  const [view, setView] = React.useState<CanvasView>('three');
  const [last2D, setLast2D] = React.useState<PalletDrawingView>('three');
  const [viewBox, setViewBox] = React.useState<ViewBox>(fitViewBox);
  const [explode, setExplode] = React.useState(0);
  // 工作台 1:1：左栏只做单元目录（类型 → 模板），参数统一在右栏。
  const [leftCollapsed, setLeftCollapsed] = React.useState(false);
  const [rightOpen, setRightOpen] = React.useState(false);
  const [rightWidth, setRightWidth] = React.useState(DEFAULT_RIGHT_WIDTH);
  const [rightTab, setRightTab] = React.useState<InspectorTab>('project');
  const wideRestoreRef = React.useRef<{ width: number; leftCollapsed: boolean } | null>(null);
  const wideManualRef = React.useRef(false);
  const [saving, setSaving] = React.useState(false);
  const [saveDialogOpen, setSaveDialogOpen] = React.useState(false);
  const [saveError, setSaveError] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [message, setMessage] = React.useState<string | null>(null);
  const [messageLeaving, setMessageLeaving] = React.useState(false);
  const [reset3DToken, setReset3DToken] = React.useState(0);
  const [draftCandidate, setDraftCandidate] = React.useState<PackagingDraft | null>(null);
  const [draftReady, setDraftReady] = React.useState(false);
  const idempotencyKey = React.useRef<string | null>(null);
  const panRef = React.useRef<{
    x: number;
    y: number;
    width: number;
    height: number;
    viewBox: ViewBox;
  } | null>(null);

  const unit = document.units[0]!;
  const components = unit.parts;
  const unitTypeLabel =
    unit.unitType === 'PALLET'
      ? '托盘'
      : unit.unitType === 'SKID'
        ? '滑木箱'
        : unit.unitType === 'FRAME'
          ? '框架箱'
          : unit.unitType === 'DIVIDER'
            ? '围板'
            : unit.unitType === 'DUNNAGE'
              ? '垫木'
              : unit.unitType === 'STEEL_STRAP'
                ? '钢带箱'
                : unit.unitType === 'EXPAK'
                  ? 'ExPak 箱'
                  : '木箱';
  const derivedParts = React.useMemo(
    () =>
      unit.unitType === 'DUNNAGE'
        ? deriveDunnageParts(dunnageParamsOf(unit))
        : unit.unitType === 'DIVIDER'
          ? deriveDividerParts(dividerParamsOf(unit))
          : unit.unitType === 'FRAME'
            ? deriveFrameParts(frameParamsOf(unit))
            : unit.unitType === 'EXPAK'
              ? deriveExpakParts(expakParamsOf(unit))
              : unit.unitType !== 'PALLET'
                ? deriveCrateParts(crateParamsOf(unit))
                : palletTemplateComponents(
                    unit.templateCode as PalletTemplateType,
                    unit.lengthMm,
                    unit.widthMm,
                  ),
    [unit],
  );
  const manualDeckRoles = React.useMemo(() => {
    const roles: PalletComponentRole[] = [];
    if (unit.topDeckMode === 'manual') roles.push('topDeck');
    if (unit.bottomDeckMode === 'manual') roles.push('bottomDeck');
    return roles;
  }, [unit.topDeckMode, unit.bottomDeckMode]);
  const partSources = React.useMemo(
    () => resolvePartSources(derivedParts, components, manualDeckRoles),
    [derivedParts, components, manualDeckRoles],
  );

  const [tabId] = React.useState(() => {
    if (typeof window === 'undefined') return 'server';
    const storageKey = 'mcc:packaging:new-tab-id';
    const existing = window.sessionStorage.getItem(storageKey);
    if (existing) return existing;
    const next = randomUuid();
    window.sessionStorage.setItem(storageKey, next);
    return next;
  });
  const username = currentUsername();
  const storageKey = draftStorageKey(username, initial?.id ?? null, tabId);

  const materialsQuery = useQuery({
    queryKey: ['packaging-materials'],
    queryFn: async (): Promise<PackagingMaterialDto[]> => {
      const { data, response } = await api.GET('/api/v1/packaging/materials');
      if (!response.ok || !data) {
        throw new Error('材料目录加载失败');
      }
      return data;
    },
  });
  const materials = React.useMemo(() => toMaterials(materialsQuery.data), [materialsQuery.data]);
  const legendMaterials = React.useMemo(() => {
    const codes = new Set(components.map((component) => component.materialCode));
    return materials.filter((material) => codes.has(material.code));
  }, [components, materials]);

  const geometry = React.useMemo(() => buildGeometryForUnit(unit), [unit]);

  const steelSource = React.useMemo(() => {
    if (unit.unitType === 'STEEL_STRAP') {
      const params = crateParamsOf(unit);
      const outer = deriveCrateOuter(params);
      return {
        outerLengthMm: outer.lengthMm,
        outerWidthMm: outer.widthMm,
        outerHeightMm: outer.heightMm,
        innerLengthMm: params.innerLengthMm,
        innerWidthMm: params.innerWidthMm,
        innerHeightMm: params.innerHeightMm,
        strapCount: params.steelStrapCount,
        strapDirection: params.strapDirection,
        tonguePitchMm: params.strapTonguePitchMm,
        cornerGuard: params.steelCornerGuard,
        liftIron: params.steelLiftIron,
        strapWidthMode: params.strapWidthMode,
        strapWidthMm: params.strapWidthMm,
        tongueGroove: false,
        foldSteelEdge: false,
      };
    }
    if (unit.unitType === 'EXPAK') {
      const params = expakParamsOf(unit);
      const outer = deriveExpakOuter(params);
      return {
        outerLengthMm: outer.lengthMm,
        outerWidthMm: outer.widthMm,
        outerHeightMm: outer.heightMm,
        innerLengthMm: params.innerLengthMm,
        innerWidthMm: params.innerWidthMm,
        innerHeightMm: params.innerHeightMm,
        strapCount: params.steelStrapCount ?? 4,
        strapDirection: params.strapDirection === 'both' ? ('both' as const) : ('horizontal' as const),
        tonguePitchMm: params.strapTonguePitchMm ?? 150,
        cornerGuard: params.steelCornerGuard !== false,
        liftIron: params.steelLiftIron !== false,
        strapWidthMode: params.strapWidthMode === 'manual' ? ('manual' as const) : ('auto' as const),
        strapWidthMm: params.strapWidthMm ?? 30,
        foldSteel: params.foldSteelEdge !== false,
        tongueGroove: params.tongueGroove !== false,
        foldSteelEdge: params.foldSteelEdge !== false,
      };
    }
    return undefined;
  }, [unit]);

  const steelHardware = React.useMemo(() => {
    if (!steelSource) return undefined;
    return calcSteelHardwareBom(steelSource);
  }, [steelSource]);

  const bom = React.useMemo(
    () => calcPalletBom(components, materials, partSources, steelHardware),
    [components, materials, partSources, steelHardware],
  );
  const issues = React.useMemo(() => validateUnit(unit), [unit]);
  const conclusion = React.useMemo<PackagingConclusion>(
    () =>
      evaluatePackagingConclusion({
        unitType: unit.unitType,
        targetLoadKg: unit.targetLoadKg,
        loadType: unit.loadType,
        lengthMm: unit.lengthMm,
        widthMm: unit.widthMm,
        innerLengthMm: unit.innerLengthMm,
        innerWidthMm: unit.innerWidthMm,
        issues,
      }),
    [unit, issues],
  );
  const blocked = React.useMemo(() => hasPalletErrors(validateUnit(unit)), [unit]);

  const drawingNo = `${initial?.code ?? 'PD-新方案'}-U01-01`;
  const steelDetail = React.useMemo(() => {
    if (!steelSource) return undefined;
    const extras = steelHardware ?? [];
    const corner = extras.find((item) => item.name.startsWith('护角'));
    const lift = extras.find((item) => item.name === '起吊护铁');
    return {
      bandWidthMm: resolveSteelBandWidth(steelSource),
      bandPitchMm: steelSource.tonguePitchMm,
      tongueCount: extras.find((item) => item.name === '扣舌')?.quantity ?? 0,
      bandCount: steelSource.strapCount,
      direction: steelSource.strapDirection,
      cornerGuard: steelSource.cornerGuard,
      liftIron: steelSource.liftIron,
      tongueGroove: steelSource.tongueGroove,
      foldSteelEdge: steelSource.foldSteelEdge,
      cornerSpecText: corner?.spec,
      liftSpecText: lift?.spec,
    };
  }, [steelSource, steelHardware]);

  const sheets = React.useMemo(
    () =>
      buildUnitDrawingSheets({
        projectCode: initial?.code ?? 'PD-新方案',
        projectName: document.project.name || '包装方案',
        customerName: document.project.customerName,
        unitName: unit.name,
        unitType: unit.unitType,
        drawingNo,
        geometry,
        steelDetail,
      }),
    [
      document.project.customerName,
      document.project.name,
      drawingNo,
      geometry,
      initial?.code,
      steelDetail,
      unit.name,
      unit.unitType,
    ],
  );
  const sheet = sheets[0]!;
  const [sheetPage, setSheetPage] = React.useState(0);
  React.useEffect(() => {
    setSheetPage(0);
  }, [unit.key]);
  const activeSheet = sheets[Math.min(sheetPage, sheets.length - 1)] ?? sheet;

  React.useEffect(() => {
    setSelectedPart(-1);
  }, [unit.key]);

  // 切换单元 / 模板时回到装配态，避免旧爆炸程度套到新结构。
  React.useEffect(() => {
    setExplode(0);
  }, [unit.key, unit.templateCode]);

  React.useEffect(() => {
    setViewBox(fitViewBox());
  }, [unit.key, view]);

  const canvasRef = React.useRef<HTMLDivElement>(null);
  const viewer3dRef = React.useRef<Viewer3DHandle>(null);
  const [canvasDensity, setCanvasDensity] = React.useState<CanvasDensity>('wide');
  // 画布只保留统一 12px 内边距；各视图共用 ViewportFrame，关闭态浮卡不预留空间。
  React.useEffect(() => {
    const element = canvasRef.current;
    if (!element) return;
    const update = (): void => {
      const width = element.clientWidth;
      setCanvasDensity(width < 280 ? 'narrow' : width < 560 ? 'compact' : 'wide');
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  }, [started]);

  React.useEffect(() => {
    const draft = parseDraft(window.localStorage.getItem(storageKey));
    if (draft && documentSignature(draft.document) !== documentSignature(history.present)) {
      setDraftCandidate(draft);
    } else {
      setDraftReady(true);
    }
    // 只在进入页面时检查一次草稿
  }, [storageKey]);

  const clearDraft = React.useCallback((): void => {
    window.localStorage.removeItem(storageKey);
  }, [storageKey]);

  React.useEffect(() => {
    if (!started || !draftReady || !editable || !dirty) return;
    const timer = window.setTimeout(() => {
      try {
        window.localStorage.setItem(storageKey, serializeDraft(document));
      } catch {
        // 本机存储不可用时静默失败，不阻断设计
      }
    }, 800);
    return () => window.clearTimeout(timer);
  }, [document, dirty, draftReady, editable, storageKey, started]);

  React.useEffect(() => {
    if (!started || !dirty || !editable) return;
    const onBeforeUnload = (event: BeforeUnloadEvent): void => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [dirty, editable, started]);

  // 成功 / 信息提示：画布顶部居中 Toast，2.2s 后淡出、2.5s 后移除；错误仍为常驻横条。
  React.useEffect(() => {
    if (!message) return;
    setMessageLeaving(false);
    const fadeTimer = window.setTimeout(() => setMessageLeaving(true), 2200);
    const clearTimer = window.setTimeout(() => {
      setMessage(null);
      setMessageLeaving(false);
    }, 2500);
    return () => {
      window.clearTimeout(fadeTimer);
      window.clearTimeout(clearTimer);
    };
  }, [message]);

  const dispatchDocument = React.useCallback(
    (action: DocumentAction, mergeKey?: string): void => {
      dispatchHistory({ type: 'apply', action, mergeKey });
    },
    [],
  );

  // 宽表页签自动宽屏：进入时记录右栏宽度与左栏状态并加宽 / 收起左栏，离开时恢复；
  // 用户在宽表页签内手动拖过宽度后，离开不再覆盖其宽度偏好。
  const changeRightTab = (tab: InspectorTab): void => {
    const wasWide = rightOpen && WIDE_DETAIL_TABS.includes(rightTab);
    const willWide = WIDE_DETAIL_TABS.includes(tab);
    if (willWide && !wasWide) {
      wideRestoreRef.current = { width: rightWidth, leftCollapsed };
      wideManualRef.current = false;
      setRightWidth(wideRightWidth());
      setLeftCollapsed(true);
    } else if (!willWide && wasWide) {
      const restore = wideRestoreRef.current;
      if (restore) {
        if (!wideManualRef.current) setRightWidth(restore.width);
        setLeftCollapsed(restore.leftCollapsed);
      }
      wideRestoreRef.current = null;
      wideManualRef.current = false;
    }
    setRightTab(tab);
  };

  const openTool = (tab: InspectorTab): void => {
    changeRightTab(tab);
    setRightOpen(true);
  };

  const changeRightWidth = (width: number): void => {
    if (WIDE_DETAIL_TABS.includes(rightTab)) wideManualRef.current = true;
    setRightWidth(width);
  };

  const collapseRight = (): void => {
    if (WIDE_DETAIL_TABS.includes(rightTab) && wideRestoreRef.current) {
      if (!wideManualRef.current) setRightWidth(wideRestoreRef.current.width);
      setLeftCollapsed(wideRestoreRef.current.leftCollapsed);
      wideRestoreRef.current = null;
      wideManualRef.current = false;
    }
    setRightOpen(false);
  };

  const updateProject = (patch: Partial<ProjectState>): void => {
    dispatchDocument(
      { type: 'updateProject', patch },
      `project:${Object.keys(patch).join(',')}`,
    );
  };

  const updateUnit = (patch: Partial<UnitDraft>): void => {
    dispatchDocument(
      { type: 'updateUnit', index: 0, patch },
      `unit:${unit.key}:${Object.keys(patch).join(',')}`,
    );
  };

  const applyPalletDims = (
    patch: Partial<Pick<UnitDraft, 'lengthMm' | 'widthMm'>>,
  ): void => {
    const safe = Object.fromEntries(
      Object.entries(patch).map(([key, value]) => [key, Math.max(1, Math.round(value ?? 1))]),
    ) as typeof patch;
    dispatchDocument(
      { type: 'applyPalletDims', index: 0, patch: safe },
      `pallet-dims:${unit.key}:${Object.keys(safe).join(',')}`,
    );
  };

  const applyCrateParams = (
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
      >
    >,
  ): void => {
    const { strapDirection, strapWidthMode, steelCornerGuard, steelLiftIron, ...numeric } = patch;
    const safe = {
      ...(Object.fromEntries(
        Object.entries(numeric).map(([key, value]) => [
          key,
          key === 'steelStrapCount' || key === 'frameThicknessMm'
            ? Math.max(0, Math.round(value ?? 0))
            : Math.max(1, Math.round(value ?? 1)),
        ]),
      ) as typeof numeric),
      ...(strapDirection ? { strapDirection } : {}),
      ...(strapWidthMode ? { strapWidthMode } : {}),
      ...(steelCornerGuard !== undefined ? { steelCornerGuard } : {}),
      ...(steelLiftIron !== undefined ? { steelLiftIron } : {}),
    } as typeof patch;
    dispatchDocument(
      { type: 'applyCrateParams', index: 0, patch: safe },
      `crate:${unit.key}:${Object.keys(safe).join(',')}`,
    );
  };

  const applyExpakParams = (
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
  ): void => {
    dispatchDocument(
      { type: 'applyExpakParams', index: 0, patch },
      `expak:${unit.key}:${Object.keys(patch).join(',')}`,
    );
  };

  const applyFrameParams = (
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
      >
    >,
  ): void => {
    const { panelCoverage, hasLid, ...numeric } = patch;
    const safe = {
      ...(Object.fromEntries(
        Object.entries(numeric).map(([key, value]) => [
          key,
          key === 'panelThicknessMm' || key === 'steelStrapCount'
            ? Math.max(0, Math.round(value ?? 0))
            : Math.max(1, Math.round(value ?? 1)),
        ]),
      ) as typeof numeric),
      ...(panelCoverage ? { panelCoverage } : {}),
      ...(hasLid !== undefined ? { hasLid } : {}),
    } as typeof patch;
    dispatchDocument(
      { type: 'applyFrameParams', index: 0, patch: safe },
      `frame:${unit.key}:${Object.keys(safe).join(',')}`,
    );
  };

  const applyDividerParams = (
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
  ): void => {
    const safe = Object.fromEntries(
      Object.entries(patch).map(([key, value]) => [
        key,
        key === 'hingeCount' || key === 'lapWidthMm'
          ? Math.max(0, Math.round(value ?? 0))
          : Math.max(1, Math.round(value ?? 1)),
      ]),
    ) as typeof patch;
    dispatchDocument(
      { type: 'applyDividerParams', index: 0, patch: safe },
      `divider:${unit.key}:${Object.keys(safe).join(',')}`,
    );
  };

  const applyDunnageParams = (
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
  ): void => {
    const { dunnageArrangement, ...numeric } = patch;
    const safe = {
      ...(Object.fromEntries(
        Object.entries(numeric).map(([key, value]) => [
          key,
          Math.max(1, Math.round(value ?? 1)),
        ]),
      ) as typeof numeric),
      ...(dunnageArrangement ? { dunnageArrangement } : {}),
    } as typeof patch;
    dispatchDocument(
      { type: 'applyDunnageParams', index: 0, patch: safe },
      `dunnage:${unit.key}:${Object.keys(safe).join(',')}`,
    );
  };

  const configureDeck = (
    deck: 'top' | 'bottom',
    mode: UnitDraft['topDeckMode'],
    count?: number | null,
  ): void => {
    dispatchDocument(
      { type: 'configureDeck', index: 0, deck, mode, count },
      `deck:${unit.key}:${deck}:${mode}`,
    );
  };

  const changeTemplate = async (templateCode: string): Promise<void> => {
    if (templateCode === unit.templateCode) return;
    if (saved) {
      const confirmed = await confirm({
        title: '更换结构模板',
        description: '更换模板会按新模板重新生成构件，手动修改过的构件将丢失。',
        confirmText: '更换',
        tone: 'danger',
      });
      if (!confirmed) return;
    }
    dispatchDocument({ type: 'changeTemplate', index: 0, templateCode });
    setSelectedPart(-1);
  };

  const updatePart = (index: number, patch: Partial<PalletComponentInput>): void => {
    if (patch.materialCode !== undefined) {
      setSuppressSelection(true);
      if (selectionSuppressTimer.current) {
        clearTimeout(selectionSuppressTimer.current);
      }
      selectionSuppressTimer.current = setTimeout(() => {
        setSuppressSelection(false);
        selectionSuppressTimer.current = null;
      }, MATERIAL_PREVIEW_SUPPRESS_MS);
    }
    dispatchDocument(
      { type: 'updatePart', unitIndex: 0, partIndex: index, patch },
      `part:${unit.key}:${index}:${Object.keys(patch).join(',')}`,
    );
  };

  const movePart = (index: number, direction: -1 | 1): void => {
    const target = index + direction;
    if (target < 0 || target >= components.length) return;
    dispatchDocument({ type: 'movePart', unitIndex: 0, partIndex: index, direction });
    setSelectedPart(target);
  };

  const selectCatalogItem = async (
    unitType:
      | 'PALLET'
      | 'CRATE'
      | 'SKID'
      | 'FRAME'
      | 'DIVIDER'
      | 'DUNNAGE'
      | 'STEEL_STRAP'
      | 'EXPAK',
    templateCode: string,
  ): Promise<void> => {
    if (!editable) return;
    const firstSelection = !started;
    openTool('params');
    if (saved) {
      // 已保存草稿：类型创建时固定，只允许同类型换模板
      if (unitType !== unit.unitType) return;
      await changeTemplate(templateCode);
      return;
    }
    // 首次选择结构：作为文档起点，不进入撤销历史
    const next = historyReducer(history, {
      type: 'apply',
      action: { type: 'selectCatalogItem', unitType, templateCode },
    });
    if (next.present === history.present) return;
    dispatchHistory({ type: 'replace', document: next.present });
    setBaseline(documentSignature(next.present));
    setSelectedPart(-1);
    setStarted(true);
    // 对齐 demo：仅首次从欢迎态选中结构后左栏保持收起；后续目录切换不再强制收起。
    if (firstSelection) setLeftCollapsed(true);
  };

  const selectPart = (index: number): void => {
    setSelectedPart(index);
    if (index >= 0) {
      openTool('part');
    }
  };

  const download = (filename: string, content: string, type: string): void => {
    const blob = new Blob([content], { type });
    const url = URL.createObjectURL(blob);
    const anchor = window.document.createElement('a');
    anchor.href = url;
    anchor.download = filename;
    anchor.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  // 输出审计只记录已保存方案；未保存工作台没有方案编号，无法归属，导出不记录。
  const recordExport = (body: {
    format: 'svg_view' | 'svg_sheet' | 'dxf' | 'csv_bom' | 'csv_cutting' | 'obj' | 'stl';
    view?: 'top' | 'front' | 'side' | 'iso';
  }): void => {
    if (!initial?.id) return;
    void api
      .POST('/api/v1/packaging/projects/{id}/export-events', {
        params: { path: { id: initial.id } },
        body,
      })
      .catch(() => undefined);
  };

  const exportSvg = (): void => {
    download(`${sheet.drawingNo}.svg`, drawingToSvg(sheet), 'image/svg+xml');
    recordExport({ format: 'svg_sheet' });
  };
  const exportSvgView = (kind: Exclude<DrawingViewKind, 'detail'>, label: string): void => {
    download(
      `${sheet.drawingNo}-${label}.svg`,
      drawingToViewSvg(sheet, kind),
      'image/svg+xml',
    );
    recordExport({ format: 'svg_view', view: kind });
  };
  const exportDxf = (): void => {
    download(`${sheet.drawingNo}.dxf`, drawingToDxf(sheet), 'application/dxf');
    recordExport({ format: 'dxf' });
  };
  const exportSteelDetailSvg = (): void => {
    const detailSheet = sheets[1];
    if (!detailSheet) return;
    download(`${detailSheet.drawingNo}.svg`, drawingToSvg(detailSheet), 'image/svg+xml');
    recordExport({ format: 'svg_sheet' });
  };
  const exportSteelDetailDxf = (): void => {
    const detailSheet = sheets[1];
    if (!detailSheet) return;
    download(`${detailSheet.drawingNo}.dxf`, drawingToDxf(detailSheet), 'application/dxf');
    recordExport({ format: 'dxf' });
  };
  const exportBomCsv = (): void => {
    download(
      `${sheet.drawingNo}-BOM.csv`,
      bomToCsv([
        {
          unitName: unit.name,
          unitType: unitTypeLabel,
          productionQuantity: productionQuantityOf(unit),
          bom,
        },
      ]),
      'text/csv;charset=utf-8',
    );
    recordExport({ format: 'csv_bom' });
  };
  const exportCuttingCsv = (): void => {
    const plan = buildCuttingPlan(components, unit.cutting);
    download(
      `${sheet.drawingNo}-开料.csv`,
      cuttingPlanToCsv(plan, unit.name, unitTypeLabel),
      'text/csv;charset=utf-8',
    );
    recordExport({ format: 'csv_cutting' });
  };
  const exportCuttingDxf = (): void => {
    const plan = buildCuttingPlan(components, unit.cutting);
    download(`${sheet.drawingNo}-开料.dxf`, cuttingPlanToDxf(plan), 'application/dxf');
    recordExport({ format: 'dxf' });
  };

  const persistExisting = async (): Promise<void> => {
    if (!initial || !editable || blocked) return;
    setSaving(true);
    setError(null);
    setMessage(null);
    try {
      const { data, response } = await api.PUT('/api/v1/packaging/projects/{id}', {
        params: { path: { id: initial.id } },
        body: projectPayload(document),
      });
      if (!response.ok || !data) {
        throw new Error(`保存失败（${response.status}）`);
      }
      const saved = fromProjectDto(data);
      dispatchHistory({ type: 'replace', document: saved });
      setBaseline(documentSignature(saved));
      setSelectedPart(-1);
      setMessage('已保存');
      clearDraft();
      void queryClient.invalidateQueries({ queryKey: ['packaging-project', initial.id] });
      void queryClient.invalidateQueries({ queryKey: ['packaging-projects'] });
    } catch (saveFailure) {
      setError(saveFailure instanceof Error ? saveFailure.message : '保存失败，请稍后重试');
    } finally {
      setSaving(false);
    }
  };

  const requestSave = (): void => {
    if (!started) return;
    if (!editable || saving || blocked) return;
    if (isNew) {
      idempotencyKey.current = randomUuid();
      setSaveError(null);
      setSaveDialogOpen(true);
      return;
    }
    void persistExisting();
  };

  const submitNew = async (values: { name: string; customerName: string }): Promise<void> => {
    if (!editable || blocked) return;
    setSaving(true);
    setSaveError(null);
    try {
      const { data, error: apiError, response } = await api.POST('/api/v1/packaging/projects', {
        body: projectPayload(document, values),
        headers: { 'Idempotency-Key': idempotencyKey.current ?? randomUuid() },
      });
      if (!response.ok || !data) {
        setSaveError(apiErrorMessage(apiError, response.status));
        return;
      }
      clearDraft();
      setSaveDialogOpen(false);
      void queryClient.invalidateQueries({ queryKey: ['packaging-projects'] });
      router.replace(`/admin/packaging-design/${data.id}`);
    } catch {
      setSaveError(networkErrorMessage());
    } finally {
      setSaving(false);
    }
  };

  React.useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      const mod = event.ctrlKey || event.metaKey;
      if (mod && event.key.toLowerCase() === 's') {
        event.preventDefault();
        requestSave();
        return;
      }
      if (mod && event.key.toLowerCase() === 'z') {
        if (isTypingTarget(event.target)) return;
        event.preventDefault();
        dispatchHistory({ type: event.shiftKey ? 'redo' : 'undo' });
        return;
      }
      if (event.key === 'Escape') {
        setSelectedPart(-1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
    // requestSave 依赖当前文档；重新注册即可
  }, [editable, saving, blocked, isNew, document]);

  const restoreDraft = (): void => {
    if (!draftCandidate) return;
    dispatchHistory({ type: 'replace', document: draftCandidate.document });
    setStarted(true);
    setLeftCollapsed(true);
    setDraftCandidate(null);
    setDraftReady(true);
    setMessage('已恢复本机草稿');
  };

  const discardDraft = (): void => {
    clearDraft();
    setDraftCandidate(null);
    setDraftReady(true);
  };

  const is2D = view !== '3d' && view !== 'sheet' && view !== 'split';
  const drawingView: PalletDrawingView = is2D ? (view as PalletDrawingView) : last2D;
  const mode: '2d' | '3d' | 'sheet' | 'split' =
    view === '3d' ? '3d' : view === 'sheet' ? 'sheet' : view === 'split' ? 'split' : '2d';
  const info = `${geometry.L} × ${geometry.W} × ${geometry.H} mm · ${geometry.pieces.length} 件构件${
    unit.unitType === 'PALLET' ? ` · 叉孔净高 ${geometry.forkPocketHeight} mm` : ''
  }`;
  const saveLabel = saving ? '保存中…' : isNew || dirty ? '未保存' : '已保存';
  const projectCode = initial?.code ?? 'PD-新方案';

  const changeMode = (next: '2d' | '3d' | 'sheet' | 'split'): void => {
    if (next === '2d') {
      setView(last2D);
      return;
    }
    setView(next);
  };

  const changeDrawingView = (next: PalletDrawingView): void => {
    setLast2D(next);
    setView(next);
  };

  const handlePanStart = (event: React.PointerEvent<HTMLDivElement>): void => {
    if (!started || !is2D) return;
    const target = event.target as HTMLElement | null;
    if (target?.closest('button, a, input, select, textarea')) return;
    const rect = event.currentTarget.getBoundingClientRect();
    panRef.current = {
      x: event.clientX,
      y: event.clientY,
      width: rect.width,
      height: rect.height,
      viewBox,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const handlePanMove = (event: React.PointerEvent<HTMLDivElement>): void => {
    const start = panRef.current;
    if (!start) return;
    const dx = ((event.clientX - start.x) / Math.max(1, start.width)) * start.viewBox.width;
    const dy = ((event.clientY - start.y) / Math.max(1, start.height)) * start.viewBox.height;
    setViewBox(panViewBox(start.viewBox, -dx, -dy));
  };

  const handlePanEnd = (event: React.PointerEvent<HTMLDivElement>): void => {
    panRef.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  };

  // 顶部文档栏（design/包装设计.md §9.2）：左侧方案名 / 保存状态；
  // 右侧「撤销 / 重做」图标按钮 + 固定「打印 / 保存 / 导出」。
  const topBar = (
    <>
      <header className="flex h-[52px] shrink-0 items-center gap-2 border-b border-border bg-background px-3">
        <Input
          value={document.project.name}
          onChange={(event) => updateProject({ name: event.target.value })}
          disabled={!editable}
          maxLength={100}
          aria-label="方案名称"
          placeholder="未命名方案"
          title="点击修改方案名称"
          className="h-8 w-auto min-w-[5.5rem] max-w-[280px] shrink-0 border-transparent bg-transparent px-1.5 text-wb-body font-semibold shadow-none transition-colors hover:bg-muted focus-visible:border-input [field-sizing:content] 2xl:max-w-[340px]"
        />
        {!started ? (
          <span className="shrink-0 rounded-full border border-border px-2 py-0.5 text-wb-meta text-muted-foreground">
            未开始
          </span>
        ) : null}
        <span className="hidden shrink-0 items-center gap-1.5 text-wb-meta text-muted-foreground xl:flex">
          <span
            className={cn(
              'size-1.5 rounded-full',
              saveLabel === '已保存' ? 'bg-primary' : 'bg-destructive',
            )}
            aria-hidden
          />
          {saveLabel}
        </span>

        <div className="ml-auto flex shrink-0 items-center gap-2">
          <div className="flex shrink-0 items-center gap-0.5" role="group" aria-label="撤销重做">
            <Button
              size="icon-sm"
              variant="ghost"
              aria-label="撤销"
              title="撤销（Ctrl+Z）"
              disabled={!canUndo}
              onClick={() => dispatchHistory({ type: 'undo' })}
            >
              <Undo2Icon />
            </Button>
            <Button
              size="icon-sm"
              variant="ghost"
              aria-label="重做"
              title="重做（Ctrl+Shift+Z）"
              disabled={!canRedo}
              onClick={() => dispatchHistory({ type: 'redo' })}
            >
              <Redo2Icon />
            </Button>
          </div>
          <span className="h-4 w-px shrink-0 bg-border" aria-hidden />
          <Button
            size="sm"
            variant="outline"
            className="text-wb-body"
            disabled={!initial}
            onClick={() => {
              if (initial) router.push(`/admin/packaging-design/${initial.id}/report`);
            }}
          >
            打印
          </Button>
          <Button
            size="sm"
            onClick={requestSave}
            disabled={!editable || !started || saving || blocked}
            className={cn('text-wb-body', dirty && editable ? 'ring-2 ring-ring/20' : undefined)}
          >
            <SaveIcon />
            {saving ? '保存中…' : '保存'}
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger
              className={buttonVariants({
                size: 'sm',
                variant: 'outline',
                className: 'text-wb-body',
              })}
              aria-label="导出"
              disabled={!started}
            >
              导出
              <ChevronDownIcon />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="min-w-[190px]">
              <DropdownMenuItem onClick={() => exportSvgView('top', '俯视图')}>
                SVG 俯视图
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => exportSvgView('front', '主视图')}>
                SVG 主视图
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => exportSvgView('side', '侧视图')}>
                SVG 侧视图
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => exportSvgView('iso', '轴测图')}>
                SVG 轴测图
              </DropdownMenuItem>
              <DropdownMenuItem onClick={exportSvg}>SVG 整图</DropdownMenuItem>
              <DropdownMenuItem onClick={exportDxf}>DXF 图纸</DropdownMenuItem>
              {sheets.length > 1 ? (
                <DropdownMenuItem onClick={exportSteelDetailSvg}>钢带详图 SVG</DropdownMenuItem>
              ) : null}
              {sheets.length > 1 ? (
                <DropdownMenuItem onClick={exportSteelDetailDxf}>钢带详图 DXF</DropdownMenuItem>
              ) : null}
              <DropdownMenuItem onClick={exportBomCsv}>BOM CSV</DropdownMenuItem>
              <DropdownMenuItem onClick={exportCuttingCsv}>开料 CSV</DropdownMenuItem>
              <DropdownMenuItem onClick={exportCuttingDxf}>开料 DXF</DropdownMenuItem>
              <DropdownMenuItem
                disabled={mode !== '3d' && mode !== 'split'}
                onClick={() => {
                  viewer3dRef.current?.exportObj();
                  recordExport({ format: 'obj' });
                }}
              >
                OBJ 模型
              </DropdownMenuItem>
              <DropdownMenuItem
                disabled={mode !== '3d' && mode !== 'split'}
                onClick={() => {
                  viewer3dRef.current?.exportStl();
                  recordExport({ format: 'stl' });
                }}
              >
                STL 模型
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </header>
      {!editable ? (
        <div className="flex shrink-0 items-center gap-2 border-b border-border bg-muted/30 px-3 py-1.5 text-wb-meta text-muted-foreground">
          <span>当前角色为只读，可查看图纸与料单，不能保存修改。</span>
        </div>
      ) : null}
      {draftCandidate ? (
        <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-warning-border bg-warning-bg px-3 py-1.5 text-wb-meta text-warning">
          <span>
            发现本机草稿（{new Date(draftCandidate.savedAt).toLocaleString('zh-CN')}）
          </span>
          <Button size="xs" variant="outline" onClick={restoreDraft}>
            恢复草稿
          </Button>
          <Button size="xs" variant="ghost" onClick={discardDraft}>
            丢弃
          </Button>
        </div>
      ) : null}
      {error ? (
        <div className="shrink-0 border-b border-destructive/40 bg-destructive/10 px-3 py-1.5 text-wb-meta text-destructive">
          {error}
        </div>
      ) : null}
    </>
  );

  const center = !started ? (
    <StartShowcase
      onSelect={(unitType, templateCode) => void selectCatalogItem(unitType, templateCode)}
    />
  ) : (
    <>
      <div className="shrink-0">
        <CanvasToolbar
          mode={mode}
          drawingView={drawingView}
          info={info}
          density={canvasDensity}
          explode={explode}
          onModeChange={changeMode}
          onDrawingViewChange={changeDrawingView}
          onExplodeChange={setExplode}
          onZoomIn={() =>
            mode === '3d'
              ? viewer3dRef.current?.zoom(1.2)
              : setViewBox((current) => zoomViewBox(current, 1.2))
          }
          onZoomOut={() =>
            mode === '3d'
              ? viewer3dRef.current?.zoom(0.83)
              : setViewBox((current) => zoomViewBox(current, 0.83))
          }
          onReset={() => {
            if (mode === '3d' || mode === 'split') {
              setReset3DToken((value) => value + 1);
            }
            if (mode !== '3d') {
              setViewBox(fitViewBox());
            }
          }}
        />
      </div>
      <div
        ref={canvasRef}
        data-testid="workbench-canvas"
        className="relative min-h-0 min-w-0 flex-1 overflow-hidden bg-background"
        onPointerDown={handlePanStart}
        onPointerMove={handlePanMove}
        onPointerUp={handlePanEnd}
        onWheel={(event) => {
          if (!started || mode !== '2d') return;
          setViewBox((current) => zoomViewBox(current, event.deltaY < 0 ? 1.1 : 0.9));
        }}
      >
        {view === '3d' ? (
          <ViewportFrame>
            <Viewer3D
              ref={viewer3dRef}
              frameless
              geometry={geometry}
              selectedIndex={selectedPart}
              suppressSelection={suppressSelection}
              onSelect={selectPart}
              explode={explode}
              materials={materials}
              onFallback={() => {
                setLast2D('iso');
                setView('iso');
              }}
              className="h-full"
              resetToken={reset3DToken}
            />
          </ViewportFrame>
        ) : view === 'sheet' ? (
          <ViewportFrame>
            <div className="scroll-area h-full overflow-y-auto overflow-x-hidden [scrollbar-gutter:stable]">
              {sheets.length > 1 ? (
                <div className="mx-auto flex w-full max-w-[1080px] items-center gap-1 px-1 pb-2">
                  {sheets.map((item, index) => (
                    <button
                      key={item.drawingNo}
                      type="button"
                      onClick={() => setSheetPage(index)}
                      className={
                        index === sheetPage
                          ? 'rounded border border-border bg-muted px-2 py-1 text-wb-meta font-semibold text-foreground'
                          : 'rounded border border-transparent px-2 py-1 text-wb-meta text-muted-foreground hover:bg-muted/60'
                      }
                    >
                      {item.sheetName ?? `图纸 ${index + 1}`}
                    </button>
                  ))}
                </div>
              ) : null}
              <SheetView
                frameless
                showFrame={false}
                sheet={activeSheet}
                className="mx-auto w-full max-w-[1080px]"
              />
            </div>
          </ViewportFrame>
        ) : view === 'split' ? (
          <ViewportFrame>
            <div className="grid h-full grid-cols-1 divide-y divide-border xl:grid-cols-2 xl:divide-x xl:divide-y-0">
              <div className="h-full min-h-[200px] min-w-0 overflow-hidden p-4">
                <DrawingView2D
                  geometry={geometry}
                  view={last2D}
                  selectedIndex={selectedPart}
                  suppressSelection={suppressSelection}
                  onSelect={selectPart}
                  viewBox={viewBox}
                  materials={materials}
                />
              </div>
              <Viewer3D
                ref={viewer3dRef}
                frameless
                geometry={geometry}
                selectedIndex={selectedPart}
                suppressSelection={suppressSelection}
                onSelect={selectPart}
                explode={explode}
                materials={materials}
                onFallback={() => {
                  setLast2D('iso');
                  setView('iso');
                }}
                className="h-full min-h-[200px]"
                resetToken={reset3DToken}
              />
            </div>
          </ViewportFrame>
        ) : (
          <ViewportFrame>
            <div className="h-full w-full p-6">
              <DrawingView2D
                geometry={geometry}
                view={drawingView}
                selectedIndex={selectedPart}
                suppressSelection={suppressSelection}
                onSelect={selectPart}
                viewBox={viewBox}
                materials={materials}
              />
            </div>
            <p className="pointer-events-none absolute bottom-2 right-3 text-wb-meta text-muted-foreground">
              左键拖拽平移 · 滚轮缩放 · 点击构件选中
            </p>
          </ViewportFrame>
        )}
        {mode !== 'sheet' ? <MaterialLegend materials={legendMaterials} /> : null}
        <ToolRail active={!rightOpen} onOpen={openTool} />
        {message ? (
          <div
            role="status"
            aria-live="polite"
            className={cn(
              'pointer-events-none absolute left-1/2 top-3 z-30 flex -translate-x-1/2 items-center gap-1.5 rounded-lg border border-success-border bg-success-bg px-3 py-1.5 text-wb-meta text-success shadow-sm transition-all duration-300',
              messageLeaving ? '-translate-y-1 opacity-0' : 'translate-y-0 opacity-100',
            )}
          >
            <CircleCheckIcon className="size-3.5" />
            {message}
          </div>
        ) : null}
      </div>
    </>
  );

  return (
    <>
      <WorkbenchShell
        topBar={topBar}
        left={
          started ? (
            <UnitPanel
              unit={unit}
              editable={editable}
              saved={saved}
              started={started}
              collapsed={leftCollapsed}
              onToggleCollapsed={() => setLeftCollapsed((value) => !value)}
              onSelectCatalog={selectCatalogItem}
            />
          ) : null
        }
        center={center}
        rightOpen={rightOpen}
        rightWidth={rightWidth}
        right={
          <Inspector
            tab={rightTab}
            width={rightWidth}
            onWidthChange={changeRightWidth}
            onTabChange={changeRightTab}
            project={document.project}
            projectCode={projectCode}
            unit={unit}
            outerSize={{
              lengthMm: geometry.L,
              widthMm: geometry.W,
              heightMm: geometry.H,
            }}
            materials={materials}
            bom={bom}
            partSources={partSources}
            editable={editable}
            saved={saved}
            selectedPartIndex={selectedPart}
            issues={issues}
            conclusion={conclusion}
            onUpdateProject={updateProject}
            onUpdateUnit={updateUnit}
            onApplyPalletDims={applyPalletDims}
            onApplyCrateParams={applyCrateParams}
            onApplyExpakParams={applyExpakParams}
            onConfigureDeck={configureDeck}
            onApplyFrameParams={applyFrameParams}
            onApplyDividerParams={applyDividerParams}
            onApplyDunnageParams={applyDunnageParams}
            onChangeTemplate={changeTemplate}
            onOpenParts={() => openTool('part')}
            onUpdatePart={updatePart}
            onSelectPart={selectPart}
            onPartMove={movePart}
            onCollapse={collapseRight}
          />
        }
      />
      <SaveSchemeDialog
        open={saveDialogOpen}
        defaultName={document.project.name}
        defaultCustomerName={document.project.customerName}
        submitting={saving}
        error={saveError}
        onOpenChange={(open) => {
          setSaveDialogOpen(open);
          if (!open) setSaveError(null);
        }}
        onSubmit={(values) => void submitNew(values)}
      />
    </>
  );
}
