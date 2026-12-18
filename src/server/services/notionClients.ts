import 'server-only';
/* =========================================================
   services/notionClients.ts — 노션 「고객」 DB에서 계약 고객 가져오기
   - 노션은 읽기만 한다. 같은 고객인지는 노션 페이지 id(notion_page_id)로 가린다.
   - 연결된 「고객 요구사항 DB」(통화 기록)에서 전화번호·시도·시군구·예산을 보탠다.
     그 DB가 통합에 연결돼 있지 않으면 건너뛰고 알려 준다.
   - 노션에는 소득·부채가 없다. 새 고객은 0으로 넣고 "확인 필요"로 표시한다.
     다시 가져와도 소득·부채·동의 여부처럼 앱에서 직접 입력하는 값은 건드리지 않는다.
   - 낙찰·환불로 끝난 고객은 가져오지 않는다.
   ========================================================= */
import { randomUUID } from 'node:crypto';
import type { Cat, HouseStatus } from '@/lib/types';
import { encryptOrNull } from '../crypto';
import * as clientsRepo from '../repositories/clients';
import type { ClientRow } from '../repositories/clients';
import { optionalEnv } from '../env';
import { nowIso, todayKst } from '../time';
import { UserError } from './errors';
import { readDataSource, type NotionRow } from './notion';

export interface NotionClientReport {
  saved: boolean;
  total: number;        // 노션 「고객」 전체
  created: number;
  updated: number;
  skipped: { name: string; message: string }[];
  callsLinked: boolean; // 「고객 요구사항 DB」를 읽었는지
  callsWarning: string;
  sample: { name: string; houseStatus: HouseStatus; cash: number; prefSido: string[]; prefCats: Cat[]; phone: boolean; needs: string[] }[];
}

/** 노션에서 가져온 내용이 메모의 어디서부터인지 알리는 표시. 그 앞은 앱에서 쓴 메모라 다시 가져와도 남긴다. */
export const NOTE_MARK = '[노션]';
const DONE_STAGES = new Set(['낙찰', '환불']);

const text = (v: NotionRow[string]): string => (v == null ? '' : String(v).trim());
const numOrNull = (v: NotionRow[string]): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const list = (v: NotionRow[string]): string[] => text(v).split(',').map((x) => x.trim()).filter(Boolean);
const bareId = (id: string) => id.replace(/-/g, '').toLowerCase();

/* ---------- 노션 값 → 앱 값 ---------- */

const CAT_OF: Record<string, Cat> = {
  '아파트': 'apt', '빌라': 'villa', '오피스텔': 'villa', '단독·다가구': 'villa',
  '근린·상가': 'shop', '상가': 'shop', '토지': 'etc', '기타': 'etc',
};
export function catsOf(names: string[]): Cat[] {
  return [...new Set(names.map((n) => CAT_OF[n]).filter((c): c is Cat => !!c))];
}

/** 자유롭게 적은 지역 글에서 시도를 찾는다. 예: "군포 산본·당정" → 경기 */
const SIDO_WORDS: [string, RegExp][] = [
  ['서울', /서울|강남|서초|송파|강동|강북|강서|양천|마포|용산|성동|성수|광진|노원|도봉|은평|관악|동작|사당|영등포|구로|금천|중랑|동대문|서대문|종로|신촌|선릉|역삼|양재|미아|대림|잠실|목동/],
  ['경기', /경기|수원|광교|성남|분당|판교|용인|수지|고양|일산|부천|안산|단원|안양|평촌|군포|산본|의왕|과천|화성|동탄|평택|오산|시흥|광명|하남|남양주|양주|의정부|구리|김포|파주|이천|광주시|포천|동두천|여주|가평|양평|안성/],
  ['인천', /인천|송도|청라|부평|계양|연수|남동구|미추홀/],
];
export function sidoOf(...texts: string[]): string[] {
  const all = texts.join(' ');
  return SIDO_WORDS.filter(([, re]) => re.test(all)).map(([s]) => s);
}

export interface ParsedClient {
  name: string;
  stage: string;
  houseStatus: HouseStatus | null; // null: 노션에 없어 알 수 없음
  cash: number | null;
  residence: boolean | null;
  prefSido: string[];
  prefGu: string[];
  prefCats: Cat[];
  priceMax: number | null;
  phone: string;
  status: 'active' | 'paused';
  notionNote: string;  // 메모의 [노션] 뒷부분
  needs: string[];     // 확인 필요 항목
}

