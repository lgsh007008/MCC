import type { PalletBomExtraInput } from './pallet/bom';

// 钢带箱五金（product/包装设计.md R-023 / design/包装设计.md §4.6）：
// 钢带本体仍是几何构件；扣舌 / 护角 / 起吊护铁只进 BOM，按件计重，不生成几何。

export interface SteelBandWidthParams {
  outerLengthMm: number;
  outerWidthMm: number;
  outerHeightMm: number;
  strapWidthMode?: 'auto' | 'manual';
  strapWidthMm?: number;
}

export interface SteelHardwareParams {
  outerLengthMm: number;
  outerWidthMm: number;
  outerHeightMm: number;
  innerLengthMm: number;
  innerWidthMm: number;
  innerHeightMm: number;
  strapCount: number;
  strapDirection?: 'horizontal' | 'both';
  tonguePitchMm?: number;
  cornerGuard?: boolean;
  liftIron?: boolean;
  /** 折叠钢边：钢带兼铰链 4 处 */
  foldSteel?: boolean;
}

export const STEEL_HARDWARE_DEFAULTS = {
  /** 扣舌间距上限（mm） */
  tonguePitchMm: 150,
  /** 扣舌单件重量（kg） */
  tongueWeightKg: 0.0005,
  /** 护角单件重量（kg） */
  cornerWeightKg: 0.12,
  /** 起吊护铁单件重量（kg） */
  liftWeightKg: 0.5,
  /** 起吊护铁规格（mm） */
  liftSpec: '60×40×2',
} as const;

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, Math.round(Number.isFinite(value) ? value : min)));

const positive = (value: number): number => (Number.isFinite(value) && value > 0 ? value : 0);

/** 钢带宽度：自动按箱体最大外形尺寸取 36 / 42 mm；手动 20–60 mm。 */
export function resolveSteelBandWidth(params: SteelBandWidthParams): number {
  if (params.strapWidthMode === 'auto') {
    const maxSize = Math.max(
      positive(params.outerLengthMm),
      positive(params.outerWidthMm),
      positive(params.outerHeightMm),
    );
    return maxSize >= 1200 ? 42 : 36;
  }
  return clamp(params.strapWidthMm ?? 30, 20, 60);
}

/** 钢带展开总长：横向每道 2 ×（外宽 + 外高），纵向每道 2 ×（外长 + 外高）。 */
export function steelBandTotalLengthMm(params: SteelHardwareParams): number {
  const count = Math.max(0, Math.min(6, Math.round(params.strapCount)));
  if (count === 0) return 0;
  const both = params.strapDirection === 'both';
  const horizontal = both ? Math.ceil(count / 2) : count;
  const longitudinal = both ? Math.floor(count / 2) : 0;
  const L = positive(params.outerLengthMm);
  const W = positive(params.outerWidthMm);
  const H = positive(params.outerHeightMm);
  return horizontal * 2 * (W + H) + longitudinal * 2 * (L + H);
}

/** 护角按箱体体积（in³）分档；返回边长与厚度（mm）。 */
export function steelCornerSpec(
  outerLengthMm: number,
  outerWidthMm: number,
  outerHeightMm: number,
  innerLengthMm: number,
  innerWidthMm: number,
  innerHeightMm: number,
): { sideMm: number; thicknessMm: number } {
  const outerVolume = positive(outerLengthMm) * positive(outerWidthMm) * positive(outerHeightMm);
  const innerVolume = positive(innerLengthMm) * positive(innerWidthMm) * positive(innerHeightMm);
  const volumeIn3 = Math.max(0, outerVolume - innerVolume) / 16387.064;
  if (volumeIn3 < 3000) return { sideMm: 30, thicknessMm: 0.8 };
  if (volumeIn3 < 8000) return { sideMm: 40, thicknessMm: 1.0 };
  return { sideMm: 50, thicknessMm: 1.2 };
}

/** 钢带五金 BOM 行；钢带道数为 0 时返回空数组。 */
export function calcSteelHardwareBom(params: SteelHardwareParams): PalletBomExtraInput[] {
  const count = Math.max(0, Math.min(6, Math.round(params.strapCount)));
  if (count === 0) return [];
  const pitch = clamp(params.tonguePitchMm ?? STEEL_HARDWARE_DEFAULTS.tonguePitchMm, 50, 150);
  const totalLength = steelBandTotalLengthMm(params);
  const tongueCount = Math.max(1, Math.ceil(totalLength / pitch));

  const items: PalletBomExtraInput[] = [
    {
      name: '扣舌',
      spec: `钢带扣舌 · 间距 ${pitch} mm`,
      quantity: tongueCount,
      weightKg: tongueCount * STEEL_HARDWARE_DEFAULTS.tongueWeightKg,
      basisText: '扣舌数量 = 钢带展开总长 ÷ 扣舌间距，向上取整',
    },
  ];

  if (params.foldSteel) {
    items.push({
      name: '铰链（折叠钢带）',
      spec: '折叠钢带兼铰链 · 45° 切边',
      quantity: 4,
      weightKg: 0,
      basisText: 'P / PS 折叠钢边：钢带兼铰链 4 处，重量含在钢带内',
    });
  }

  if (params.cornerGuard !== false) {
    const corner = steelCornerSpec(
      params.outerLengthMm,
      params.outerWidthMm,
      params.outerHeightMm,
      params.innerLengthMm,
      params.innerWidthMm,
      params.innerHeightMm,
    );
    items.push({
      name: '护角（L 型角铁）',
      spec: `${corner.sideMm}×${corner.sideMm}×${corner.thicknessMm} mm`,
      quantity: 8,
      weightKg: 8 * STEEL_HARDWARE_DEFAULTS.cornerWeightKg,
      basisText: '护角 8 件，按箱体体积分档（JB/T 5990 参考）',
    });
  }

  if (params.liftIron !== false) {
    items.push({
      name: '起吊护铁',
      spec: `${STEEL_HARDWARE_DEFAULTS.liftSpec} mm`,
      quantity: 4,
      weightKg: 4 * STEEL_HARDWARE_DEFAULTS.liftWeightKg,
      basisText: '起吊护铁 4 件（JB/T 5990 参考）',
    });
  }

  return items;
}
