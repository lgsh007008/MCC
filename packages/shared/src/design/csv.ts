import type { PalletBom } from './pallet/bom';
import { MATERIAL_KIND_LABELS } from './pallet/bom';
import type { PalletComponentInput } from './pallet/schemas';

// CSV 导出（design/包装设计.md §5）：BOM 与开料清单。
// 纯字符串生成，浏览器下载；首行带 BOM，便于 Excel 正确识别中文。

export interface BomCsvUnit {
  unitName: string;
  unitType: string;
  productionQuantity?: number;
  bom: PalletBom;
}

export interface CuttingCsvUnit {
  unitName: string;
  unitType: string;
  parts: PalletComponentInput[];
}

const escapeCell = (value: string | number): string => {
  const text = String(value);
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
};

const csvLine = (cells: Array<string | number>): string => cells.map(escapeCell).join(',');

const BOM_HEADERS = [
  '单元',
  '单元类型',
  '制作数量',
  '构件',
  '材料',
  '规格',
  '数量',
  '净用量',
  '单位',
  '材料类型',
  '净体积(m³)',
  '采购体积(m³)',
  '重量(kg)',
  '材料费(元)',
  '加工费(元)',
  '来源',
  '依据',
];

export function bomToCsv(units: BomCsvUnit[]): string {
  const lines: string[] = [csvLine(BOM_HEADERS)];
  for (const unit of units) {
    for (const item of unit.bom.items) {
      lines.push(
        csvLine([
          unit.unitName,
          unit.unitType,
          Math.max(1, Math.round(unit.productionQuantity ?? 1)),
          item.name,
          item.materialName,
          item.spec,
          item.quantity,
          item.usageNet,
          item.usageUnit,
          MATERIAL_KIND_LABELS[item.materialKind],
          item.netVolumeM3.toFixed(5),
          item.grossVolumeM3.toFixed(5),
          item.weightKg.toFixed(1),
          item.materialCost.toFixed(2),
          item.processCost.toFixed(2),
          item.sourceText,
          item.basisText,
        ]),
      );
    }
    const quantity = Math.max(1, Math.round(unit.productionQuantity ?? 1));
    lines.push(
      csvLine([
        unit.unitName,
        unit.unitType,
        quantity,
        '本单元合计',
        '',
        '',
        '',
        '',
        '',
        '',
        unit.bom.netVolumeM3.toFixed(5),
        unit.bom.grossVolumeM3.toFixed(5),
        unit.bom.weightKg.toFixed(1),
        unit.bom.materialCost.toFixed(2),
        unit.bom.processCost.toFixed(2),
        '',
        '',
      ]),
    );
    if (quantity > 1) {
      lines.push(
        csvLine([
          unit.unitName,
          unit.unitType,
          quantity,
          '制作合计',
          '',
          '',
          '',
          '',
          '',
          '',
          (unit.bom.netVolumeM3 * quantity).toFixed(5),
          (unit.bom.grossVolumeM3 * quantity).toFixed(5),
          (unit.bom.weightKg * quantity).toFixed(1),
          (unit.bom.materialCost * quantity).toFixed(2),
          (unit.bom.processCost * quantity).toFixed(2),
          '',
          '',
        ]),
      );
    }
  }
  const totals = units.reduce(
    (acc, unit) => {
      const quantity = Math.max(1, Math.round(unit.productionQuantity ?? 1));
      return {
        netVolumeM3: acc.netVolumeM3 + unit.bom.netVolumeM3 * quantity,
        grossVolumeM3: acc.grossVolumeM3 + unit.bom.grossVolumeM3 * quantity,
        weightKg: acc.weightKg + unit.bom.weightKg * quantity,
        materialCost: acc.materialCost + unit.bom.materialCost * quantity,
        processCost: acc.processCost + unit.bom.processCost * quantity,
      };
    },
    { netVolumeM3: 0, grossVolumeM3: 0, weightKg: 0, materialCost: 0, processCost: 0 },
  );
  lines.push(
    csvLine([
      '',
      '',
      '',
      '全部单元合计',
      '',
      '',
      '',
      '',
      '',
      '',
      totals.netVolumeM3.toFixed(5),
      totals.grossVolumeM3.toFixed(5),
      totals.weightKg.toFixed(1),
      totals.materialCost.toFixed(2),
      totals.processCost.toFixed(2),
      '',
      '',
    ]),
  );
  return `\uFEFF${lines.join('\r\n')}\r\n`;
}

const CUTTING_HEADERS = [
  '单元',
  '单元类型',
  '构件',
  '材料',
  '长(mm)',
  '宽(mm)',
  '厚(mm)',
  '数量',
  '损耗(%)',
  '采购数量',
];

export function cuttingToCsv(units: CuttingCsvUnit[]): string {
  const lines: string[] = [csvLine(CUTTING_HEADERS)];
  for (const unit of units) {
    for (const part of unit.parts) {
      const purchaseQuantity = Math.ceil(
        Math.max(0, part.quantity) * (1 + Math.max(0, part.wastePct)),
      );
      lines.push(
        csvLine([
          unit.unitName,
          unit.unitType,
          part.name,
          part.materialCode,
          part.lengthMm,
          part.widthMm,
          part.heightMm,
          part.quantity,
          (part.wastePct * 100).toFixed(1),
          purchaseQuantity,
        ]),
      );
    }
  }
  return `\uFEFF${lines.join('\r\n')}\r\n`;
}
