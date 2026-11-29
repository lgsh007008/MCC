import type { PackagingPartInput } from '../packaging.schemas';
import type { PalletComponentInput } from './pallet/schemas';
import type { PalletGeometry, PalletPiece } from './pallet/geometry';
import type { PalletIssue } from './pallet/validation';
import { resolveSteelBandWidth } from './steel-hardware';

// ExPak 箱族（product/包装设计.md R-024 / design/包装设计.md §4.9）：
// P / S / PS 共用六面板套筒几何，L 为轻载布局；舌槽与折叠钢边已作为二期增强落地。
// 外尺寸：长 = 内长 + 2 × 端板厚；宽 = 内宽 + 2 × 侧板厚；高 = 内高 + 盖板厚 + 底板厚。

export type ExpakBoxType = 'p' | 's' | 'ps' | 'l';

export const EXPAK_TEMPLATE_CODES: Record<ExpakBoxType, string> = {
  p: 'expak-p',
  s: 'expak-s',
  ps: 'expak-ps',
  l: 'expak-l',
};

export function expakBoxTypeOf(templateCode: string): ExpakBoxType {
  if (templateCode === EXPAK_TEMPLATE_CODES.s) return 's';
  if (templateCode === EXPAK_TEMPLATE_CODES.ps) return 'ps';
  if (templateCode === EXPAK_TEMPLATE_CODES.l) return 'l';
  return 'p';
}

/** 各箱型的默认增强：P / S / PS 有舌槽；P / PS 默认折叠钢边。 */
export function expakDefaultFeatures(boxType: ExpakBoxType): {
  tongueGroove: boolean;
  foldSteelEdge: boolean;
} {
  return {
    tongueGroove: boxType !== 'l',
    foldSteelEdge: boxType === 'p' || boxType === 'ps',
  };
}

export interface ExpakParams {
  /** 箱型：P 套筒 / S 咬合 / PS 套筒变体 / L 轻载 */
  boxType?: ExpakBoxType;
  /** 舌槽：板边舌头与盖板槽（详图表达） */
  tongueGroove?: boolean;
  /** 折叠钢边：钢带兼铰链，45° 切边 */
  foldSteelEdge?: boolean;
  innerLengthMm: number;
  innerWidthMm: number;
  innerHeightMm: number;
  /** 盖板厚 */
  lidThicknessMm?: number;
  /** 底板厚 */
  baseThicknessMm?: number;
  /** 侧板厚 */
  sideThicknessMm?: number;
  /** 端板厚 */
  endThicknessMm?: number;
  /** 钢带道数；0 表示不配 */
  steelStrapCount?: number;
  strapWidthMode?: 'auto' | 'manual';
  strapWidthMm?: number;
  strapDirection?: 'horizontal' | 'both';
  strapTonguePitchMm?: number;
  steelCornerGuard?: boolean;
  steelLiftIron?: boolean;
  /** 尺寸口径：内尺寸（默认）/ 产品净尺寸 */
  sizeBasis?: 'inner' | 'product';
  productLengthMm?: number;
  productWidthMm?: number;
  productHeightMm?: number;
  clearanceMm?: number;
  bottomBufferMm?: number;
}

export const EXPAK_DEFAULT_PARAMS: Required<ExpakParams> = {
  boxType: 'p',
  tongueGroove: true,
  foldSteelEdge: true,
  innerLengthMm: 1200,
  innerWidthMm: 800,
  innerHeightMm: 900,
  lidThicknessMm: 12,
  baseThicknessMm: 12,
  sideThicknessMm: 12,
  endThicknessMm: 12,
  steelStrapCount: 4,
  strapWidthMode: 'auto',
  strapWidthMm: 30,
  strapDirection: 'horizontal',
  strapTonguePitchMm: 150,
  steelCornerGuard: true,
  steelLiftIron: true,
  sizeBasis: 'inner',
  productLengthMm: 1200,
  productWidthMm: 800,
  productHeightMm: 900,
  clearanceMm: 0,
  bottomBufferMm: 0,
};

const positive = (value: number, fallback = 0): number =>
  Number.isFinite(value) && value > 0 ? value : fallback;

