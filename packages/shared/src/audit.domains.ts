import { z } from 'zod';
import { KERNEL_DOMAIN_LABELS } from './module-keys';

// 审计领域筛选选项（product/审计日志.md R-审计-001 / design/审计日志.md §6）：
// 选项由「租户扩展记录 ∪ 审计记录中出现过的领域」动态生成，不维护固定领域清单。

export const auditDomainOptionSchema = z.object({
  value: z.string().min(1),
  label: z.string().min(1),
});
export type AuditDomainOption = z.infer<typeof auditDomainOptionSchema>;

export const auditDomainListSchema = z.object({
  items: z.array(auditDomainOptionSchema),
});
export type AuditDomainList = z.infer<typeof auditDomainListSchema>;

export interface AuditDomainSource {
  moduleKey: string;
  name: string;
}

/**
 * 合并领域选项：扩展记录优先（标签取模块名），再补审计记录中出现但无扩展的领域
 * （标签取内核领域名，缺失时用原始标识）。同一领域只出现一次，按显示名排序。
 */
export function mergeAuditDomains(
  extensions: readonly AuditDomainSource[],
  recordedDomains: readonly string[],
): AuditDomainOption[] {
  const labelByValue = new Map<string, string>();
  for (const extension of extensions) {
    if (!labelByValue.has(extension.moduleKey)) {
      labelByValue.set(extension.moduleKey, extension.name);
    }
  }
  for (const domain of recordedDomains) {
    if (labelByValue.has(domain)) {
      continue;
    }
    labelByValue.set(domain, KERNEL_DOMAIN_LABELS[domain] ?? domain);
  }
  return [...labelByValue.entries()]
    .map(([value, label]) => ({ value, label }))
    .sort((a, b) => a.label.localeCompare(b.label, 'zh-CN'));
}
