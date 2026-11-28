import { describe, expect, it } from 'vitest';
import { resolveMaterialVisual } from './material-visual';

describe('resolveMaterialVisual', () => {
  it('钢带识别为金属材质', () => {
    const visual = resolveMaterialVisual({
      code: 'steel-strap',
      name: '钢带',
      color: '#7d8791',
    });
    expect(visual.kind).toBe('metal');
    expect(visual.pattern).toBe('metal');
    expect(visual.metalness).toBeGreaterThan(0.5);
  });

  it('胶合板识别为多层板材质', () => {
    const visual = resolveMaterialVisual({
      code: 'plywood',
      name: '胶合板',
      color: '#c79b62',
    });
    expect(visual.kind).toBe('plywood');
    expect(visual.pattern).toBe('plywood');
    expect(visual.metalness).toBe(0);
  });

  it('普通木材使用材料色与木纹', () => {
    const visual = resolveMaterialVisual({ code: 'pine', name: '松木', color: '#b9824e' });
    expect(visual.kind).toBe('wood');
    expect(visual.pattern).toBe('wood');
    expect(visual.color).toBe('#b9824e');
  });

  it('缺材料时回退为中性视觉', () => {
    const visual = resolveMaterialVisual(null);
    expect(visual.kind).toBe('other');
    expect(visual.pattern).toBe('none');
    expect(visual.color).toBeTruthy();
  });
});