/**
 * 노션 「고객」 한 줄(과 연결된 통화 기록)을 앱 고객으로 바꾼다.
 * calls: 연결된 「고객 요구사항 DB」 줄들 (없으면 빈 배열)
 */
export function notionClientOf(r: NotionRow, calls: NotionRow[]): ParsedClient {
  const name = text(r['이름']);
  if (!name) throw new Error('이름이 비어 있습니다');
  const stage = text(r['단계']);
  if (DONE_STAGES.has(stage)) throw new Error(`이미 끝난 고객입니다 (단계: ${stage})`);

  const needs: string[] = ['소득·부채'];
  const houses = numOrNull(r['주택 수']);
  const loan = text(r['대출 구분']);
  let houseStatus: HouseStatus | null = null;
  if (loan === '생애최초') houseStatus = 'first';
  else if (loan === '서민실수요자') houseStatus = 'lowIncome';
  else if (houses != null && houses >= 2) { houseStatus = 'general'; needs.push(`다주택(${houses}주택) 대출 규제`); }
  else if (houses === 1) houseStatus = 'oneHouse';
  else if (loan === '일반' || houses === 0) houseStatus = 'general';
  if (!houseStatus) needs.push('주택 수·대출 구분');

  const eok = numOrNull(r['현금(억)']);
  const cash = eok != null && eok >= 0 ? Math.round(eok * 1e8) : null;
  if (cash == null) needs.push('보유 현금');

  const purpose = text(r['목적']);
  const residence = purpose === '실거주' ? true : purpose ? false : null;

  const region = text(r['지역']);
  const callSido = calls.map((c) => text(c['시도'])).filter((s) => s && s !== '기타');
  const prefSido = [...new Set([...sidoOf(region), ...callSido])];
  if (!prefSido.length) needs.push('희망 지역');
  const prefGu = [...new Set(calls.flatMap((c) => text(c['시군구']).split(/[,·/]/).map((x) => x.trim()).filter(Boolean)))];

  const prefCats = catsOf([...list(r['종류']), ...calls.flatMap((c) => list(c['물건종류']))]);
  if (!prefCats.length) needs.push('물건 종류');

  const budget = calls.map((c) => numOrNull(c['예산_최대_만원'])).find((x) => x != null && x > 0);
  const priceMax = budget ? Math.round(budget * 10000) : null;
  const phone = calls.map((c) => text(c['전화번호'])).find(Boolean) ?? '';

  const parts = [
    stage && `단계 ${stage}`,
    text(r['고객 구분']),
    purpose && `목적 ${purpose}`,
    region && `지역 ${region}`,
    text(r['평형']) && `평형 ${text(r['평형'])}`,
    priceMax && `예산 최대 ${Math.round(priceMax / 1e4).toLocaleString()}만원`,
    text(r['메모']),
    text(r['조건 변경 이력']) && `변경 이력 ${text(r['조건 변경 이력'])}`,
    `확인 필요: ${needs.join(', ')}`,
    `(${todayKst()} 가져옴)`,
  ].filter(Boolean).map((x) => String(x).replace(/\s*\n+\s*/g, ' '));

  return {
    name: name.slice(0, 50), stage, houseStatus, cash, residence, prefSido, prefGu, prefCats, priceMax, phone,
    status: stage === '보류' ? 'paused' : 'active',
    notionNote: `${NOTE_MARK} ${parts.join(' · ')}`, needs,
  };
}

/** 앱에서 쓴 메모는 남기고 [노션] 뒷부분만 바꾼다 */
export function mergeNote(old: string, notionNote: string): string {
  const i = old.indexOf(NOTE_MARK);
  const mine = (i >= 0 ? old.slice(0, i) : old).replace(/[\s/]+$/, '');
  return (mine ? `${mine} / ${notionNote}` : notionNote).slice(0, 2000);
}

/* ---------- 가져오기 ---------- */

/** 「고객 요구사항 DB」를 읽는다. 없거나 연결이 안 돼 있으면 이유와 함께 빈 값을 돌려준다. */
async function readCalls(): Promise<{ byId: Map<string, NotionRow>; warning: string }> {
  const id = optionalEnv('NOTION_CALLS_DATA_SOURCE_ID')?.trim();
  if (!id) return { byId: new Map(), warning: 'NOTION_CALLS_DATA_SOURCE_ID 가 없어 통화 기록(전화번호·예산)은 가져오지 않았습니다.' };
  try {
    const rows = await readDataSource(id);
    return { byId: new Map(rows.map((x) => [bareId(x.pageId), x.row])), warning: '' };
  } catch (e) {
    return { byId: new Map(), warning: `「고객 요구사항 DB」를 읽지 못해 전화번호·예산은 빼고 가져왔습니다. (${e instanceof Error ? e.message : String(e)})` };
  }
}

