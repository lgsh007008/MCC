import { describe, expect, it } from 'vitest';
import {
  buildCuttingPlan,
  cuttingPlanToCsv,
  cuttingPlanToDxf,
  DEFAULT_CUTTING_SETTINGS,
  planPanelSplit,
} from './cutting';
import type { PalletComponentInput } from './pallet/schemas';

const part = (patch: Partial<PalletComponentInput>): PalletComponentInput => ({
  role: 'panel',
  name: '构件',
  materialCode: 'pine',
  orientation: 'x',
  lengthMm: 1000,
  widthMm: 90,
  heightMm: 20,
  quantity: 1,
  wastePct: 0.08,
  processCost: 0,
  priceOverride: 0,
  ...patch,
});

describe('开料排版', () => {
  it('实木按截面分组套裁，输出余料与组合', () => {
    const plan = buildCuttingPlan([
      part({ name: '滑木', role: 'runner', lengthMm: 1200, widthMm: 90, heightMm: 90, quantity: 3 }),
    ]);
    expect(plan.wood).toHaveLength(1);
    expect(plan.wood[0]!.spec).toBe('90×90');
    expect(plan.wood[0]!.pieces).toHaveLength(3);
    expect(plan.wood[0]!.utilization).toBeGreaterThan(0.8);
    expect(plan.wood[0]!.combo).toContain('3×1200');
  });

  it('超原料长度显式报错并给分段建议', () => {
    const plan = buildCuttingPlan(
      [part({ name: '长梁', lengthMm: 5000, widthMm: 90, heightMm: 90 })],
      { stockLengthMm: 4000 },
    );
    expect(plan.wood[0]!.error).toBe(true);
    expect(plan.wood[0]!.utilization).toBeNull();
    expect(plan.wood[0]!.suggestion).toContain('超原料');
  });

  it('板材按原板排样，允许旋转并输出刀路', () => {
    const plan = buildCuttingPlan([
      part({ name: '侧板', role: 'panel', materialCode: 'plywood', lengthMm: 1200, widthMm: 600, heightMm: 12 }),
      part({ name: '底板', role: 'bottomDeck', materialCode: 'plywood', lengthMm: 1200, widthMm: 800, heightMm: 12 }),
    ]);
    expect(plan.panels).toHaveLength(1);
    expect(plan.panels[0]!.items).toHaveLength(2);
    expect(plan.panels[0]!.utilization).toBeGreaterThan(0.5);
    expect(plan.registers).toHaveLength(2);
  });

  it('超原板按最少块数拆分并提示', () => {
    const split = planPanelSplit(2600, 1300, 2440, 1220);
    expect(split.n * split.m).toBe(3);
    const plan = buildCuttingPlan(
      [
        part({
          name: '超板',
          role: 'panel',
          materialCode: 'plywood',
          lengthMm: 2600,
          widthMm: 1300,
          heightMm: 12,
        }),
      ],
    );
    expect(plan.splitAlerts).toHaveLength(1);
    expect(plan.registers[0]!.count).toBe(3);
    expect(plan.panels.length).toBeGreaterThan(0);
  });

  it('导出 CSV / DXF', () => {
    const plan = buildCuttingPlan([
      part({ name: '侧板', role: 'panel', materialCode: 'plywood', lengthMm: 1200, widthMm: 600, heightMm: 12 }),
    ], DEFAULT_CUTTING_SETTINGS);
    const csv = cuttingPlanToCsv(plan, '木箱', 'CRATE');
    expect(csv.charCodeAt(0)).toBe(0xfeff);
    expect(csv).toContain('分件对应');
    expect(csv).toContain('汇总');
    const dxf = cuttingPlanToDxf(plan);
    expect(dxf).toContain('ENTITIES');
    expect(dxf).toContain('\nSHEET\n');
    expect(dxf).toContain('\nPIECE\n');
    expect(dxf).toContain('\nEOF\n');
  });
});
