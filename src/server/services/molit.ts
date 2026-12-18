import 'server-only';
/* =========================================================
   services/molit.ts — 국토부 아파트 매매 실거래 자동 조회
   (공공데이터포털 「국토교통부_아파트 매매 실거래가 자료」, 키: DATA_GO_KR_KEY)

   1. 진행 중인 아파트 물건의 좌표로 지역코드(시군구 5자리)를 알아낸다.
      법정동·지번이 비어 있으면 좌표로 찾아 물건에 채운다 (실거래와 짝을 맞추는 데 쓴다).
   2. 그 지역의 최근 12개월 거래를 받아 market_trades 에 저장한다.
      같은 거래는 한 줄만 남는다 (trade_key). 해제된 거래도 저장하되 시세 계산에서는 빠진다.
   3. 이미 받은 달은 다시 받지 않는다. 다만 최근 3개월은 신고가 늦게 들어오므로 다시 받는다.
   ========================================================= */
import type { TradeRow } from '../repositories/market';
import * as marketRepo from '../repositories/market';
import * as propsRepo from '../repositories/properties';
import * as settingsRepo from '../repositories/settings';
import { optionalEnv } from '../env';
import { nowIso, todayKst } from '../time';
import { lotOf, regionOf } from './geocode';
import { tradeKeyOf } from './imports';

const ENDPOINT = 'https://apis.data.go.kr/1613000/RTMSDataSvcAptTrade/getRTMSDataSvcAptTrade';
const STATE_KEY = 'molitFetched';   // app_settings: { [지역코드]: { [YYYYMM]: 받은 시각 } }
const MONTHS = 12;
const REFRESH_RECENT = 3;           // 최근 3개월은 매번 다시 받는다
const MAX_CALLS = 240;              // 한 번에 부르는 최대 횟수 (하루 호출 한도 보호)

export const molitEnabled = () => !!optionalEnv('DATA_GO_KR_KEY');

export interface MolitReport {
  enabled: boolean;
  areas: string[];        // 조회한 지역 (예: 고양시 일산동구)
  calls: number;          // 국토부 호출 횟수
  saved: number;          // 저장한 거래 (새로 + 갱신)
  remaining: number;      // 호출 한도 때문에 다음으로 미룬 달 수
  noRegion: number;       // 좌표가 없어 지역을 알 수 없는 물건
  errors: string[];
}

function serviceKey(): string {
  const k = optionalEnv('DATA_GO_KR_KEY')!.trim();
  return k.includes('%') ? decodeURIComponent(k) : k; // 포털의 '인코딩' 키를 넣어도 된다
}

