import { describe, expect, it } from 'vitest';
import {
  GROUP_STANDARD_STAGE_ORDER,
  calcGroupStandardContribution,
  formatGroupStandardContribution,
  suggestGroupStandardCode,
} from './group-standard.calc';
import {
  groupStandardAssociationInputSchema,
  groupStandardMemberInputSchema,
  groupStandardOpinionInputSchema,
} from './group-standard.schemas';

// 团标共享纯函数（design/团标.md §12）：阶段标签、贡献度与标准编号建议。

describe('阶段', () => {
  it('8 阶段顺序固定', () => {
    expect(GROUP_STANDARD_STAGE_ORDER).toHaveLength(8);
    expect(GROUP_STANDARD_STAGE_ORDER[0]).toBe('topic_planning');
    expect(GROUP_STANDARD_STAGE_ORDER[7]).toBe('published');
  });
});

describe('贡献度', () => {
  it('公式为 min(5.0, 3 + 0.4 × 项目数 + 0.1 × 意见数)，保留一位小数', () => {
    expect(calcGroupStandardContribution(0, 0)).toBe(3);
    expect(calcGroupStandardContribution(2, 3)).toBe(4.1);
    expect(calcGroupStandardContribution(10, 10)).toBe(5);
  });

  it('0 项目 0 意见显示「—」，其余保留一位小数', () => {
    expect(formatGroupStandardContribution(3, 0, 0)).toBe('—');
    expect(formatGroupStandardContribution(4.1, 2, 3)).toBe('4.1');
  });
});

describe('标准编号建议', () => {
  it('按协会代码与年份递增 3 位流水', () => {
    expect(suggestGroupStandardCode('HLW', 2026, [])).toBe('T/HLW 001—2026');
    expect(
      suggestGroupStandardCode('HLW', 2026, ['T/HLW 001—2026', 'T/HLW 007—2026', 'T/HLW 009—2025']),
    ).toBe('T/HLW 008—2026');
  });

  it('无协会代码不生成建议', () => {
    expect(suggestGroupStandardCode(null, 2026, [])).toBeNull();
    expect(suggestGroupStandardCode('  ', 2026, [])).toBeNull();
  });
});

describe('输入校验', () => {
  it('协会代码只接受 2–8 位大写字母 / 数字', () => {
    expect(groupStandardAssociationInputSchema.safeParse({ name: '互联网协会', associationCode: 'HLW' }).success).toBe(true);
    expect(groupStandardAssociationInputSchema.safeParse({ name: '互联网协会', associationCode: 'hlw' }).success).toBe(false);
    expect(groupStandardAssociationInputSchema.safeParse({ name: '互联网协会', associationCode: 'A' }).success).toBe(false);
  });

  it('单位电话按字符串校验 7–20 位', () => {
    const base = {
      name: '某律所',
      type: 'law_firm',
      contact: '张三',
      sourceChannel: 'direct_invitation',
      intentionStatus: 'communicating',
    };
    expect(groupStandardMemberInputSchema.safeParse({ ...base, phone: '13800138000' }).success).toBe(true);
    expect(groupStandardMemberInputSchema.safeParse({ ...base, phone: '123' }).success).toBe(false);
  });

  it('意见必须归属项目与提出单位', () => {
    const base = {
      memberId: '00000000-0000-4000-8000-000000000001',
      contactName: '张三',
      contactPhone: '13800138000',
      clauseNo: '5.2.1',
      currentText: '现稿',
      suggestion: '建议',
      reason: '依据',
    };
    expect(
      groupStandardOpinionInputSchema.safeParse({
        ...base,
        projectId: '00000000-0000-4000-8000-000000000002',
      }).success,
    ).toBe(true);
    expect(groupStandardOpinionInputSchema.safeParse(base).success).toBe(false);
  });
});
