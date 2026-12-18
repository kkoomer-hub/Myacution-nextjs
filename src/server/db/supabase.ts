import 'server-only';
/* =========================================================
   db/supabase.ts — Supabase 접속. Secret key를 읽는 유일한 파일.
   Supabase는 테이블 저장소로만 쓴다 (Auth·Storage·RPC·Realtime 사용 안 함).
   ========================================================= */
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { env } from '../env';
import type { Driver, Row, Where } from './types';

const PAGE = 1000; // Supabase는 한 번에 최대 1,000줄만 돌려준다

let client: SupabaseClient | null = null;
function sb(): SupabaseClient {
  if (!client) {
    client = createClient(new URL(env('SUPABASE_URL')).origin, env('SUPABASE_SECRET_KEY'), {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    });
  }
  return client;
}

/** PostgREST 조건 값: 쉼표·괄호가 있어도 되도록 큰따옴표로 감싼다 */
const quote = (v: string) => `"${v.replace(/[\\"]/g, '\\$&')}"`;

const orParts = (or: NonNullable<Where['or']>) =>
  or.map((c) => ('eq' in c ? `${c.col}.eq.${quote(c.eq)}` : `${c.col}.ilike.${quote(c.like)}`)).join(',');

/** 조건 묶음 하나를 PostgREST and(...) 안에 들어갈 조각들로 */
function andParts(w: Pick<Where, 'eq' | 'between' | 'or'>): string[] {
  const parts = Object.entries(w.eq ?? {}).map(([k, v]) => `${k}.eq.${quote(String(v))}`);
  if (w.between) parts.push(`${w.between.col}.gte.${w.between.min}`, `${w.between.col}.lte.${w.between.max}`);
  if (w.or) parts.push(`or(${orParts(w.or)})`);
  return parts;
}

function fail(table: string, op: string, message: string): never {
  throw new Error(`DB 오류 (${table} ${op}): ${message}`);
}

export const supabaseDriver: Driver = {
  async select(table, order, where) {
    const out: Row[] = [];
    for (let from = 0; ; from += PAGE) {
      let q = sb().from(table).select('*');
      if (where?.eq) q = q.match(where.eq);
      if (where?.in) q = q.in(where.in.col, where.in.values);
      if (where?.or) q = q.or(orParts(where.or));
      if (where?.anyOf) q = q.or(where.anyOf.map((w) => `and(${andParts(w).join(',')})`).join(','));
      if (where?.between) q = q.gte(where.between.col, where.between.min).lte(where.between.col, where.between.max);
      const { data, error } = await q.order(order, { ascending: true }).range(from, from + PAGE - 1);
      if (error) fail(table, '조회', error.message);
      out.push(...((data ?? []) as Row[]));
      if (!data || data.length < PAGE) return out;
    }
  },

  async insert(table, rows) {
    if (!rows.length) return;
    const { error } = await sb().from(table).insert(rows);
    if (error) fail(table, '추가', error.message);
  },

  async upsert(table, rows, onConflict) {
    for (let i = 0; i < rows.length; i += 500) {
      const { error } = await sb().from(table).upsert(rows.slice(i, i + 500), { onConflict });
      if (error) fail(table, '저장', error.message);
    }
  },

  async update(table, patch, eq) {
    const { data, error } = await sb().from(table).update(patch).match(eq).select();
    if (error) fail(table, '수정', error.message);
    return data?.length ?? 0;
  },

  async remove(table, where: Where) {
    let q = sb().from(table).delete();
    if (where.eq) q = q.match(where.eq);
    if (where.in) q = q.in(where.in.col, where.in.values);
    const { data, error } = await q.select();
    if (error) fail(table, '삭제', error.message);
    return data?.length ?? 0;
  },
};
