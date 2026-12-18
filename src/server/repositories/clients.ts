import 'server-only';
/* =========================================================
   repositories/clients.ts — 고객의 조회·저장 (업무 판단 없음)
   ========================================================= */
import { db } from '../db';

export interface ClientRow {
  id: string; name: string; phone_enc: string | null; email_enc: string | null;
  house_status: string; income: number; couple_income: number; cash: number;
  annual_debt_pay: number; non_housing_loan: number; residence: boolean;
  pref_sido: string[]; pref_gu: string[]; pref_cats: string[];
  area_min: number | null; area_max: number | null; price_max: number | null;
  status: string; consent_at: string | null; note: string;
  version: number; created_at: string; updated_at: string;
  notion_page_id?: string | null; // 노션 「고객」 DB에서 가져온 고객만 (003_client_notion.sql)
}

export async function listClients(): Promise<ClientRow[]> {
  const rows = (await db().select('clients', 'created_at')) as unknown as ClientRow[];
  return rows;
}
export async function findClient(id: string): Promise<ClientRow | null> {
  return ((await db().select('clients', 'id', { eq: { id } }))[0] as unknown as ClientRow) ?? null;
}
export async function insertClient(row: ClientRow): Promise<void> {
  await db().insert('clients', [row as unknown as Record<string, unknown>]);
}
/** 읽었을 때의 version과 같을 때만 고친다. 고친 줄 수를 돌려준다. */
export async function updateClient(id: string, version: number, patch: Partial<ClientRow>): Promise<number> {
  return db().update('clients', patch, { id, version });
}
export async function deleteClient(id: string): Promise<void> {
  await db().remove('clients', { eq: { id } });
}
