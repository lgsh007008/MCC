import {
  buildCrateGeometry,
  buildPalletGeometry,
  calcPalletBom,
  CRATE_DEFAULT_PARAMS,
  deriveCrateOuter,
  deriveCrateParts,
  PALLET_DEFAULT_MATERIALS,
  palletTemplateComponents,
  type PalletBom,
  type PalletComponentInput,
  type PalletGeometry,
  type PalletTemplateType,
} from '@mcc/shared';

// 公开落地页的演示模型（design/落地页.md §3）：
// 与工作台共用共享几何 / BOM 纯函数，不调接口、不落库、不生成方案编号。
// 托盘与木箱走同一份 DemoModel，2D / 3D / 构件清单共用渲染链。

export type DemoProduct = 'pallet' | 'crate';
export type DemoTemplate = Exclude<PalletTemplateType, 'custom'>;

export const DEMO_PRODUCT_LABELS: Record<DemoProduct, string> = {
  pallet: '托盘',
  crate: '木箱',
};

export const DEMO_LENGTH_RANGE = { min: 600, max: 2400, step: 50 };
export const DEMO_WIDTH_RANGE = { min: 600, max: 2400, step: 50 };
export const DEMO_INNER_HEIGHT_RANGE = { min: 400, max: 2400, step: 50 };

export const DEMO_CRATE_DEFAULTS = {
  innerLengthMm: 1200,
  innerWidthMm: 800,
  innerHeightMm: 900,
} as const;

export interface DemoModel {
  geometry: PalletGeometry;
  bom: PalletBom;
  /** 构件输入（含名称 / 材料 / 尺寸 / 数量），迷你工作台的构件清单直接引用 */
  components: PalletComponentInput[];
}

export function buildDemoPallet(
  template: DemoTemplate,
  lengthMm: number,
  widthMm: number,
): DemoModel {
  const components = palletTemplateComponents(template, lengthMm, widthMm);
  return {
    components,
    geometry: buildPalletGeometry({ lengthMm, widthMm, templateType: template }, components),
    bom: calcPalletBom(components, PALLET_DEFAULT_MATERIALS),
  };
}

/** 木箱演示：普通木箱 G 型，按内长 / 内宽 / 内高派生外尺寸、构件与几何。 */
export function buildDemoCrate(
  innerLengthMm: number,
  innerWidthMm: number,
  innerHeightMm: number,
): DemoModel {
  const params = {
    ...CRATE_DEFAULT_PARAMS,
    innerLengthMm,
    innerWidthMm,
    innerHeightMm,
  };
  const components = deriveCrateParts(params);
  const outer = deriveCrateOuter(params);
  return {
    components,
    geometry: buildCrateGeometry(
      {
        outerLengthMm: outer.lengthMm,
        outerWidthMm: outer.widthMm,
        innerHeightMm,
        thicknessMm: params.thicknessMm,
        bottomThicknessMm: params.bottomThicknessMm,
        baseHeightMm: params.baseHeightMm,
        frameThicknessMm: params.frameThicknessMm,
      },
      components,
    ),
    bom: calcPalletBom(components, PALLET_DEFAULT_MATERIALS),
  };
}

/** 演示数字统一按中文千分位展示，固定小数位避免数字跳动 */
export function formatDemoNumber(value: number, digits: number): string {
  return value.toLocaleString('zh-CN', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}
