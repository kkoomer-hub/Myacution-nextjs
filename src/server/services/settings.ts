import 'server-only';
/* =========================================================
   services/settings.ts — 판정 기준과 판정 고객 저장
   ========================================================= */
import { z } from 'zod';
import { patchOverride, type ConfigSection } from '@/lib/state/config-merge';
import type { ConfigOverride } from '@/lib/types';
import * as settingsRepo from '../repositories/settings';
import { nowIso } from '../time';
import { UserError } from './errors';

const SECTIONS: ConfigSection[] = ['rights', 'price', 'costs', 'loan', 'model'];
const patchSchema = z.record(z.string().max(60), z.unknown());

async function current(key: string) {
  return (await settingsRepo.listSettings()).find((s) => s.key === key);
}

export async function patchConfig(section: string, patch: unknown): Promise<void> {
  if (!SECTIONS.includes(section as ConfigSection)) throw new UserError('알 수 없는 설정 항목입니다.');
  const parsed = patchSchema.safeParse(patch);
  if (!parsed.success) throw new UserError('설정 값이 올바르지 않습니다.');
  if (JSON.stringify(parsed.data).length > 20000) throw new UserError('설정 값이 너무 큽니다.');
  const row = await current('config');
  const next = patchOverride((row?.value as ConfigOverride) || {}, section as ConfigSection, parsed.data);
  await settingsRepo.saveSetting({ key: 'config', value: next, version: (row?.version ?? 0) + 1, updated_at: nowIso() });
}

export async function resetConfig(): Promise<void> {
  await settingsRepo.deleteSetting('config');
}

export async function setActiveClient(id: string | null): Promise<void> {
  if (!id) { await settingsRepo.deleteSetting('activeClient'); return; }
  const row = await current('activeClient');
  await settingsRepo.saveSetting({ key: 'activeClient', value: id, version: (row?.version ?? 0) + 1, updated_at: nowIso() });
}
