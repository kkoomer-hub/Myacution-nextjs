import 'server-only';
/* =========================================================
   repositories/users.ts — 계정과 세션의 조회·저장 (업무 판단 없음)
   ========================================================= */
import { db } from '../db';

export interface UserRow {
  id: string; email: string; name: string; password_hash: string;
  failed_count: number; locked_until: string | null; created_at: string;
}
export interface SessionRow { token_hash: string; user_id: string; expires_at: string; created_at: string }

export async function findUserByEmail(email: string): Promise<UserRow | null> {
  const rows = await db().select('users', 'id', { eq: { email } });
  return (rows[0] as unknown as UserRow) ?? null;
}
export async function findUserById(id: string): Promise<UserRow | null> {
  const rows = await db().select('users', 'id', { eq: { id } });
  return (rows[0] as unknown as UserRow) ?? null;
}
export async function updateUser(id: string, patch: Partial<UserRow>): Promise<void> {
  await db().update('users', patch, { id });
}

export async function insertSession(row: SessionRow): Promise<void> {
  await db().insert('sessions', [{ ...row }]);
}
export async function findSession(tokenHash: string): Promise<SessionRow | null> {
  const rows = await db().select('sessions', 'token_hash', { eq: { token_hash: tokenHash } });
  return (rows[0] as unknown as SessionRow) ?? null;
}
export async function deleteSession(tokenHash: string): Promise<void> {
  await db().remove('sessions', { eq: { token_hash: tokenHash } });
}
export async function deleteSessionsOfUser(userId: string): Promise<void> {
  await db().remove('sessions', { eq: { user_id: userId } });
}