/** save=false 면 검사만 한다 */
export async function importNotionClients(save: boolean): Promise<NotionClientReport> {
  const clientsId = optionalEnv('NOTION_CLIENTS_DATA_SOURCE_ID')?.trim();
  if (!clientsId) throw new UserError('환경변수 NOTION_CLIENTS_DATA_SOURCE_ID(노션 「고객」 DB의 데이터 소스 ID)가 없습니다. 내 컴퓨터는 .env.local, 운영 사이트는 Vercel 환경변수에 넣고 다시 배포하세요.');
  const pages = await readDataSource(clientsId);
  const calls = await readCalls();
  const rep: NotionClientReport = {
    saved: false, total: pages.length, created: 0, updated: 0, skipped: [],
    callsLinked: !calls.warning, callsWarning: calls.warning, sample: [],
  };

  const existing = await clientsRepo.listClients();
  const byPage = new Map(existing.filter((c) => c.notion_page_id).map((c) => [bareId(c.notion_page_id!), c]));

  const items: { pageId: string; v: ParsedClient; old?: ClientRow }[] = [];
  for (const { pageId, row } of pages) {
    try {
      const linked = list(row['통화 요구사항']).map((id) => calls.byId.get(bareId(id))).filter((x): x is NotionRow => !!x);
      const v = notionClientOf(row, linked);
      items.push({ pageId: bareId(pageId), v, old: byPage.get(bareId(pageId)) });
    } catch (e) {
      rep.skipped.push({ name: text(row['이름']) || '(이름 없음)', message: e instanceof Error ? e.message : String(e) });
    }
  }
  rep.created = items.filter((x) => !x.old).length;
  rep.updated = items.length - rep.created;
  rep.sample = items.slice(0, 30).map(({ v }) => ({
    name: v.name, houseStatus: v.houseStatus ?? 'general', cash: v.cash ?? 0,
    prefSido: v.prefSido, prefCats: v.prefCats, phone: !!v.phone, needs: v.needs,
  }));
  if (!save || !items.length) return rep;

  for (const { pageId, v, old } of items) {
    const now = nowIso();
    if (!old) {
      await clientsRepo.insertClient({
        id: randomUUID(), name: v.name, phone_enc: encryptOrNull(v.phone), email_enc: null,
        house_status: v.houseStatus ?? 'general', income: 0, couple_income: 0, cash: v.cash ?? 0,
        annual_debt_pay: 0, non_housing_loan: 0, residence: v.residence ?? true,
        pref_sido: v.prefSido, pref_gu: v.prefGu, pref_cats: v.prefCats, area_min: null, area_max: null, price_max: v.priceMax,
        status: v.status, consent_at: null, note: v.notionNote.slice(0, 2000), version: 1, created_at: now, updated_at: now,
        notion_page_id: pageId,
      }).catch(columnHint);
      continue;
    }
    // 노션에 값이 있는 칸만 고친다. 소득·부채·동의는 앱에서 입력한 값을 그대로 둔다.
    const patch: Partial<ClientRow> = {
      name: v.name, status: v.status, note: mergeNote(old.note || '', v.notionNote), version: old.version + 1, updated_at: now,
    };
    if (v.houseStatus) patch.house_status = v.houseStatus;
    if (v.cash != null) patch.cash = v.cash;
    if (v.residence != null) patch.residence = v.residence;
    if (v.prefSido.length) patch.pref_sido = v.prefSido;
    if (v.prefGu.length) patch.pref_gu = v.prefGu;
    if (v.prefCats.length) patch.pref_cats = v.prefCats;
    if (v.priceMax) patch.price_max = v.priceMax;
    if (v.phone) patch.phone_enc = encryptOrNull(v.phone);
    await clientsRepo.updateClient(old.id, old.version, patch);
  }
  rep.saved = true;
  return rep;
}

/** notion_page_id 칸이 아직 없으면 무엇을 해야 하는지 알려 준다 */
function columnHint(e: unknown): never {
  const m = e instanceof Error ? e.message : String(e);
  if (/notion_page_id/.test(m)) throw new UserError('고객 테이블에 notion_page_id 칸이 없습니다. Supabase SQL Editor에서 supabase/migrations/003_client_notion.sql 을 먼저 실행해 주세요.');
  throw e;
}