const intOr = (value: number, fallback: number): number =>
  Math.max(1, Math.round(positive(value, fallback)));

/** 产品净尺寸口径下先推导内尺寸；内尺寸口径直接返回参数值。 */
export function resolveExpakInner(params: ExpakParams): {
  innerLengthMm: number;
  innerWidthMm: number;
  innerHeightMm: number;
} {
  if (params.sizeBasis === 'product') {
    const clearance = Math.max(0, params.clearanceMm ?? 0);
    const bottomBuffer = Math.max(0, params.bottomBufferMm ?? 0);
    return {
      innerLengthMm: intOr(
        (params.productLengthMm ?? 0) + 2 * clearance,
        EXPAK_DEFAULT_PARAMS.innerLengthMm,
      ),
      innerWidthMm: intOr(
        (params.productWidthMm ?? 0) + 2 * clearance,
        EXPAK_DEFAULT_PARAMS.innerWidthMm,
      ),
      innerHeightMm: intOr(
        (params.productHeightMm ?? 0) + clearance + bottomBuffer,
        EXPAK_DEFAULT_PARAMS.innerHeightMm,
      ),
    };
  }
  return {
    innerLengthMm: intOr(params.innerLengthMm, EXPAK_DEFAULT_PARAMS.innerLengthMm),
    innerWidthMm: intOr(params.innerWidthMm, EXPAK_DEFAULT_PARAMS.innerWidthMm),
    innerHeightMm: intOr(params.innerHeightMm, EXPAK_DEFAULT_PARAMS.innerHeightMm),
  };
}

export interface ExpakOuterSize {
  lengthMm: number;
  widthMm: number;
  heightMm: number;
}

export function deriveExpakOuter(params: ExpakParams): ExpakOuterSize {
  const inner = resolveExpakInner(params);
  const lidThicknessMm = intOr(params.lidThicknessMm ?? 12, EXPAK_DEFAULT_PARAMS.lidThicknessMm);
  const baseThicknessMm = intOr(
    params.baseThicknessMm ?? 12,
    EXPAK_DEFAULT_PARAMS.baseThicknessMm,
  );
  const sideThicknessMm = intOr(
    params.sideThicknessMm ?? 12,
    EXPAK_DEFAULT_PARAMS.sideThicknessMm,
  );
  const endThicknessMm = intOr(params.endThicknessMm ?? 12, EXPAK_DEFAULT_PARAMS.endThicknessMm);
  if (params.boxType === 'l') {
    // L 轻载：三向板厚各管一维——端盖管长、端板管宽、侧板管高。
    return {
      lengthMm: inner.innerLengthMm + 2 * lidThicknessMm,
      widthMm: inner.innerWidthMm + 2 * endThicknessMm,
      heightMm: inner.innerHeightMm + 2 * sideThicknessMm,
    };
  }
  return {
    lengthMm: inner.innerLengthMm + 2 * endThicknessMm,
    widthMm: inner.innerWidthMm + 2 * sideThicknessMm,
    heightMm: inner.innerHeightMm + lidThicknessMm + baseThicknessMm,
  };
}

