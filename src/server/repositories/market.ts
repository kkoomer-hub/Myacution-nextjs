import 'server-only';
/* =========================================================
   repositories/market.ts — 실거래와 낙찰사례의 조회·저장 (업무 판단 없음)
   ========================================================= */
import { db } from '../db';

export interface TradeRow {
  trade_key: string; cat: string; sido: string; gu: string; lawd_cd: string | null;
  dong: string; jibun: string | null; complex: string | null; area_m2: number; floor: number | null;
  trade_date: string; price: number; canceled: boolean;
}
export interface SaleResultRow {
  id: string; court: string; case_no: string; item_no: number;
  cat: string; gu: string; dong: string | null; complex: string | null; stage: number;
  sale_date: string; appraisal: number; sale_price: number; appraisal_to_market: number | null;
  bidder_count: number | null; source: string;
}

export async function listTrades(): Promise<TradeRow[]> {
  return (await db().select('market_trades', 'trade_key')) as unknown as TradeRow[];
}
/** 실거래를 찾을 범위: 한 법정동·한 종류에서 전용면적 minArea~maxArea, 지번이 같거나 단지명이 패턴에 맞는 것 */
export interface TradeScope {
  sido: string; gu: string; dong: string; cat: string; minArea: number; maxArea: number;
  jibun: string | null; complexLike: string | null;
}

/** 한 번에 묶어 읽을 범위 수 (주소 길이 제한 안쪽으로) */
const SCOPES_PER_QUERY = 20;

/**
 * 이 범위들의 실거래만 읽는다 (화면을 열 때 전체를 읽지 않도록).
 * 범위마다 시도·구·동을 모두 조건에 넣어 색인(market_trades_lookup_idx)을 타게 하고,
 * 범위 여럿을 한 번의 조회로 묶는다 (조회 횟수가 많으면 왕복 시간만큼 느려진다).
 */
export async function listTradesIn(scopes: TradeScope[]): Promise<TradeRow[]> {
  const conds = scopes.flatMap((s) => {
    const or = [
      ...(s.jibun ? [{ col: 'jibun', eq: s.jibun }] : []),
      ...(s.complexLike ? [{ col: 'complex', like: s.complexLike }] : []),
    ];
    return or.length ? [{
      eq: { sido: s.sido, gu: s.gu, dong: s.dong, cat: s.cat },
      between: { col: 'area_m2', min: s.minArea, max: s.maxArea },
      or,
    }] : [];
  });
  const batches: (typeof conds)[] = [];
  for (let i = 0; i < conds.length; i += SCOPES_PER_QUERY) batches.push(conds.slice(i, i + SCOPES_PER_QUERY));
  const out = new Map<string, TradeRow>(); // 범위가 겹치면 같은 거래가 두 번 올 수 있다
  const lists = await Promise.all(batches.map((anyOf) => db().select('market_trades', 'trade_key', { anyOf })));
  lists.forEach((rows) => (rows as unknown as TradeRow[]).forEach((t) => out.set(t.trade_key, t)));
  return [...out.values()];
}
export async function upsertTrades(rows: TradeRow[]): Promise<void> {
  await db().upsert('market_trades', rows as unknown as Record<string, unknown>[], 'trade_key');
}

export async function listSaleResults(): Promise<SaleResultRow[]> {
  return (await db().select('sale_results', 'id')) as unknown as SaleResultRow[];
}
export async function insertSaleResults(rows: SaleResultRow[]): Promise<void> {
  await db().insert('sale_results', rows as unknown as Record<string, unknown>[]);
}
export async function updateSaleResult(id: string, patch: Partial<SaleResultRow>): Promise<void> {
  await db().update('sale_results', patch, { id });
}
