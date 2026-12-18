import 'server-only';
/* =========================================================
   services/auth.ts — 로그인·로그아웃 규칙
   5번 연속 틀리면 15분 잠근다. 계정이 있는지 없는지는 알려 주지 않는다.
   ========================================================= */
import { hashPassword, verifyPassword } from '../auth/password';
import { createSession, destroySession } from '../auth/session';
import * as users from '../repositories/users';

const MAX_FAILS = 5;
const LOCK_MINUTES = 15;
const WRONG = '이메일 또는 비밀번호가 올바르지 않습니다.';

let dummyHash: Promise<string> | null = null;

export async function login(emailRaw: string, password: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const email = emailRaw.trim().toLowerCase();
  if (!email || !password) return { ok: false, error: '이메일과 비밀번호를 입력하세요.' };

  const u = await users.findUserByEmail(email);
  if (!u) {
    // 없는 계정도 같은 시간이 걸리게 해서 계정 존재 여부를 숨긴다
    dummyHash ??= hashPassword('not-a-real-password');
    await verifyPassword(password, await dummyHash);
    return { ok: false, error: WRONG };
  }

  if (u.locked_until && new Date(u.locked_until).getTime() > Date.now()) {
    const min = Math.ceil((new Date(u.locked_until).getTime() - Date.now()) / 60000);
    return { ok: false, error: `로그인을 여러 번 틀려 잠겼습니다. ${min}분 뒤에 다시 시도하세요.` };
  }

  if (!(await verifyPassword(password, u.password_hash))) {
    const fails = u.failed_count + 1;
    const lock = fails >= MAX_FAILS;
    await users.updateUser(u.id, {
      failed_count: lock ? 0 : fails,
      locked_until: lock ? new Date(Date.now() + LOCK_MINUTES * 60000).toISOString() : null,
    });
    return { ok: false, error: lock ? `로그인을 ${MAX_FAILS}번 틀려 ${LOCK_MINUTES}분 동안 잠갔습니다.` : WRONG };
  }

  if (u.failed_count || u.locked_until) await users.updateUser(u.id, { failed_count: 0, locked_until: null });
  await createSession(u.id);
  return { ok: true };
}

export async function logout(): Promise<void> {
  await destroySession();
}