/** 由参数派生 ExPak 六面板与钢带构件。 */
export function deriveExpakParts(params: ExpakParams): PackagingPartInput[] {
  const inner = resolveExpakInner(params);
  const lidThicknessMm = intOr(params.lidThicknessMm ?? 12, EXPAK_DEFAULT_PARAMS.lidThicknessMm);
  const baseThicknessMm = intOr(
    params.baseThicknessMm ?? 12,
    EXPAK_DEFAULT_PARAMS.baseThicknessMm,
  );
  const sideThicknessMm = intOr(
    params.sideThicknessMm ?? 12,
    EXPAK_DEFAULT_PARAMS.sideThicknessMm,
  );
  const endThicknessMm = intOr(params.endThicknessMm ?? 12, EXPAK_DEFAULT_PARAMS.endThicknessMm);
  const outer = deriveExpakOuter(params);
  const steelStrapCount = Math.max(
    0,
    Math.min(6, Math.round(params.steelStrapCount ?? EXPAK_DEFAULT_PARAMS.steelStrapCount)),
  );
  const strapWidthMm = resolveSteelBandWidth({
    outerLengthMm: outer.lengthMm,
    outerWidthMm: outer.widthMm,
    outerHeightMm: outer.heightMm,
    strapWidthMode: params.strapWidthMode,
    strapWidthMm: params.strapWidthMm,
  });
  const strapBoth = params.strapDirection === 'both';
  const horizontalStrapCount = strapBoth ? Math.ceil(steelStrapCount / 2) : steelStrapCount;
  const longitudinalStrapCount = strapBoth ? Math.floor(steelStrapCount / 2) : 0;

  const parts: PackagingPartInput[] =
    params.boxType === 'l'
      ? [
          {
            role: 'topDeck',
            name: '顶板',
            materialCode: 'plywood',
            orientation: 'x',
            lengthMm: outer.lengthMm,
            widthMm: outer.widthMm,
            heightMm: sideThicknessMm,
            quantity: 1,
            wastePct: 0.06,
            processCost: 3,
            priceOverride: 0,
          },
          {
            role: 'bottomDeck',
            name: '底板',
            materialCode: 'plywood',
            orientation: 'x',
            lengthMm: outer.lengthMm,
            widthMm: outer.widthMm,
            heightMm: sideThicknessMm,
            quantity: 1,
            wastePct: 0.06,
            processCost: 3,
            priceOverride: 0,
          },
          {
            role: 'panel',
            name: '侧板',
            materialCode: 'plywood',
            orientation: 'x',
            lengthMm: outer.lengthMm,
            widthMm: endThicknessMm,
            heightMm: outer.heightMm,
            quantity: 2,
            wastePct: 0.08,
            processCost: 1.2,
            priceOverride: 0,
          },
          {
            role: 'endDeck',
            name: '端盖',
            materialCode: 'plywood',
            orientation: 'x',
            lengthMm: lidThicknessMm,
            widthMm: outer.widthMm,
            heightMm: outer.heightMm,
            quantity: 2,
            wastePct: 0.08,
            processCost: 1.2,
            priceOverride: 0,
          },
        ]
      : [
          {
            role: 'topDeck',
            name: '盖板',
            materialCode: 'plywood',
            orientation: 'x',
            lengthMm: outer.lengthMm,
            widthMm: outer.widthMm,
            heightMm: lidThicknessMm,
            quantity: 1,
            wastePct: 0.06,
            processCost: 3,
            priceOverride: 0,
          },
          {
            role: 'panel',
            name: '侧板',
            materialCode: 'plywood',
            orientation: 'x',
            lengthMm: inner.innerLengthMm,
            widthMm: sideThicknessMm,
            heightMm: inner.innerHeightMm,
            quantity: 2,
            wastePct: 0.08,
            processCost: 1.2,
            priceOverride: 0,
          },
          {
            role: 'panel',
            name: '端板',
            materialCode: 'plywood',
            orientation: 'y',
            lengthMm: outer.widthMm,
            widthMm: endThicknessMm,
            heightMm: inner.innerHeightMm,
            quantity: 2,
            wastePct: 0.08,
            processCost: 1.2,
            priceOverride: 0,
          },
          {
            role: 'bottomDeck',
            name: '底板',
            materialCode: 'plywood',
            orientation: 'x',
            lengthMm: outer.lengthMm,
            widthMm: outer.widthMm,
            heightMm: baseThicknessMm,
            quantity: 1,
            wastePct: 0.06,
            processCost: 3,
            priceOverride: 0,
          },
        ];

  if (horizontalStrapCount > 0) {
    parts.push({
      role: 'steelStrap',
      name: strapBoth ? '钢带（横向）' : '钢带',
      materialCode: 'steel-strap',
      orientation: 'x',
      lengthMm: strapWidthMm,
      widthMm: outer.widthMm,
      heightMm: 1,
      quantity: horizontalStrapCount,
      wastePct: 0,
      processCost: 0,
      priceOverride: 0,
    });
  }
  if (longitudinalStrapCount > 0) {
    parts.push({
      role: 'steelStrap',
      name: '钢带（纵向）',
      materialCode: 'steel-strap',
      orientation: 'y',
      lengthMm: outer.lengthMm,
      widthMm: strapWidthMm,
      heightMm: 1,
      quantity: longitudinalStrapCount,
      wastePct: 0,
      processCost: 0,
      priceOverride: 0,
    });
  }
  return parts;
}

