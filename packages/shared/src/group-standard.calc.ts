import type {
  GroupStandardDimension,
  GroupStandardMemberIntention,
  GroupStandardMemberRole,
  GroupStandardMemberSource,
  GroupStandardMemberType,
  GroupStandardOpinionStatus,
  GroupStandardPriority,
  GroupStandardStage,
  GroupStandardTopicStatus,
  GroupStandardDocumentCategory,
} from './group-standard.schemas';

// 团标领域共享纯函数（design/团标.md §3）：阶段标签、贡献度与标准编号建议。

export const GROUP_STANDARD_STAGE_ORDER: readonly GroupStandardStage[] = [
  'topic_planning',
  'direct_invitation',
  'drafting',
  'filing_review',
  'public_invitation',
  'opinion_collection',
  'submission_review',
  'published',
];

export const GROUP_STANDARD_STAGE_LABELS: Record<GroupStandardStage, string> = {
  topic_planning: '选题规划中',
  direct_invitation: '定向邀约中',
  drafting: '起草中',
  filing_review: '立项审核中',
  public_invitation: '对外邀约中',
  opinion_collection: '征求意见中',
  submission_review: '送审报批中',
  published: '对外宣发中',
};

export const GROUP_STANDARD_DIMENSION_LABELS: Record<GroupStandardDimension, string> = {
  business_scenario_evaluation: '业务场景评测',
  agent_evaluation: '智能体评估',
  industry_application_guide: '行业应用指南',
  data_knowledge_system: '数据知识体系',
  ethics_governance: '伦理治理',
};

export const GROUP_STANDARD_PRIORITY_LABELS: Record<GroupStandardPriority, string> = {
  p0: 'P0 高',
  p1: 'P1 中',
  p2: 'P2 低',
};

export const GROUP_STANDARD_TOPIC_STATUS_LABELS: Record<GroupStandardTopicStatus | 'converted', string> = {
  researching: '调研中',
  pending_review: '待评审',
  on_hold: '暂不推进',
  converted: '已转项目',
};

export const GROUP_STANDARD_OPINION_STATUS_LABELS: Record<GroupStandardOpinionStatus, string> = {
  pending: '待处理',
  accepted: '已采纳',
  partially_accepted: '部分采纳',
  rejected: '不采纳',
};

export const GROUP_STANDARD_MEMBER_TYPE_LABELS: Record<GroupStandardMemberType, string> = {
  law_firm: '律所',
  university: '高校',
  legal: '企业法务',
  other: '其他',
};

export const GROUP_STANDARD_MEMBER_SOURCE_LABELS: Record<GroupStandardMemberSource, string> = {
  direct_invitation: '定向邀约',
  self_application: '主动报名',
};

export const GROUP_STANDARD_MEMBER_INTENTION_LABELS: Record<
  GroupStandardMemberIntention,
  string
> = {
  communicating: '意向沟通',
  confirmed: '已确认参加',
  rejected: '已拒绝',
};

export const GROUP_STANDARD_MEMBER_ROLE_LABELS: Record<GroupStandardMemberRole, string> = {
  drafting: '共同起草',
  opinion: '提出意见',
};

export const GROUP_STANDARD_DOCUMENT_CATEGORY_LABELS: Record<
  GroupStandardDocumentCategory,
  string
> = {
  project_material: '项目过程材料',
  filing_material: '立项材料',
  opinion_material: '征求意见材料',
  opinion_summary: '意见汇总材料',
  other: '其他',
};

/** 贡献度：min(5.0, 3.0 + 0.4 × 项目数 + 0.1 × 意见数)，保留一位小数。 */
export function calcGroupStandardContribution(
  projectCount: number,
  opinionCount: number,
): number {
  const raw = 3 + 0.4 * projectCount + 0.1 * opinionCount;
  return Math.round(Math.min(5, raw) * 10) / 10;
}

/** 0 项目 0 意见显示「—」；其余保留一位小数。 */
export function formatGroupStandardContribution(
  value: number,
  projectCount: number,
  opinionCount: number,
): string {
  if (projectCount === 0 && opinionCount === 0) return '—';
  return value.toFixed(1);
}

/** 标准编号建议：T/<协会代码> <3位流水>—<年份>；无代码返回 null。 */
export function suggestGroupStandardCode(
  associationCode: string | null | undefined,
  year: number,
  existingCodes: readonly string[],
): string | null {
  const code = associationCode?.trim();
  if (!code) return null;
  const pattern = new RegExp(`^T/${code} (\\d+)—${year}$`);
  let max = 0;
  for (const existing of existingCodes) {
    const match = existing.match(pattern);
    if (match) {
      max = Math.max(max, Number.parseInt(match[1]!, 10));
    }
  }
  return `T/${code} ${String(max + 1).padStart(3, '0')}—${year}`;
}
