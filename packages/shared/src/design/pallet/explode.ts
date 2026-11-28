import type { PalletComponentRole } from './schemas';

// 3D 爆炸图（design/包装设计.md §4.4）：按角色与构件中心计算单位分离方向，
// 再由外层按爆炸百分比换算偏移量；纯数据，不依赖 Three.js。
export type ExplodeVector = readonly [number, number, number];

export const PALLET_EXPLODE_SCALE_RATIO = 0.34;

export interface ExplodeDirectionInput {
  role: PalletComponentRole;
  center: readonly [number, number, number];
  lengthMm: number;
  widthMm: number;
  heightMm: number;
}

const normalize = (x: number, y: number, z: number): ExplodeVector => {
  const length = Math.hypot(x, y, z) || 1;
  return [x / length, y / length, z / length];
};

const radialDirection = (input: ExplodeDirectionInput): ExplodeVector => {
  const [x, y, z] = input.center;
  const halfL = Math.max(1, input.lengthMm / 2);
  const halfW = Math.max(1, input.widthMm / 2);
  const halfH = Math.max(1, input.heightMm / 2);
  const dx = (x - halfL) / halfL;
  const dy = (y - halfW) / halfW;
  const dz = (z - halfH) / halfH;
  if (Math.abs(dx) + Math.abs(dy) + Math.abs(dz) < 0.05) return [0, 0, 1];
  return normalize(dx, dy, dz);
};

export function explodeDirection(input: ExplodeDirectionInput): ExplodeVector {
  const { role, center, lengthMm } = input;
  switch (role) {
    case 'topDeck':
      return [0, 0, 1];
    case 'bottomDeck':
    case 'block':
    case 'runner':
    case 'stringer':
    case 'dunnage':
      return [0, 0, -1];
    case 'stringerBoard':
      return [0, 0, 0.35];
    case 'endDeck':
      return [center[0] >= lengthMm / 2 ? 1 : -1, 0, 0];
    case 'panel':
    case 'frame':
    case 'batten':
    case 'plywood':
    case 'spacer':
    case 'steelStrap':
    case 'custom':
      return radialDirection(input);
    default:
      return radialDirection(input);
  }
}

export function explodeScale(
  lengthMm: number,
  widthMm: number,
  heightMm: number,
): number {
  return Math.max(lengthMm, widthMm, heightMm, 200) * PALLET_EXPLODE_SCALE_RATIO;
}

export function explodeOffset(
  input: ExplodeDirectionInput,
  factor: number,
): [number, number, number] {
  const f = Math.min(1, Math.max(0, factor));
  if (f === 0) return [0, 0, 0];
  const direction = explodeDirection(input);
  const amount = explodeScale(input.lengthMm, input.widthMm, input.heightMm) * f;
  return [direction[0] * amount, direction[1] * amount, direction[2] * amount];
}
