import { z } from 'zod';
import { SCOPE_DOMAINS } from './auth.permissions';
import { KERNEL_DOMAIN_LABELS } from './module-keys';

// 审计功能与操作筛选（product/审计日志.md R-审计-001 / design/审计日志.md §6）：
// 功能目录只取租户审计记录中实际出现过的「领域 + 动作」，按功能分组；
// 功能键仅用于查询，不向租户展示；动作显示纯中文名，未选功能时同名动作由前端补功能名。

export const auditActionItemSchema = z.object({
  value: z.string().min(1),
  label: z.string().min(1),
});
export type AuditActionItem = z.infer<typeof auditActionItemSchema>;

export const auditFeatureOptionSchema = z.object({
  key: z.string().min(1),
  label: z.string().min(1),
  actions: z.array(auditActionItemSchema),
});
export type AuditFeatureOption = z.infer<typeof auditFeatureOptionSchema>;

export const auditActionCatalogSchema = z.object({
  features: z.array(auditFeatureOptionSchema),
});
export type AuditActionCatalog = z.infer<typeof auditActionCatalogSchema>;

export interface AuditActionSource {
  domain: string;
  action: string;
  actionLabel?: string | null;
}

export interface AuditModuleLabelSource {
  moduleKey: string;
  name: string;
}

export function buildAuditActionKey(domain: string, action: string): string {
  return `${domain}:${action}`;
}

/** 解析操作组合键；领域与动作均不允许为空或含冒号。 */
export function parseAuditActionKey(value: string): { domain: string; action: string } | null {
  const index = value.indexOf(':');
  if (index <= 0 || index === value.length - 1) {
    return null;
  }
  const domain = value.slice(0, index);
  const action = value.slice(index + 1);
  if (!domain || !action || action.includes(':')) {
    return null;
  }
  return { domain, action };
}

interface FeatureAccumulator {
  key: string;
  label: string;
  actions: Map<string, { label: string; hasActionLabel: boolean }>;
}

/**
 * 构建功能目录：同一「领域 + 动作」只保留一项，按功能分组；
 * 功能名优先取扩展记录（含停用 / 归档），其次权限目录领域名，最后内核领域名；
 * 中文动作名缺失时回退动作标识，仅影响历史数据。
 */
export function buildAuditActionCatalog(
  rows: readonly AuditActionSource[],
  extensions: readonly AuditModuleLabelSource[],
): AuditActionCatalog {
  const featureLabelByModule = new Map<string, string>();
  for (const extension of extensions) {
    if (!featureLabelByModule.has(extension.moduleKey)) {
      featureLabelByModule.set(extension.moduleKey, extension.name);
    }
  }

  const featureByKey = new Map<string, FeatureAccumulator>();
  for (const row of rows) {
    const featureLabel =
      featureLabelByModule.get(row.domain) ??
      SCOPE_DOMAINS.find((item) => item.domain === row.domain)?.label ??
      KERNEL_DOMAIN_LABELS[row.domain] ??
      row.domain;
    const feature =
      featureByKey.get(row.domain) ??
      ({ key: row.domain, label: featureLabel, actions: new Map() } satisfies FeatureAccumulator);
    featureByKey.set(row.domain, feature);

    const value = buildAuditActionKey(row.domain, row.action);
    const trimmedActionLabel = row.actionLabel?.trim();
    const label = trimmedActionLabel || row.action;
    const existing = feature.actions.get(value);
    if (!existing || (trimmedActionLabel && !existing.hasActionLabel)) {
      feature.actions.set(value, { label, hasActionLabel: Boolean(trimmedActionLabel) });
    }
  }

  return {
    features: [...featureByKey.values()]
      .map((feature) => ({
        key: feature.key,
        label: feature.label,
        actions: [...feature.actions.entries()]
          .map(([value, action]) => ({ value, label: action.label }))
          .sort((a, b) => a.label.localeCompare(b.label, 'zh-CN')),
      }))
      .sort((a, b) => a.label.localeCompare(b.label, 'zh-CN')),
  };
}

/**
 * 未选功能时合并全部动作；同名动作补「（功能名）」区分。
 * 选具体功能时直接使用该功能的 actions，不调用本函数。
 */
export function flattenAuditActions(
  features: readonly AuditFeatureOption[],
): AuditActionItem[] {
  const labelCount = new Map<string, number>();
  for (const feature of features) {
    for (const action of feature.actions) {
      labelCount.set(action.label, (labelCount.get(action.label) ?? 0) + 1);
    }
  }

  const items: AuditActionItem[] = [];
  for (const feature of features) {
    for (const action of feature.actions) {
      items.push({
        value: action.value,
        label:
          (labelCount.get(action.label) ?? 0) > 1
            ? `${action.label}（${feature.label}）`
            : action.label,
      });
    }
  }
  return items.sort((a, b) => a.label.localeCompare(b.label, 'zh-CN'));
}