export function validateExpakStructure(components: PalletComponentInput[]): PalletIssue[] {
  const issues: PalletIssue[] = [];
  if (components.length === 0) {
    issues.push({ level: 'error', message: '至少需要一个构件' });
    return issues;
  }
  components.forEach((component) => {
    const name = component.name || '未命名构件';
    if (component.lengthMm <= 0 || component.widthMm <= 0 || component.heightMm <= 0) {
      issues.push({ level: 'error', message: `${name}存在零尺寸或负尺寸` });
    }
    if (component.quantity <= 0) {
      issues.push({ level: 'error', message: `${name}数量必须大于 0` });
    }
  });
  const hasTop = components.some((component) => component.role === 'topDeck');
  const hasBottom = components.some((component) => component.role === 'bottomDeck');
  const panelCount = components
    .filter((component) => component.role === 'panel' || component.role === 'endDeck')
    .reduce((sum, component) => sum + component.quantity, 0);
  if (!hasTop) issues.push({ level: 'error', message: '缺少盖板' });
  if (!hasBottom) issues.push({ level: 'error', message: '缺少底板' });
  if (panelCount < 4) issues.push({ level: 'error', message: '至少需要 4 块侧板 / 端板' });
  return issues;
}

export interface ExpakGeometryProject {
  /** 箱型：P/S/PS 为套筒式六面板；L 为三向板厚轻载箱 */
  boxType?: ExpakBoxType;
  outerLengthMm: number;
  outerWidthMm: number;
  innerHeightMm: number;
  lidThicknessMm: number;
  baseThicknessMm: number;
  sideThicknessMm: number;
  endThicknessMm: number;
}

const spread = (count: number, start: number, end: number, size: number): number[] => {
  const q = Math.max(1, Math.round(count));
  const safeEnd = Math.max(start, end - size);
  return Array.from({ length: q }, (_, index) =>
    q === 1 ? (end - size) / 2 : start + (index * (safeEnd - start)) / (q - 1),
  );
};

