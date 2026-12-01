import { describe, expect, it } from 'vitest';
import { bomToCsv, cuttingToCsv } from './design/csv';
import { calcPalletBom } from './design/pallet/bom';
import { PALLET_DEFAULT_MATERIALS, palletTemplateComponents } from './design/pallet/templates';

const parts = palletTemplateComponents('block', 1200, 800);
const bom = calcPalletBom(parts, PALLET_DEFAULT_MATERIALS);

describe('CSV 导出', () => {
  it('BOM CSV 带 BOM 头、合计与转义', () => {
    const csv = bomToCsv([{ unitName: '托盘, A', unitType: '托盘', bom }]);
    expect(csv.charCodeAt(0)).toBe(0xfeff);
    expect(csv).toContain('单元类型');
    expect(csv).toContain('净用量');
    expect(csv).toContain('材料类型');
    expect(csv).toContain('来源');
    expect(csv).toContain('依据');
    expect(csv).toContain('"托盘, A"');
    expect(csv).toContain('本单元合计');
    expect(csv).toContain('全部单元合计');
    expect(csv).toContain(bom.netVolumeM3.toFixed(5));
    expect(csv.split('\r\n')[0]!.split(',')).toHaveLength(17);
  });

  it('BOM CSV 制作数量放大制作合计', () => {
    const csv = bomToCsv([{ unitName: '托盘', unitType: '托盘', productionQuantity: 3, bom }]);
    const row = csv.split('\r\n').find((line) => line.includes('制作合计'));
    expect(row).toBeDefined();
    const cells = row!.split(',');
    expect(cells[2]).toBe('3');
    expect(cells[10]).toBe((bom.netVolumeM3 * 3).toFixed(5));
    expect(cells[12]).toBe((bom.weightKg * 3).toFixed(1));
  });

  it('开料 CSV 按损耗计算采购数量', () => {
    const csv = cuttingToCsv([{ unitName: '托盘', unitType: '托盘', parts }]);
    expect(csv).toContain('采购数量');
    expect(csv).toContain('损耗(%)');
    expect(csv.split('\r\n').length).toBeGreaterThan(parts.length);
  });
});
