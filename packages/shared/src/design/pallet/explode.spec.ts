import { describe, expect, it } from 'vitest';
import { explodeDirection, explodeOffset, explodeScale } from './explode';

const base = {
  lengthMm: 1200,
  widthMm: 800,
  heightMm: 150,
};

describe('explodeDirection', () => {
  it('面板向上、底板与墩块向下', () => {
    expect(explodeDirection({ ...base, role: 'topDeck', center: [600, 400, 140] })).toEqual([
      0, 0, 1,
    ]);
    expect(explodeDirection({ ...base, role: 'bottomDeck', center: [600, 400, 30] })).toEqual([
      0, 0, -1,
    ]);
    expect(explodeDirection({ ...base, role: 'block', center: [600, 400, 60] })).toEqual([
      0, 0, -1,
    ]);
  });

  it('端板按左右端分离', () => {
    expect(explodeDirection({ ...base, role: 'endDeck', center: [10, 400, 80] })[0]).toBe(-1);
    expect(explodeDirection({ ...base, role: 'endDeck', center: [1190, 400, 80] })[0]).toBe(1);
  });

  it('钢带与面板按径向分离，且方向为单位向量', () => {
    const strap = explodeDirection({
      ...base,
      role: 'steelStrap',
      center: [1200, 400, 80],
    });
    expect(strap[0]).toBeGreaterThan(0);
    expect(strap[2]).toBeGreaterThan(0);
    expect(Math.hypot(...strap)).toBeCloseTo(1, 6);
  });

  it('连接板沿 Z 轴小幅分离，未知角色走径向兜底', () => {
    expect(
      explodeDirection({ ...base, role: 'stringerBoard', center: [600, 400, 80] }),
    ).toEqual([0, 0, 0.35]);
    expect(
      explodeDirection({ ...base, role: 'unknown' as never, center: [600, 400, 80] }),
    ).toEqual([0, 0, 1]);
  });
});

describe('explodeOffset', () => {
  it('0 不偏移、1 按最大尺寸的 34% 偏移', () => {
    const input = { ...base, role: 'topDeck' as const, center: [600, 400, 140] as const };
    expect(explodeOffset(input, 0)).toEqual([0, 0, 0]);
    expect(explodeOffset(input, 1)[2]).toBeCloseTo(explodeScale(1200, 800, 150), 6);
  });

  it('比例被限制在 0–1', () => {
    const input = { ...base, role: 'topDeck' as const, center: [600, 400, 140] as const };
    expect(explodeOffset(input, -1)).toEqual([0, 0, 0]);
    expect(explodeOffset(input, 2)).toEqual(explodeOffset(input, 1));
  });
});
