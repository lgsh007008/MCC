import type { PalletMaterialLike } from './pallet/schemas';

// 材料视觉（design/包装设计.md §4.1 / §4.2 / §4.4）：
// 把材料目录的业务字段收敛成 2D / 3D 可消费的视觉配置，避免各视图各自判断材料代码。
export type MaterialKind = 'wood' | 'plywood' | 'metal' | 'other';
export type MaterialPattern = 'wood' | 'plywood' | 'metal' | 'none';

export interface MaterialVisual {
  color: string;
  kind: MaterialKind;
  pattern: MaterialPattern;
  roughness: number;
  metalness: number;
}

const DEFAULT_WOOD: MaterialVisual = {
  color: '#b9824e',
  kind: 'wood',
  pattern: 'wood',
  roughness: 0.84,
  metalness: 0,
};

const DEFAULT_METAL: MaterialVisual = {
  color: '#7d8791',
  kind: 'metal',
  pattern: 'metal',
  roughness: 0.34,
  metalness: 0.72,
};

const DEFAULT_PLYWOOD: MaterialVisual = {
  color: '#c79b62',
  kind: 'plywood',
  pattern: 'plywood',
  roughness: 0.62,
  metalness: 0,
};

export function resolveMaterialVisual(
  material?: Pick<PalletMaterialLike, 'code' | 'name' | 'color'> | null,
): MaterialVisual {
  if (!material) return { ...DEFAULT_WOOD, kind: 'other', pattern: 'none' };
  const code = material.code.toLowerCase();
  const name = material.name;
  const isMetal = code.includes('steel') || name.includes('钢');
  const isPlywood = code.includes('plywood') || name.includes('胶合板');
  const base = isMetal ? DEFAULT_METAL : isPlywood ? DEFAULT_PLYWOOD : DEFAULT_WOOD;
  return {
    ...base,
    color: material.color || base.color,
  };
}
