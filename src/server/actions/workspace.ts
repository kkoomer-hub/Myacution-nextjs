'use server';
/* =========================================================
   actions/workspace.ts — 화면에서 부르는 저장 동작
   모든 동작은 첫 줄에서 로그인을 확인한다 (화면을 거치지 않고도 호출할 수 있는 주소이므로).
   저장 뒤에는 화면 자료를 다시 읽어 판정을 새로 계산한다.
   ========================================================= */
import { revalidatePath } from 'next/cache';
import type { AnalysisLite, BidQuote } from '@/lib/types';
import { requireUser } from '../auth/session';
import * as clients from '../services/clients';
import { run, type Result } from '../services/errors';
import { importCsv, type ImportReport } from '../services/imports';
import { fillMissingCoordinates, type GeocodeReport } from '../services/geocode';
import { syncTrades, type MolitReport } from '../services/molit';
import { importNotion, type NotionReport } from '../services/notion';
import { importNotionClients, type NotionClientReport } from '../services/notionClients';
import * as properties from '../services/properties';
import * as settings from '../services/settings';
import { clientAnalyses, matchCounts, quoteBid } from '../services/workspace';

const refresh = () => revalidatePath('/', 'layout');
const str = (v: unknown, max = 100): string => String(v ?? '').slice(0, max);

/* ---------- 고객 ---------- */

export async function createClientAction(): Promise<Result<{ id: string }>> {
  await requireUser();
  return run(async () => { const r = await clients.createClient(); refresh(); return r; });
}

export async function updateClientAction(id: string, version: number, patch: unknown): Promise<Result<{ version: number }>> {
  await requireUser();
  return run(async () => { const r = await clients.updateClient(str(id), Number(version), patch); refresh(); return r; });
}

export async function deleteClientAction(id: string): Promise<Result> {
  await requireUser();
  return run(async () => { await clients.deleteClient(str(id)); refresh(); return {}; });
}

export async function setActiveClientAction(id: string | null): Promise<Result> {
  await requireUser();
  return run(async () => { await settings.setActiveClient(id ? str(id) : null); refresh(); return {}; });
}

/* ---------- 설정 ---------- */

export async function patchConfigAction(section: string, patch: unknown): Promise<Result> {
  await requireUser();
  return run(async () => { await settings.patchConfig(str(section, 20), patch); refresh(); return {}; });
}

export async function resetConfigAction(): Promise<Result> {
  await requireUser();
  return run(async () => { await settings.resetConfig(); refresh(); return {}; });
}

/* ---------- 물건 ---------- */

export async function createPropertyAction(input: unknown): Promise<Result<{ id: string }>> {
  await requireUser();
  return run(async () => { const r = await properties.createProperty(input); refresh(); return r; });
}

export async function updatePropertyAction(id: string, reviewVersion: number, input: unknown): Promise<Result> {
  await requireUser();
  return run(async () => { await properties.updateProperty(str(id), Number(reviewVersion), input); refresh(); return {}; });
}

export async function deletePropertyAction(id: string): Promise<Result> {
  await requireUser();
  return run(async () => { await properties.deleteProperty(str(id)); refresh(); return {}; });
}

export async function setFavoriteAction(id: string, on: boolean): Promise<Result> {
  await requireUser();
  return run(async () => { await properties.setFavorite(str(id), !!on); refresh(); return {}; });
}

export async function saveMemoAction(id: string, memo: unknown): Promise<Result> {
  await requireUser();
  return run(async () => { await properties.saveMemo(str(id), memo); refresh(); return {}; });
}

/** 내 입찰가로 다시 계산 (저장하지 않는다) */
export async function quoteBidAction(propertyId: string, clientId: string | null, bid: number): Promise<Result<{ quote: BidQuote }>> {
  await requireUser();
  return run(async () => {
    const n = Number(bid);
    return { quote: await quoteBid(str(propertyId), clientId ? str(clientId) : null, Number.isFinite(n) ? n : 0) };
  });
}

/* ---------- 파일 올리기 ---------- */

export async function importCsvAction(kind: string, text: string, save: boolean): Promise<Result<{ report: ImportReport }>> {
  await requireUser();
  return run(async () => {
    const report = await importCsv(str(kind, 20), String(text ?? ''), !!save);
    if (report.saved) refresh();
    return { report };
  });
}

/** 노션 「경매 물건 모니터링」 DB에서 매각 예정 물건 가져오기. save=false 면 검사만 한다. */
export async function importNotionAction(save: boolean): Promise<Result<{ report: NotionReport }>> {
  await requireUser();
  return run(async () => {
    const report = await importNotion(!!save);
    if (report.saved) refresh();
    return { report };
  });
}

/** 노션 「고객」 DB에서 계약 고객(prospects=true 면 상담 고객도) 가져오기. save=false 면 검사만 한다. */
export async function importNotionClientsAction(save: boolean, prospects = false): Promise<Result<{ report: NotionClientReport }>> {
  await requireUser();
  return run(async () => {
    const report = await importNotionClients(!!save, !!prospects);
    if (report.saved) refresh();
    return { report };
  });
}

/** 좌표가 빈 물건의 위치를 카카오 로컬 API로 찾아 채운다 */
export async function fillCoordinatesAction(): Promise<Result<{ report: GeocodeReport }>> {
  await requireUser();
  return run(async () => {
    const report = await fillMissingCoordinates();
    if (report.filled) refresh();
    return { report };
  });
}

/** 국토부 실거래 조회: 위치가 없는 물건은 먼저 위치를 찾고, 그 지역의 최근 12개월 거래를 받는다 */
export async function syncTradesAction(): Promise<Result<{ report: MolitReport }>> {
  await requireUser();
  return run(async () => {
    await fillMissingCoordinates();
    const report = await syncTrades();
    refresh();
    return { report };
  });
}

/** 고객 화면: 선택 고객이 아닌 고객의 매칭 결과 (저장하지 않으므로 refresh 없음) */
export async function clientAnalysesAction(clientId: string): Promise<Result<{ list: AnalysisLite[] }>> {
  await requireUser();
  return run(async () => ({ list: await clientAnalyses(str(clientId)) }));
}

/** 대시보드: 고객별 통과·주의 물건 수 (저장하지 않으므로 refresh 없음) */
export async function matchCountsAction(): Promise<Result<{ counts: Record<string, number> }>> {
  await requireUser();
  return run(async () => ({ counts: await matchCounts() }));
}
