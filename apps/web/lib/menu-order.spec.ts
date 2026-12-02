import { describe, expect, it } from 'vitest';
import {
  moveByKey,
  sortByDefaultOrder,
  sortByEffectiveOrder,
  withNormalizedSort,
} from './menu-order';

// 菜单设置拖拽排序（design/租户.md §7）：数组重排 + 保存归一化。
const nodes = [
  { key: 'a', sort: 30, defaultSort: 10, visible: true },
  { key: 'b', sort: 10, defaultSort: 20, visible: true },
  { key: 'c', sort: 20, defaultSort: 30, visible: false },
];

describe('菜单设置拖拽排序', () => {
  it('按 key 重排，未命中或位置不变时返回 null', () => {
    expect(moveByKey(nodes, 'a', 'c')?.map((node) => node.key)).toEqual(['b', 'c', 'a']);
    expect(moveByKey(nodes, 'c', 'a')?.map((node) => node.key)).toEqual(['c', 'a', 'b']);
    expect(moveByKey(nodes, 'a', 'a')).toBeNull();
    expect(moveByKey(nodes, 'a', 'missing')).toBeNull();
  });

  it('初始化按生效排序展示，同值回退代码默认排序', () => {
    expect(sortByEffectiveOrder(nodes).map((node) => node.key)).toEqual(['b', 'c', 'a']);
    const tied = [
      { key: 'a', sort: 10, defaultSort: 20 },
      { key: 'b', sort: 10, defaultSort: 10 },
    ];
    expect(sortByEffectiveOrder(tied).map((node) => node.key)).toEqual(['b', 'a']);
  });

  it('恢复默认按 defaultSort 重排', () => {
    expect(sortByDefaultOrder(nodes).map((node) => node.key)).toEqual(['a', 'b', 'c']);
  });

  it('保存时按当前顺序归一化为 10/20/30', () => {
    const ordered = moveByKey(nodes, 'a', 'c');
    expect(ordered).not.toBeNull();
    expect(withNormalizedSort(ordered!).map((node) => [node.key, node.sort])).toEqual([
      ['b', 10],
      ['c', 20],
      ['a', 30],
    ]);
  });
});