/** 오늘(KST)부터 거꾸로 n개월의 YYYYMM */
export function recentMonths(today: string, n: number): string[] {
  const [y, m] = today.split('-').map(Number);
  return Array.from({ length: n }, (_, i) => {
    const d = new Date(Date.UTC(y, m - 1 - i, 1));
    return `${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
  });
}

const unescape = (s: string) => s.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").trim();

/** 국토부 XML 응답 → 거래 목록 */
export function parseTradesXml(xml: string): { total: number; items: Record<string, string>[] } {
  const code = xml.match(/<resultCode>([^<]*)<\/resultCode>/)?.[1];
  if (code == null) {
    const why = xml.match(/<returnAuthMsg>([^<]*)<\/returnAuthMsg>/)?.[1] || xml.match(/<errMsg>([^<]*)<\/errMsg>/)?.[1];
    throw new Error(`국토부 응답 오류: ${why || '알 수 없는 응답'}`);
  }
  if (code !== '000' && code !== '00') throw new Error(`국토부 응답 오류: ${xml.match(/<resultMsg>([^<]*)<\/resultMsg>/)?.[1] ?? code}`);
  const items = (xml.match(/<item>[\s\S]*?<\/item>/g) ?? []).map((it) =>
    Object.fromEntries([...it.matchAll(/<(\w+)>([^<]*)<\/\1>/g)].map((m) => [m[1], unescape(m[2])])));
  return { total: Number(xml.match(/<totalCount>(\d+)<\/totalCount>/)?.[1] ?? items.length), items };
}

/** 국토부 거래 1건 → 저장할 줄. sido·gu 는 물건과 같은 표기로 맞춘다 (시세 연결 기준) */
export function toTradeRow(it: Record<string, string>, area: { sido: string; gu: string; lawd: string }): TradeRow | null {
  const price = Number((it.dealAmount || '').replace(/[,\s]/g, '')) * 10000;
  const areaM2 = Number(it.excluUseAr);
  if (!(price > 0) || !(areaM2 > 0) || !it.dealYear || !it.umdNm) return null;
  const row = {
    cat: 'apt', sido: area.sido, gu: area.gu, lawd_cd: area.lawd,
    dong: it.umdNm, jibun: it.jibun || null, complex: it.aptNm || null,
    area_m2: areaM2, floor: it.floor ? Number(it.floor) : null,
    trade_date: `${it.dealYear}-${it.dealMonth.padStart(2, '0')}-${it.dealDay.padStart(2, '0')}`,
    price, canceled: it.cdealType === 'O',
  };
  return { trade_key: tradeKeyOf(row), ...row };
}

async function fetchMonth(lawd: string, ym: string): Promise<{ items: Record<string, string>[]; calls: number }> {
  const items: Record<string, string>[] = [];
  let calls = 0;
  for (let page = 1; ; page++) {
    const qs = `serviceKey=${encodeURIComponent(serviceKey())}&LAWD_CD=${lawd}&DEAL_YMD=${ym}&pageNo=${page}&numOfRows=1000`;
    const res = await fetch(`${ENDPOINT}?${qs}`, { cache: 'no-store' });
    calls++;
    const { total, items: got } = parseTradesXml(await res.text());
    items.push(...got);
    if (items.length >= total || !got.length) return { items, calls };
  }
}

/**
 * 진행 중인 아파트 물건이 있는 지역의 실거래를 받아 저장한다.
 * propertyIds 를 주면 그 물건들의 지역만.
 */
export async function syncTrades(opts: { propertyIds?: string[] } = {}): Promise<MolitReport> {
  const rep: MolitReport = { enabled: molitEnabled(), areas: [], calls: 0, saved: 0, remaining: 0, noRegion: 0, errors: [] };
  if (!rep.enabled) return rep;
  const want = opts.propertyIds ? new Set(opts.propertyIds) : null;
  const props = (await propsRepo.listProperties('active')).filter((p) => p.cat === 'apt' && (!want || want.has(p.id)));

  // 1. 지역코드 — 같은 시군구는 한 번만 묻는다. 법정동·지번이 비어 있으면 좌표로 채운다.
  const areas = new Map<string, { sido: string; gu: string; lawd: string }>();
  const now = nowIso();
  for (const p of props) {
    if (p.lat == null || p.lng == null) { rep.noRegion++; continue; }
    const key = `${p.sido}|${p.gu}`;
    try {
      const needDong = !p.dong, needLot = !p.jibun;
      if (!areas.has(key) || needDong) {
        const r = await regionOf(Number(p.lat), Number(p.lng));
        if (r && !areas.has(key)) areas.set(key, { sido: p.sido, gu: p.gu, lawd: r.code.slice(0, 5) });
        if (r && needDong && r.dong) { await propsRepo.updateProperty(p.id, { dong: r.dong, updated_at: now }); }
      }
      if (needLot) {
        const lot = await lotOf(Number(p.lat), Number(p.lng));
        if (lot) await propsRepo.updateProperty(p.id, { jibun: lot, updated_at: now });
      }
    } catch (e) {
      rep.errors.push(`${p.case_no}: ${e instanceof Error ? e.message : String(e)}`);
    }
  }

  // 2. 받을 달 정하기
  const state = ((await settingsRepo.listSettings()).find((s) => s.key === STATE_KEY)?.value ?? {}) as Record<string, Record<string, string>>;
  const months = recentMonths(todayKst(), MONTHS);
  const jobs: { area: { sido: string; gu: string; lawd: string }; ym: string }[] = [];
  for (const area of areas.values()) {
    rep.areas.push(area.gu);
    months.forEach((ym, i) => { if (i < REFRESH_RECENT || !state[area.lawd]?.[ym]) jobs.push({ area, ym }); });
  }

  // 3. 받아서 저장 (한 번에 MAX_CALLS 까지)
  const rows = new Map<string, TradeRow>();
  for (const job of jobs) {
    if (rep.calls >= MAX_CALLS) { rep.remaining++; continue; }
    try {
      const { items, calls } = await fetchMonth(job.area.lawd, job.ym);
      rep.calls += calls;
      items.forEach((it) => { const r = toTradeRow(it, job.area); if (r) rows.set(r.trade_key, r); });
      (state[job.area.lawd] ??= {})[job.ym] = now;
    } catch (e) {
      rep.errors.push(`${job.area.gu} ${job.ym}: ${e instanceof Error ? e.message : String(e)}`);
      if (/서비스키|SERVICE_KEY|LIMITED/i.test(String(e))) break; // 키 문제·한도 초과면 더 부르지 않는다
    }
  }
  if (rows.size) await marketRepo.upsertTrades([...rows.values()]);
  rep.saved = rows.size;
  await settingsRepo.saveSetting({ key: STATE_KEY, value: state, version: 1, updated_at: now });
  return rep;
}
