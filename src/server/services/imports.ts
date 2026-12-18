import 'server-only';
/* =========================================================
   services/imports.ts — CSV 파일로 물건·실거래·낙찰사례 올리기
   - 먼저 전부 검사하고, 오류가 한 줄이라도 있으면 아무것도 저장하지 않는다.
   - 같은 파일을 두 번 올려도 중복이 생기지 않는다.
   - 물건을 다시 올리면 수집값만 갱신하고, 내가 입력한 값(시세·명세서·임차인·메모)은 건드리지 않는다.
   양식: public/templates/*.csv
   ========================================================= */
import { createHash, randomUUID } from 'node:crypto';
import * as marketRepo from '../repositories/market';
import type { SaleResultRow, TradeRow } from '../repositories/market';
import * as propsRepo from '../repositories/properties';
import { nowIso } from '../time';
import { toRecords } from './csv';
import { fillMissingCoordinates, type GeocodeReport } from './geocode';
import { syncTrades, type MolitReport } from './molit';
import { UserError } from './errors';
import { parseInput, type PropertyInput } from './properties';

export type ImportKind = 'properties' | 'trades' | 'sales';

export interface ImportReport {
  kind: ImportKind;
  saved: boolean;
  total: number;
  created: number;
  updated: number;
  unchanged: number;
  errors: { line: number; message: string }[];
  geocode?: GeocodeReport; // 물건 저장 뒤 좌표 자동 채우기 결과
  trades?: MolitReport;     // 물건 저장 뒤 국토부 실거래 조회 결과
}

const MAX_BYTES = 4 * 1024 * 1024;
const MAX_ROWS = 20000;

const CAT: Record<string, string> = {
  apt: 'apt', villa: 'villa', shop: 'shop', etc: 'etc',
  '아파트': 'apt', '빌라': 'villa', '오피스텔': 'villa', '빌라·오피스텔': 'villa', '다세대': 'villa', '연립': 'villa',
  '상가': 'shop', '근린': 'shop', '상가·근린': 'shop', '기타': 'etc', '토지': 'etc',
};

class RowError extends Error {}

