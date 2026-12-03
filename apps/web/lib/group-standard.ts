import {
  GROUP_STANDARD_DIMENSION_LABELS,
  GROUP_STANDARD_DOCUMENT_CATEGORY_LABELS,
  GROUP_STANDARD_MEMBER_INTENTION_LABELS,
  GROUP_STANDARD_MEMBER_ROLE_LABELS,
  GROUP_STANDARD_MEMBER_SOURCE_LABELS,
  GROUP_STANDARD_MEMBER_TYPE_LABELS,
  GROUP_STANDARD_OPINION_STATUS_LABELS,
  GROUP_STANDARD_PRIORITY_LABELS,
  GROUP_STANDARD_STAGE_LABELS,
  GROUP_STANDARD_TOPIC_STATUS_LABELS,
} from '@mcc/shared';

// 团标页面共用的小工具（design/团标.md §8）：标签下拉、电话掩码、附件大小与下载。

export interface GroupStandardOption {
  value: string;
  label: string;
}

const toOptions = (labels: Record<string, string>, allLabel = '全部'): GroupStandardOption[] => [
  { value: '', label: allLabel },
  ...Object.entries(labels).map(([value, label]) => ({ value, label })),
];

export const DIMENSION_OPTIONS = toOptions(GROUP_STANDARD_DIMENSION_LABELS);
export const STAGE_OPTIONS = toOptions(GROUP_STANDARD_STAGE_LABELS);
export const TOPIC_STATUS_OPTIONS = toOptions(GROUP_STANDARD_TOPIC_STATUS_LABELS);
export const PRIORITY_OPTIONS = toOptions(GROUP_STANDARD_PRIORITY_LABELS);
export const OPINION_STATUS_OPTIONS = toOptions(GROUP_STANDARD_OPINION_STATUS_LABELS);
export const MEMBER_TYPE_OPTIONS = toOptions(GROUP_STANDARD_MEMBER_TYPE_LABELS);
export const MEMBER_SOURCE_OPTIONS = toOptions(GROUP_STANDARD_MEMBER_SOURCE_LABELS);
export const MEMBER_INTENTION_OPTIONS = toOptions(GROUP_STANDARD_MEMBER_INTENTION_LABELS);
export const MEMBER_ROLE_OPTIONS = toOptions(GROUP_STANDARD_MEMBER_ROLE_LABELS, '未设置');
export const DOCUMENT_CATEGORY_OPTIONS = toOptions(
  GROUP_STANDARD_DOCUMENT_CATEGORY_LABELS,
  '请选择',
);

/** 列表与详情掩码；编辑态使用原值。 */
export function maskPhone(phone: string): string {
  const value = phone.trim();
  if (!value) return '—';
  if (value.length <= 4) return value;
  if (value.length <= 7) return `${value.slice(0, 1)}****${value.slice(-2)}`;
  return `${value.slice(0, 3)}****${value.slice(-4)}`;
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

function dispositionFileName(header: string | null): string | null {
  if (!header) return null;
  const utf8 = /filename\*=UTF-8''([^;]+)/i.exec(header);
  if (utf8?.[1]) {
    try {
      return decodeURIComponent(utf8[1]);
    } catch {
      return utf8[1];
    }
  }
  const plain = /filename="?([^";]+)"?/i.exec(header);
  return plain?.[1] ?? null;
}

/** 保存 openapi-fetch 已解析的二进制数据；返回实际文件名。 */
export async function saveBlobResponse(
  blob: Blob,
  response: Response,
  fallbackName: string,
): Promise<string> {
  if (!response.ok) {
    throw new Error(`下载失败（HTTP ${response.status}）`);
  }
  const name = dispositionFileName(response.headers.get('content-disposition')) ?? fallbackName;
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = name;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
  return name;
}