/** 六面板 + 钢带环绕；P / S / PS 共用套筒式布局，L 使用三向板厚轻载布局。 */
export function buildExpakGeometry(
  project: ExpakGeometryProject,
  components: PalletComponentInput[],
): PalletGeometry {
  const L = positive(project.outerLengthMm);
  const W = positive(project.outerWidthMm);
  const baseT = positive(project.baseThicknessMm, 12);
  const lidT = positive(project.lidThicknessMm, 12);
  const sideT = positive(project.sideThicknessMm, 12);
  const endT = positive(project.endThicknessMm, 12);
  const innerH = positive(project.innerHeightMm, 900);
  const light = project.boxType === 'l';
  const H = light ? innerH + 2 * sideT : baseT + innerH + lidT;
  const pieces: PalletPiece[] = [];

  const push = (
    x: number,
    y: number,
    z: number,
    l: number,
    w: number,
    h: number,
    role: PalletPiece['role'],
    componentIndex: number,
    label: string,
  ): void => {
    pieces.push({ x, y, z, l, w, h, role, componentIndex, label });
  };

  components.forEach((component, componentIndex) => {
    const quantity = Math.max(1, Math.round(positive(component.quantity, 1)));
    if (component.role === 'topDeck') {
      if (light) {
        push(0, 0, Math.max(0, H - sideT), L, W, sideT, component.role, componentIndex, component.name);
      } else {
        push(0, 0, baseT + innerH, L, W, lidT, component.role, componentIndex, component.name);
      }
      return;
    }
    if (component.role === 'bottomDeck') {
      if (light) {
        push(0, 0, 0, L, W, sideT, component.role, componentIndex, component.name);
      } else {
        push(0, 0, 0, L, W, baseT, component.role, componentIndex, component.name);
      }
      return;
    }
    if (component.role === 'endDeck') {
      const positions = [0, Math.max(0, L - lidT)];
      for (let i = 0; i < quantity; i += 1) {
        push(
          positions[i % positions.length] ?? 0,
          0,
          0,
          lidT,
          W,
          H,
          component.role,
          componentIndex,
          quantity > 1 ? `${component.name} ${i + 1}` : component.name,
        );
      }
      return;
    }
    if (component.role === 'panel' && light) {
      const positions = [0, Math.max(0, W - endT)];
      for (let i = 0; i < quantity; i += 1) {
        push(
          0,
          positions[i % positions.length] ?? 0,
          0,
          L,
          endT,
          H,
          component.role,
          componentIndex,
          quantity > 1 ? `${component.name} ${i + 1}` : component.name,
        );
      }
      return;
    }
    if (component.role === 'panel') {
      const isSide = component.orientation === 'x' || component.name.includes('侧');
      if (isSide) {
        const positions = [0, Math.max(0, W - sideT)];
        for (let i = 0; i < quantity; i += 1) {
          const y = positions[i % positions.length] ?? 0;
          push(
            endT,
            y,
            baseT,
            Math.max(1, L - 2 * endT),
            sideT,
            innerH,
            component.role,
            componentIndex,
            quantity > 1 ? `${component.name} ${i + 1}` : component.name,
          );
        }
        return;
      }
      const positions = [0, Math.max(0, L - endT)];
      for (let i = 0; i < quantity; i += 1) {
        const x = positions[i % positions.length] ?? 0;
        push(
          x,
          0,
          baseT,
          endT,
          W,
          innerH,
          component.role,
          componentIndex,
          quantity > 1 ? `${component.name} ${i + 1}` : component.name,
        );
      }
      return;
    }
    if (component.role === 'steelStrap') {
      const bandT = (width: number): number => Math.max(1.5, Math.round(width * 0.08));
      if (component.orientation === 'y') {
        const band = Math.max(1, component.widthMm);
        const thickness = bandT(band);
        const ys = spread(quantity, 0, W, band);
        ys.forEach((y, index) => {
          const label = quantity > 1 ? `${component.name} ${index + 1}` : component.name;
          push(-thickness, y, -thickness, thickness, band, H + thickness, component.role, componentIndex, `${label} 左竖带`);
          push(L, y, -thickness, thickness, band, H + thickness, component.role, componentIndex, `${label} 右竖带`);
          push(-thickness, y, H, L + thickness * 2, band, thickness, component.role, componentIndex, `${label} 顶带`);
          push(-thickness, y, -thickness, L + thickness * 2, band, thickness, component.role, componentIndex, `${label} 底带`);
        });
        return;
      }
      const band = Math.max(1, component.lengthMm);
      const thickness = bandT(band);
      const xs = spread(quantity, 0, L, band);
      xs.forEach((x, index) => {
        const label = quantity > 1 ? `${component.name} ${index + 1}` : component.name;
        push(x, -thickness, -thickness, band, thickness, H + thickness, component.role, componentIndex, `${label} 前竖带`);
        push(x, W, -thickness, band, thickness, H + thickness, component.role, componentIndex, `${label} 后竖带`);
        push(x, -thickness, H, band, W + thickness * 2, thickness, component.role, componentIndex, `${label} 顶带`);
        push(x, -thickness, -thickness, band, W + thickness * 2, thickness, component.role, componentIndex, `${label} 底带`);
      });
      return;
    }
    push(
      Math.max(0, (L - component.lengthMm) / 2),
      Math.max(0, (W - component.widthMm) / 2),
      baseT,
      component.lengthMm,
      component.widthMm,
      component.heightMm,
      component.role,
      componentIndex,
      component.name,
    );
  });

  return {
    pieces,
    L,
    W,
    H,
    topDeckHeight: light ? sideT : lidT,
    bottomDeckHeight: light ? sideT : baseT,
    forkPocketHeight: Math.max(0, H - (light ? 2 * sideT : lidT + baseT)),
  };
}
