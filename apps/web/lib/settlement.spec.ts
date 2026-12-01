import { describe, expect, it } from 'vitest';
import { settlementAmountValue } from './settlement';

describe('settlementAmountValue', () => {
  it('赊账 / 赊购不产生金额', () => {
    expect(
      settlementAmountValue({
        mode: 'credit',
        total: '600.00',
        initialAmount: '580.00',
        touched: false,
        inputAmount: '580.00',
      }),
    ).toBe('');
  });

  it('新建现结未改过时默认等于合计', () => {
    expect(
      settlementAmountValue({
        mode: 'settled',
        total: '600.00',
        initialAmount: null,
        touched: false,
        inputAmount: '',
      }),
    ).toBe('600.00');
  });

  it('编辑现结未改过时沿用已保存金额，即使合计变化', () => {
    expect(
      settlementAmountValue({
        mode: 'settled',
        total: '700.00',
        initialAmount: '580.00',
        touched: false,
        inputAmount: '580.00',
      }),
    ).toBe('580.00');
  });

  it('编辑态已保存金额为空时回落到合计（例如赊账改为现结）', () => {
    expect(
      settlementAmountValue({
        mode: 'settled',
        total: '600.00',
        initialAmount: '',
        touched: false,
        inputAmount: '',
      }),
    ).toBe('600.00');
  });

  it('用户改过后采用输入值', () => {
    expect(
      settlementAmountValue({
        mode: 'settled',
        total: '600.00',
        initialAmount: '580.00',
        touched: true,
        inputAmount: '560.00',
      }),
    ).toBe('560.00');
  });

  it('用户清空输入时保持空值，交由表单校验提示', () => {
    expect(
      settlementAmountValue({
        mode: 'settled',
        total: '600.00',
        initialAmount: '580.00',
        touched: true,
        inputAmount: '',
      }),
    ).toBe('');
  });

  it('已保存金额前后空格不影响判断', () => {
    expect(
      settlementAmountValue({
        mode: 'settled',
        total: '600.00',
        initialAmount: '  580.00  ',
        touched: false,
        inputAmount: '',
      }),
    ).toBe('580.00');
  });
});
