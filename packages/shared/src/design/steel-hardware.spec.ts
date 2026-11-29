import { describe, expect, it } from 'vitest';
import {
  calcSteelHardwareBom,
  resolveSteelBandWidth,
  steelBandTotalLengthMm,
  steelCornerSpec,
} from './steel-hardware';

const base = {
  outerLengthMm: 1300,
  outerWidthMm: 900,
  outerHeightMm: 1000,
  innerLengthMm: 1276,
  innerWidthMm: 876,
  innerHeightMm: 976,
  strapCount: 4,
};

describe('钢带五金（R-023 / R-024）', () => {
  it('自动带宽按最大外形分档，手动宽度夹取 20–60', () => {
    expect(
      resolveSteelBandWidth({
        outerLengthMm: 1199,
        outerWidthMm: 800,
        outerHeightMm: 900,
        strapWidthMode: 'auto',
      }),
    ).toBe(36);
    expect(
      resolveSteelBandWidth({
        outerLengthMm: 1200,
        outerWidthMm: 800,
        outerHeightMm: 900,
        strapWidthMode: 'auto',
      }),
    ).toBe(42);
    expect(
      resolveSteelBandWidth({
        outerLengthMm: 1200,
        outerWidthMm: 800,
        outerHeightMm: 900,
        strapWidthMode: 'manual',
        strapWidthMm: 10,
      }),
    ).toBe(20);
    expect(
      resolveSteelBandWidth({
        outerLengthMm: 1200,
        outerWidthMm: 800,
        outerHeightMm: 900,
        strapWidthMode: 'manual',
        strapWidthMm: 99,
      }),
    ).toBe(60);
    expect(
      resolveSteelBandWidth({ outerLengthMm: 1200, outerWidthMm: 800, outerHeightMm: 900 }),
    ).toBe(30);
  });

  it('展开总长按横向 / 纵横拆分，0 道为 0', () => {
    expect(steelBandTotalLengthMm({ ...base, strapCount: 0 })).toBe(0);
    expect(steelBandTotalLengthMm(base)).toBe(4 * 2 * (900 + 1000));
    expect(steelBandTotalLengthMm({ ...base, strapCount: 5, strapDirection: 'both' })).toBe(
      3 * 2 * (900 + 1000) + 2 * 2 * (1300 + 1000),
    );
    expect(steelBandTotalLengthMm({ ...base, strapCount: 9 })).toBe(6 * 2 * (900 + 1000));
  });

  it('护角按箱体体积分 30 / 40 / 50 三档', () => {
    expect(steelCornerSpec(500, 400, 400, 480, 380, 380).sideMm).toBe(30);
    expect(steelCornerSpec(1400, 1000, 1200, 1376, 976, 1176).sideMm).toBe(40);
    expect(steelCornerSpec(2000, 1600, 1800, 1976, 1576, 1776).sideMm).toBe(50);
  });

  it('折叠钢边追加铰链，护角 / 起吊护铁可关闭，0 道返回空', () => {
    expect(calcSteelHardwareBom({ ...base, strapCount: 0 })).toEqual([]);

    const folded = calcSteelHardwareBom({
      ...base,
      foldSteel: true,
      cornerGuard: false,
      liftIron: false,
    });
    expect(folded.map((item) => item.name)).toEqual(['扣舌', '铰链（折叠钢带）']);
    expect(folded[1]?.weightKg).toBe(0);

    const plain = calcSteelHardwareBom({ ...base, foldSteel: false });
    expect(plain.map((item) => item.name)).toContain('护角（L 型角铁）');
    expect(plain.map((item) => item.name)).toContain('起吊护铁');

    expect(calcSteelHardwareBom({ ...base, tonguePitchMm: 10 })[0]?.spec).toContain('间距 50 mm');
    expect(calcSteelHardwareBom({ ...base, tonguePitchMm: 999 })[0]?.spec).toContain('间距 150 mm');
  });
});
