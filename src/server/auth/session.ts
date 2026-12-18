import 'server-only';
/* =========================================================
   session.ts — 로그인 세션
   쿠키에는 무작위 토큰을, DB에는 그 토큰의 SHA-256만 저장한다.
   DB가 유출돼도 토큰 원문을 알 수 없어 로그인에 쓸 수 없다.
   ========================================================= */
import { createHash, randomBytes } from 'node:crypto';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { cache } from 'react';
import { SESSION_COOKIE } from '@/lib/session-cookie';
import { isProduction } from '../env';
import * as users from '../repositories/users';

const DAYS = 14;

export interface SessionUser { id: string; email: string; name: string }

const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');

export async function createSession(userId: string): Promise<void> {
  const token = randomBytes(32).toString('base64url');
  const expires = new Date(Date.now() + DAYS * 86400 * 1000);
  await users.insertSession({
    token_hash: sha256(token), user_id: userId,
    expires_at: expires.toISOString(), created_at: new Date().toISOString(),
  });
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true, secure: isProduction, sameSite: 'lax', path: '/', expires,
  });
}

export async function destroySession(): Promise<void> {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) await users.deleteSession(sha256(token));
  jar.delete(SESSION_COOKIE);
}

/** 지금 로그인한 사용자. 없으면 null. 한 요청 안에서는 한 번만 조회한다. */
export const currentUser = cache(async (): Promise<SessionUser | null> => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const s = await users.findSession(sha256(token));
  if (!s || new Date(s.expires_at).getTime() <= Date.now()) return null;
  const u = await users.findUserById(s.user_id);
  return u ? { id: u.id, email: u.email, name: u.name } : null;
});

/** 로그인하지 않았으면 로그인 화면으로 보낸다. 모든 화면 데이터와 Server Action의 첫 줄에서 부른다. */
export async function requireUser(): Promise<SessionUser> {
  const u = await currentUser();
  if (!u) redirect('/login');
  return u;
}
