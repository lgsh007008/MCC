import { describe, expect, it } from 'vitest';
import { calcPalletBom } from './bom';
import type { PalletComponentInput } from './schemas';
import { PALLET_DEFAULT_MATERIALS } from './templates';

const component: PalletComponentInput = {
  role: 'topDeck',
  name: '面板',
  materialCode: 'pine',
  orientation: 'x',
  lengthMm: 1200,
  widthMm: 90,
  heightMm: 20,
  quantity: 5,
  wastePct: 0.08,
  processCost: 1.5,
  priceOverride: 0,
};

describe('calcPalletBom', () => {
  it('按净体积、损耗、密度与单价逐项计算', () => {
    const bom = calcPalletBom([component], PALLET_DEFAULT_MATERIALS);
    expect(bom.items).toHaveLength(1);
    expect(bom.items[0]!.netVolumeM3).toBe(0.0108);
    expect(bom.items[0]!.grossVolumeM3).toBe(0.01166);
    expect(bom.items[0]!.weightKg).toBe(5.8);
    expect(bom.items[0]!.materialCost).toBe(21.58);
    expect(bom.items[0]!.processCost).toBe(7.5);
    expect(bom.netVolumeM3).toBe(0.0108);
    expect(bom.grossVolumeM3).toBe(0.01166);
    expect(bom.materialCost).toBe(21.58);
    expect(bom.processCost).toBe(7.5);
  });

  it('单价覆盖只影响本行', () => {
    const bom = calcPalletBom(
      [{ ...component, priceOverride: 3000 }],
      PALLET_DEFAULT_MATERIALS,
    );
    expect(bom.items[0]!.pricePerM3).toBe(3000);
    expect(bom.items[0]!.materialCost).toBe(34.99);
  });

  it('未知材料按零成本兜底，不抛错', () => {
    const bom = calcPalletBom(
      [{ ...component, materialCode: 'unknown' }],
      PALLET_DEFAULT_MATERIALS,
    );
    expect(bom.items[0]!.materialName).toBe('未知材料');
    expect(bom.materialCost).toBe(0);
  });

  it('净用量按材料类型计量，并汇总到材料类型', () => {
    const bom = calcPalletBom([component], PALLET_DEFAULT_MATERIALS);
    expect(bom.items[0]!.materialKind).toBe('solid');
    expect(bom.items[0]!.usageNet).toBe(6);
    expect(bom.items[0]!.usageUnit).toBe('m');
    expect(bom.byMaterialKind).toEqual([
      expect.objectContaining({ kind: 'solid', usageNet: 6, usageUnit: 'm', items: 1 }),
    ]);
  });

  it('板材净用量按平方米，来源与依据从构件来源派生', () => {
    const bom = calcPalletBom(
      [
        {
          ...component,
          role: 'plywood',
          materialCode: 'plywood',
          widthMm: 800,
          quantity: 1,
        },
      ],
      PALLET_DEFAULT_MATERIALS,
      [{ source: 'manual', changedFields: ['quantity'], reason: 'diff' }],
    );
    expect(bom.items[0]!.materialKind).toBe('panel');
    expect(bom.items[0]!.usageNet).toBe(0.96);
    expect(bom.items[0]!.usageUnit).toBe('m²');
    expect(bom.items[0]!.sourceText).toBe('手动');
    expect(bom.items[0]!.basisText).toContain('数量');
  });
});
