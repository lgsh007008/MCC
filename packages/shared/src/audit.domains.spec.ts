import { describe, expect, it } from 'vitest';
import { mergeAuditDomains } from './audit.domains';

// 审计领域选项合并（design/审计日志.md §6）：扩展记录优先，记录补充，缺失用原始标识。

describe('mergeAuditDomains', () => {
  it('扩展记录优先使用模块名称，并按显示名排序', () => {
    const items = mergeAuditDomains(
      [
        { moduleKey: 'purchase', name: '采购单' },
        { moduleKey: 'order', name: '销售单' },
      ],
      [],
    );
    expect(items).toEqual([
      { value: 'purchase', label: '采购单' },
      { value: 'order', label: '销售单' },
    ]);
  });

  it('补入审计记录中出现但无扩展的领域，内核域用中文名', () => {
    const items = mergeAuditDomains(
      [{ moduleKey: 'order', name: '销售单' }],
      ['auth', 'legacy'],
    );
    expect(items).toContainEqual({ value: 'auth', label: '账号与权限' });
    expect(items).toContainEqual({ value: 'legacy', label: 'legacy' });
  });

  it('同一领域只出现一次，且不被记录覆盖扩展名称', () => {
    const items = mergeAuditDomains(
      [{ moduleKey: 'order', name: '销售单' }],
      ['order', 'order'],
    );
    expect(items).toHaveLength(1);
    expect(items[0]).toEqual({ value: 'order', label: '销售单' });
  });

  it('空来源返回空列表', () => {
    expect(mergeAuditDomains([], [])).toEqual([]);
  });
});
