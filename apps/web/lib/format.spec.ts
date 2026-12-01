import { describe, expect, it } from 'vitest';
import { formatAmount, formatQuantity, formatVolume } from './format';

// 展示精度（product/生产与库存.md R-生产-002）：金额 2 位、方量 4 位、吨数与平均成本 3 位，四舍五入。
describe('库存数值展示', () => {
  it('金额保留 2 位、方量 4 位、吨数与平均成本 3 位', () => {
    expect(formatAmount('1145.826000')).toBe('1145.83');
    expect(formatAmount('500')).toBe('500.00');
    expect(formatVolume('1000.000000')).toBe('1000.0000');
    expect(formatVolume('0.00005')).toBe('0.0001');
    expect(formatVolume('0.00004')).toBe('0.0000');
    expect(formatQuantity('1000.000000')).toBe('1000.000');
    expect(formatQuantity('0.0005')).toBe('0.001');
    expect(formatQuantity('0.0004')).toBe('0.000');
  });

  it('负值与空值', () => {
    expect(formatQuantity('-1.0000')).toBe('-1.000');
    expect(formatVolume('-1.0000')).toBe('-1.0000');
    expect(formatAmount('-0.001')).toBe('0.00');
    expect(formatAmount(null)).toBe('—');
    expect(formatQuantity(undefined)).toBe('—');
    expect(formatVolume(null)).toBe('—');
  });
});
