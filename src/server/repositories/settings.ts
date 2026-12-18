import 'server-only';
/* =========================================================
   repositories/settings.ts — 설정값의 조회·저장 (업무 판단 없음)
   ========================================================= */
import { db } from '../db';

export interface SettingRow { key: string; value: unknown; version: number; updated_at: string }

export async function listSettings(): Promise<SettingRow[]> {
  return (await db().select('app_settings', 'key')) as unknown as SettingRow[];
}
export async function saveSetting(row: SettingRow): Promise<void> {
  await db().upsert('app_settings', [row as unknown as Record<string, unknown>], 'key');
}
export async function deleteSetting(key: string): Promise<void> {
  await db().remove('app_settings', { eq: { key } });
}
