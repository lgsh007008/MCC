import type { PalletComponentInput, PalletMaterialLike } from './schemas';
import { describePartSource, type PartSourceInfo } from '../overrides';

// 托盘木材料单（design/包装设计.md §5.1）：只算材料与加工，不含报价、税与毛利。

export type BomMaterialKind = 'solid' | 'engineered' | 'panel' | 'other';
export type BomUsageUnit = 'm' | 'm²' | 'm³' | '件';

export const MATERIAL_KIND_LABELS: Record<BomMaterialKind, string> = {
  solid: '实木',
  engineered: '工程木',
  panel: '板材',
  other: '五金 / 其他',
};

export const MATERIAL_KIND_UNITS: Record<BomMaterialKind, BomUsageUnit> = {
  solid: 'm',
  engineered: 'm³',
  panel: 'm²',
  other: '件',
};

const MATERIAL_KIND_BY_CODE: Record<string, BomMaterialKind> = {
  pine: 'solid',
  'radiata-pine': 'solid',
  spruce: 'solid',
  fir: 'solid',
  sugi: 'solid',
  'douglas-fir': 'solid',
  poplar: 'solid',
  eucalyptus: 'solid',
  hardwood: 'solid',
  plywood: 'panel',
  lvl: 'engineered',
  'steel-strap': 'other',
};

export function materialKindOfCode(code: string): BomMaterialKind {
  return MATERIAL_KIND_BY_CODE[code] ?? 'other';
}

export function materialKindOf(material: PalletMaterialLike): BomMaterialKind {
  return material.kind ?? materialKindOfCode(material.code);
}

export interface PalletBomItem {
  componentIndex: number;
  name: string;
  materialCode: string;
  materialName: string;
  spec: string;
  quantity: number;
  materialKind: BomMaterialKind;
  usageNet: number;
  usageUnit: BomUsageUnit;
  netVolumeM3: number;
  grossVolumeM3: number;
  weightKg: number;
  pricePerM3: number;
  materialCost: number;
  processCost: number;
  sourceText: string;
  basisText: string;
}

export interface PalletBomKindSummary {
  kind: BomMaterialKind;
  label: string;
  usageNet: number;
  usageUnit: BomUsageUnit;
  netVolumeM3: number;
  materialCost: number;
  items: number;
}

/** 非几何件（钢带五金等）的 BOM 追加行：按件计量、重量显式给出。 */
export interface PalletBomExtraInput {
  name: string;
  spec: string;
  quantity: number;
  weightKg: number;
  basisText: string;
  materialCode?: string;
  materialName?: string;
}

export interface PalletBom {
  items: PalletBomItem[];
  netVolumeM3: number;
  grossVolumeM3: number;
  weightKg: number;
  materialCost: number;
  processCost: number;
  byMaterialKind: PalletBomKindSummary[];
}

const round = (value: number, digits: number): number => {
  const factor = 10 ** digits;
  return Math.round((value + Number.EPSILON) * factor) / factor;
};

const usageNetOf = (
  kind: BomMaterialKind,
  component: PalletComponentInput,
  quantity: number,
  netVolumeM3: number,
): number => {
  if (kind === 'solid') return (component.lengthMm * quantity) / 1000;
  if (kind === 'panel') return (component.lengthMm * component.widthMm * quantity) / 1e6;
  if (kind === 'engineered') return netVolumeM3;
  return quantity;
};

export function calcPalletBom(
  components: PalletComponentInput[],
  materials: PalletMaterialLike[],
  sources?: PartSourceInfo[],
  extras?: PalletBomExtraInput[],
): PalletBom {
  const fallback: PalletMaterialLike = {
    code: 'unknown',
    name: '未知材料',
    densityKgM3: 0,
    pricePerM3: 0,
    fumigation: false,
    color: '#9eaa9f',
    kind: 'other',
  };

  const items = components.map((component, componentIndex) => {
    const material = materials.find((item) => item.code === component.materialCode) ?? fallback;
    const quantity = Math.max(1, Math.round(component.quantity));
    const materialKind = materialKindOf(material);
    const netVolumeM3 = (component.lengthMm * component.widthMm * component.heightMm * quantity) / 1e9;
    const wastePct = Math.max(0, component.wastePct ?? material.wastePct ?? 0);
    const grossVolumeM3 = netVolumeM3 * (1 + wastePct);
    const pricePerM3 = component.priceOverride > 0 ? component.priceOverride : material.pricePerM3;
    const source = describePartSource(sources?.[componentIndex]);
    return {
      componentIndex,
      name: component.name,
      materialCode: component.materialCode,
      materialName: material.name,
      spec: `${component.lengthMm}×${component.widthMm}×${component.heightMm} mm`,
      quantity,
      materialKind,
      usageNet: round(usageNetOf(materialKind, component, quantity, netVolumeM3), 4),
      usageUnit: MATERIAL_KIND_UNITS[materialKind],
      netVolumeM3: round(netVolumeM3, 5),
      grossVolumeM3: round(grossVolumeM3, 5),
      weightKg: round(grossVolumeM3 * material.densityKgM3, 1),
      pricePerM3: round(pricePerM3, 2),
      materialCost: round(grossVolumeM3 * pricePerM3, 2),
      processCost: round(quantity * Math.max(0, component.processCost), 2),
      sourceText: source.sourceText,
      basisText: source.basisText,
    };
  });

  const extraItems: PalletBomItem[] = (extras ?? []).map((extra) => {
    const quantity = Math.max(1, Math.round(extra.quantity));
    return {
      componentIndex: -1,
      name: extra.name,
      materialCode: extra.materialCode ?? 'steel-strap',
      materialName: extra.materialName ?? '钢带五金',
      spec: extra.spec,
      quantity,
      materialKind: 'other',
      usageNet: quantity,
      usageUnit: '件',
      netVolumeM3: 0,
      grossVolumeM3: 0,
      weightKg: round(extra.weightKg, 1),
      pricePerM3: 0,
      materialCost: 0,
      processCost: 0,
      sourceText: '派生',
      basisText: extra.basisText,
    };
  });
  const allItems = [...items, ...extraItems];

  const byMaterialKind = (['solid', 'engineered', 'panel', 'other'] as BomMaterialKind[])
    .map((kind) => {
      const group = allItems.filter((item) => item.materialKind === kind);
      return {
        kind,
        label: MATERIAL_KIND_LABELS[kind],
        usageNet: round(group.reduce((sum, item) => sum + item.usageNet, 0), 4),
        usageUnit: MATERIAL_KIND_UNITS[kind],
        netVolumeM3: round(group.reduce((sum, item) => sum + item.netVolumeM3, 0), 5),
        materialCost: round(group.reduce((sum, item) => sum + item.materialCost, 0), 2),
        items: group.length,
      };
    })
    .filter((group) => group.items > 0);

  return {
    items: allItems,
    netVolumeM3: round(allItems.reduce((sum, item) => sum + item.netVolumeM3, 0), 5),
    grossVolumeM3: round(allItems.reduce((sum, item) => sum + item.grossVolumeM3, 0), 5),
    weightKg: round(allItems.reduce((sum, item) => sum + item.weightKg, 0), 1),
    materialCost: round(allItems.reduce((sum, item) => sum + item.materialCost, 0), 2),
    processCost: round(allItems.reduce((sum, item) => sum + item.processCost, 0), 2),
    byMaterialKind,
  };
}
