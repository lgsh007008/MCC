export type SettlementMode = 'credit' | 'settled';

export interface SettlementAmountInput {
  /** 当前结算方式；赊账 / 赊购时不产生金额 */
  mode: SettlementMode;
  /** 当前单据合计（随明细与金额实时变化） */
  total: string;
  /** 编辑态载入的已保存金额；新建时为空 */
  initialAmount?: string | null;
  /** 用户是否手动改过金额输入框 */
  touched: boolean;
  /** 金额输入框当前值 */
  inputAmount: string;
}

/**
 * 结算金额在表单中的取值（销售单实收 / 采购单实付共用）：
 * - 赊账 / 赊购：不产生金额；
 * - 用户改过：采用输入值；
 * - 未改过：编辑态沿用已保存金额，新建态默认等于合计。
 *
 * 编辑态不能无条件取合计，否则只改备注保存也会把抹零 / 预收金额覆盖掉。
 */
export function settlementAmountValue({
  mode,
  total,
  initialAmount,
  touched,
  inputAmount,
}: SettlementAmountInput): string {
  if (mode !== 'settled') {
    return '';
  }
  if (touched) {
    return inputAmount;
  }
  const saved = (initialAmount ?? '').trim();
  return saved === '' ? total : saved;
}