const req = (d: Record<string, string>, k: string): string => {
  if (!d[k]) throw new RowError(`'${k}' 칸이 비어 있습니다`);
  return d[k];
};
function numOrNull(d: Record<string, string>, k: string): number | null {
  const raw = (d[k] ?? '').replace(/[,\s원]/g, '');
  if (raw === '') return null;
  const n = Number(raw);
  if (!Number.isFinite(n)) throw new RowError(`'${k}' 칸이 숫자가 아닙니다: ${d[k]}`);
  return n;
}
function numReq(d: Record<string, string>, k: string): number {
  const n = numOrNull(d, k);
  if (n == null) throw new RowError(`'${k}' 칸이 비어 있습니다`);
  return n;
}
function dateReq(d: Record<string, string>, k: string): string {
  const raw = req(d, k).replace(/[./]/g, '-').replace(/\s/g, '');
  const m = raw.match(/^(\d{4})-?(\d{1,2})-?(\d{1,2})$/);
  if (!m) throw new RowError(`'${k}' 칸이 날짜가 아닙니다: ${d[k]} (예: 2026-12-31)`);
  const out = `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
  if (Number.isNaN(new Date(`${out}T00:00:00Z`).getTime())) throw new RowError(`'${k}' 칸이 없는 날짜입니다: ${d[k]}`);
  return out;
}
function cat(d: Record<string, string>): string {
  const c = CAT[req(d, '용도')];
  if (!c) throw new RowError(`'용도' 칸을 알 수 없습니다: ${d['용도']} (아파트, 빌라, 상가, 기타 중 하나)`);
  return c;
}
const yes = (v: string | undefined) => /^(y|yes|o|예|true|1)$/i.test((v || '').trim());

function needHeaders(headers: string[], need: string[]) {
  const missing = need.filter((h) => !headers.includes(h));
  if (missing.length) throw new UserError(`파일에 필요한 열이 없습니다: ${missing.join(', ')}. 양식 파일의 첫 줄을 그대로 써 주세요.`);
}

/* ---------- 물건 저장 (CSV·노션 공용) ---------- */

/** 수집해 온 물건의 출처 정보 */
export interface PropertySource { source: string; sourceItemId?: string | null; sourceUrl?: string | null; parseNotes?: string[] }

/**
 * 새 물건은 물건+검토 기록을 함께 만들고, 이미 있는 물건은 수집값만 고친다.
 * 내가 입력한 값(시세·명세서·임차인·메모·관심)은 갱신할 때 건드리지 않는다.
 */
export async function saveProperties(
  creates: ({ v: PropertyInput } & PropertySource)[],
  updates: ({ id: string; v: PropertyInput } & Partial<PropertySource>)[],
): Promise<void> {
  const now = nowIso();
  const cols = (v: PropertyInput) => ({
    court: v.court, case_no: v.caseNo, item_no: v.itemNo, cat: v.cat, kind: v.kind,
    sido: v.sido, gu: v.gu, dong: v.dong || null, jibun: v.jibun || null, complex: v.complex || null, address: v.address,
    area_m2: v.areaM2, floor: v.floor, appraisal: v.appraisal, min_price: v.minPrice, stage: v.stage,
    drop_rate: v.dropRate, sale_date: v.saleDate, status: v.status, rights: v.rights, malso: v.malso || null, resale: v.resale,
  });
  const newRows = creates.map((c) => ({ id: randomUUID(), ...c }));
  await propsRepo.insertProperties(newRows.map(({ id, v, source, sourceItemId, sourceUrl, parseNotes }) => ({
    id, source, source_item_id: sourceItemId ?? null, source_url: sourceUrl ?? null, parse_notes: parseNotes ?? [],
    lat: v.lat, lng: v.lng, first_seen_at: now, last_seen_at: now, updated_at: now, ...cols(v),
  })));
  await propsRepo.insertReviews(newRows.map(({ id, v }) => ({
    property_id: id, review_status: 'new', overrides: {},
    market_manual: v.marketManual, households: v.households, unpaid_fee: v.unpaidFee, eviction: v.eviction,
    spec_status: 'unchecked', spec_comment: null, court_checked_at: null,
    tenants: [], claim_deadline: null, senior_claims: null,
    favorite: false, memo: '', checklist: {}, version: 1, updated_at: now,
  })));
  for (const { id, v, sourceUrl, parseNotes } of updates) {
    // 좌표는 자료에 있을 때만 바꾼다
    await propsRepo.updateProperty(id, {
      ...cols(v), ...(v.lat != null && v.lng != null ? { lat: v.lat, lng: v.lng } : {}),
      ...(sourceUrl !== undefined ? { source_url: sourceUrl } : {}), ...(parseNotes !== undefined ? { parse_notes: parseNotes } : {}),
      last_seen_at: now, updated_at: now,
    });
  }
}

/* ---------- 물건 ---------- */

function propertyFromCsv(d: Record<string, string>): PropertyInput {
  const stage = numOrNull(d, '유찰횟수') ?? 0;
  return parseInput({
    court: req(d, '법원'), caseNo: req(d, '사건번호'), itemNo: numOrNull(d, '물건번호') ?? 1,
    cat: cat(d), kind: req(d, '종류'), sido: req(d, '시도'), gu: req(d, '시군구'),
    dong: d['법정동'] || '', jibun: d['지번'] || '', complex: d['단지명'] || '', address: req(d, '주소'),
    areaM2: numOrNull(d, '전용면적'), floor: numOrNull(d, '층'),
    lat: numOrNull(d, '위도'), lng: numOrNull(d, '경도'),
    appraisal: numReq(d, '감정가'), minPrice: numReq(d, '최저가'), stage,
    dropRate: numOrNull(d, '저감율') ?? 0.8, saleDate: dateReq(d, '매각기일'), status: 'active',
    rights: (d['특수권리'] || '').split(/[;|]/).map((s) => s.trim()).filter(Boolean),
    malso: d['말소기준권리'] || '', resale: yes(d['재매각']),
    marketManual: numOrNull(d, '시세'), households: numOrNull(d, '세대수'), unpaidFee: numOrNull(d, '미납관리비'),
    eviction: d['명도난이도'] || null,
    specStatus: 'unchecked', specComment: '', tenants: [], claimDeadline: null, seniorClaims: null,
  });
}

async function importProperties(text: string, save: boolean): Promise<ImportReport> {
  const { headers, records } = toRecords(text);
  needHeaders(headers, ['법원', '사건번호', '용도', '종류', '시도', '시군구', '주소', '감정가', '최저가', '매각기일']);
  const rep: ImportReport = { kind: 'properties', saved: false, total: records.length, created: 0, updated: 0, unchanged: 0, errors: [] };

  const existing = new Map((await propsRepo.listProperties()).map((p) => [`${p.court}|${p.case_no}|${p.item_no}`, p]));
  const seen = new Set<string>();
  const creates: PropertyInput[] = [];
  const updates: { id: string; v: PropertyInput }[] = [];

  records.forEach(({ line, data }) => {
    try {
      const v = propertyFromCsv(data);
      const key = `${v.court}|${v.caseNo}|${v.itemNo}`;
      if (seen.has(key)) throw new RowError('파일 안에 같은 사건번호·물건번호가 두 번 있습니다');
      seen.add(key);
      const old = existing.get(key);
      if (old) updates.push({ id: old.id, v }); else creates.push(v);
    } catch (e) {
      rep.errors.push({ line, message: e instanceof Error ? e.message : String(e) });
    }
  });
  rep.created = creates.length; rep.updated = updates.length;
  if (rep.errors.length || !save) return rep;

  await saveProperties(creates.map((v) => ({ v, source: 'csv' })), updates);
  rep.saved = true;
  rep.geocode = await fillMissingCoordinates();
  rep.trades = await syncTrades();
  return rep;
}

/* ---------- 실거래 ---------- */

/** 거래 내용으로 만든 키. 같은 거래는 파일·국토부 어디서 와도 한 줄만 남는다 */
export function tradeKeyOf(row: Omit<TradeRow, 'trade_key'>): string {
  const key = [row.cat, row.sido, row.gu, row.dong, row.jibun || '', row.complex || '', row.area_m2, row.floor ?? '', row.trade_date, row.price].join('|');
  return createHash('sha256').update(key).digest('hex').slice(0, 40);
}

function tradeFromCsv(d: Record<string, string>): TradeRow {
  const priceWon = numOrNull(d, '거래금액');
  const priceMan = numOrNull(d, '거래금액(만원)');
  const price = priceWon ?? (priceMan != null ? priceMan * 10000 : null);
  if (price == null || price <= 0) throw new RowError("'거래금액'(원) 또는 '거래금액(만원)' 칸이 비어 있습니다");
  const row = {
    cat: cat(d), sido: req(d, '시도'), gu: req(d, '시군구'), lawd_cd: d['법정동코드'] || null,
    dong: req(d, '법정동'), jibun: d['지번'] || null, complex: d['단지명'] || null,
    area_m2: numReq(d, '전용면적'), floor: numOrNull(d, '층'),
    trade_date: dateReq(d, '계약일'), price: Math.round(price), canceled: yes(d['해제']),
  };
  if (!row.jibun && !row.complex) throw new RowError("'지번'과 '단지명' 중 하나는 있어야 물건과 연결할 수 있습니다");
  return { trade_key: tradeKeyOf(row), ...row };
}

async function importTrades(text: string, save: boolean): Promise<ImportReport> {
  const { headers, records } = toRecords(text);
  needHeaders(headers, ['용도', '시도', '시군구', '법정동', '전용면적', '계약일']);
  const rep: ImportReport = { kind: 'trades', saved: false, total: records.length, created: 0, updated: 0, unchanged: 0, errors: [] };
  const existing = new Set((await marketRepo.listTrades()).map((t) => t.trade_key));
  const rows = new Map<string, TradeRow>();
  records.forEach(({ line, data }) => {
    try {
      const r = tradeFromCsv(data);
      rows.set(r.trade_key, r); // 같은 거래가 파일에 두 번 있으면 한 줄로 본다
    } catch (e) {
      rep.errors.push({ line, message: e instanceof Error ? e.message : String(e) });
    }
  });
  rows.forEach((_r, k) => { if (existing.has(k)) rep.updated++; else rep.created++; });
  rep.unchanged = records.length - rep.errors.length - rows.size;
  if (rep.errors.length || !save) return rep;
  await marketRepo.upsertTrades([...rows.values()]);
  rep.saved = true;
  return rep;
}

/* ---------- 낙찰사례 ---------- */

type SaleInput = Omit<SaleResultRow, 'id'>;

function saleFromCsv(d: Record<string, string>): SaleInput {
  const appraisal = numReq(d, '감정가'), salePrice = numReq(d, '낙찰가');
  if (appraisal <= 0 || salePrice <= 0) throw new RowError('감정가와 낙찰가는 0보다 커야 합니다');
  const rate = salePrice / appraisal;
  if (rate < 0.1 || rate > 3) throw new RowError(`낙찰가율이 ${(rate * 100).toFixed(0)}%입니다. 금액 단위(원)를 확인하세요`);
  const am = numOrNull(d, '감정가÷시세');
  if (am != null && (am < 0.3 || am > 3)) throw new RowError(`'감정가÷시세'는 1.05처럼 비율로 적습니다: ${d['감정가÷시세']}`);
  return {
    court: req(d, '법원'), case_no: req(d, '사건번호'), item_no: numOrNull(d, '물건번호') ?? 1,
    cat: cat(d), gu: req(d, '시군구'), dong: d['법정동'] || null, complex: d['단지명'] || null,
    stage: numReq(d, '유찰횟수'), sale_date: dateReq(d, '매각일'),
    appraisal: Math.round(appraisal), sale_price: Math.round(salePrice), appraisal_to_market: am,
    bidder_count: numOrNull(d, '응찰자수'), source: 'csv',
  };
}

async function importSales(text: string, save: boolean): Promise<ImportReport> {
  const { headers, records } = toRecords(text);
  needHeaders(headers, ['법원', '사건번호', '용도', '시군구', '유찰횟수', '매각일', '감정가', '낙찰가']);
  const rep: ImportReport = { kind: 'sales', saved: false, total: records.length, created: 0, updated: 0, unchanged: 0, errors: [] };
  const keyOf = (r: SaleInput) => `${r.court}|${r.case_no}|${r.item_no}|${r.sale_date}`;
  const existing = new Map((await marketRepo.listSaleResults()).map((r) => [keyOf(r), r.id]));
  const rows = new Map<string, SaleInput>();
  records.forEach(({ line, data }) => {
    try {
      const r = saleFromCsv(data);
      rows.set(keyOf(r), r);
    } catch (e) {
      rep.errors.push({ line, message: e instanceof Error ? e.message : String(e) });
    }
  });
  rows.forEach((_r, k) => { if (existing.has(k)) rep.updated++; else rep.created++; });
  rep.unchanged = records.length - rep.errors.length - rows.size;
  if (rep.errors.length || !save) return rep;

  const creates: SaleResultRow[] = [];
  for (const [k, r] of rows) {
    const id = existing.get(k);
    if (id) await marketRepo.updateSaleResult(id, r); else creates.push({ id: randomUUID(), ...r });
  }
  await marketRepo.insertSaleResults(creates);
  rep.saved = true;
  return rep;
}

export async function importCsv(kind: string, text: string, save: boolean): Promise<ImportReport> {
  if (Buffer.byteLength(text, 'utf8') > MAX_BYTES) throw new UserError('파일이 너무 큽니다 (최대 4MB). 나눠서 올려 주세요.');
  if (text.includes('�')) throw new UserError('글자가 깨져 있습니다. 엑셀에서 "CSV UTF-8(쉼표로 분리)"로 저장해 주세요.');
  const lines = text.split('\n').length;
  if (lines > MAX_ROWS + 1) throw new UserError(`한 번에 ${MAX_ROWS.toLocaleString()}줄까지만 올릴 수 있습니다.`);
  if (kind === 'properties') return importProperties(text, save);
  if (kind === 'trades') return importTrades(text, save);
  if (kind === 'sales') return importSales(text, save);
  throw new UserError('올릴 자료의 종류를 고르세요.');
}
