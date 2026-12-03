import { afterEach, describe, expect, it } from 'vitest';
import { authSession, currentUsername, decodeJwtPayload } from './session';

// 构造仅用于测试的 JWT 形状令牌：header.payload.signature，payload 为 UTF-8 JSON。
const tokenWith = (payload: Record<string, unknown>): string =>
  `header.${Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url')}.signature`;

describe('JWT 载荷读取', () => {
  afterEach(() => {
    authSession.clear();
  });

  it('中文姓名按 UTF-8 解码，不出现乱码', () => {
    const token = tokenWith({ sub: 'user-1', username: '李家乐' });
    expect(decodeJwtPayload(token)).toEqual({ sub: 'user-1', username: '李家乐' });
  });

  it('头像菜单读取当前姓名时使用同一解码口径', () => {
    authSession.set(tokenWith({ sub: 'user-1', username: '李家乐' }));
    expect(currentUsername()).toBe('李家乐');
  });

  it('无效令牌返回 null，不抛错', () => {
    expect(decodeJwtPayload('not-a-jwt')).toBeNull();
    expect(decodeJwtPayload('header.%%%.signature')).toBeNull();
  });
});
