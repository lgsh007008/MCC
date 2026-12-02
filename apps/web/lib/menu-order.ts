// 菜单设置拖拽的纯函数（design/租户.md §7 / design/平台布局.md §1.3）：
// 展示顺序由页面数组顺序决定，保存时统一归一化为 10/20/30…

/** 按 key 把 activeKey 移到 overKey 的位置；任一 key 不存在或位置相同时返回 null。 */
export function moveByKey<T extends { key: string }>(
  list: readonly T[],
  activeKey: string,
  overKey: string,
): T[] | null {
  const from = list.findIndex((item) => item.key === activeKey);
  const to = list.findIndex((item) => item.key === overKey);
  if (from < 0 || to < 0 || from === to) {
    return null;
  }
  const next = [...list];
  const [moved] = next.splice(from, 1);
  if (moved === undefined) {
    return null;
  }
  next.splice(to, 0, moved);
  return next;
}

/** 初始化展示顺序：租户排序 ?? 代码默认排序。 */
export function sortByEffectiveOrder<T extends { sort: number; defaultSort: number }>(
  list: readonly T[],
): T[] {
  return [...list].sort(
    (left, right) => left.sort - right.sort || left.defaultSort - right.defaultSort,
  );
}

/** 恢复默认：按代码默认排序重排数组。 */
export function sortByDefaultOrder<T extends { defaultSort: number }>(
  list: readonly T[],
): T[] {
  return [...list].sort((left, right) => left.defaultSort - right.defaultSort);
}

/** 保存时按当前顺序生成排序号：10, 20, 30… */
export function withNormalizedSort<T extends { key: string }>(
  list: readonly T[],
): Array<T & { sort: number }> {
  return list.map((item, index) => ({ ...item, sort: (index + 1) * 10 }));
}
