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
/** 이 법정동들의 실거래만 (화면을 열 때 전체를 읽지 않도록) */
export async function listTradesInDongs(dongs: string[]): Promise<TradeRow[]> {
  if (!dongs.length) return [];
  return (await db().select('market_trades', 'trade_key', { in: { col: 'dong', values: dongs } })) as unknown as TradeRow[];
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
