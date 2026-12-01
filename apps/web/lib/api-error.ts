// 接口错误文案（design/平台布局.md §1.5 操作反馈）：
// openapi-fetch 已把错误响应体解析到返回值的 error 中，调用方不得再读 response.json()
// （body 已消费，二次读取会失败并退化成无信息兜底文案）。
export function apiErrorMessage(error: unknown, status: number): string {
  if (isRecord(error)) {
    const details = Array.isArray(error.details) ? error.details : [];
    for (const item of details) {
      if (isRecord(item) && typeof item.message === 'string' && item.message.trim()) {
        return item.message.trim();
      }
    }
    if (typeof error.detail === 'string' && error.detail.trim()) {
      return error.detail.trim();
    }
    if (typeof error.message === 'string' && error.message.trim()) {
      return error.message.trim();
    }
  }
  return `请求失败（HTTP ${status}），请稍后重试`;
}

export function networkErrorMessage(): string {
  return '网络异常，请检查连接后重试';
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}
