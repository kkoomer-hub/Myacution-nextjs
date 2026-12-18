import 'server-only';
/* =========================================================
   services/notion.ts — 노션 「경매 물건 모니터링」 DB에서 물건 가져오기
   - 노션은 읽기만 한다. 서버에서만 부르고, 토큰은 브라우저로 가지 않는다.
   - 매각기일이 내일 이후인 물건만 가져온다 (오늘 매각되는 물건은 이미 입찰이 끝났거나 진행 중이다).
   - 바꿀 수 없는 줄은 건너뛰고 이유를 보여 준다 (CSV와 달리 노션 자료는 여기서 고칠 수 없으므로).
   - 같은 물건인지는 마이옥션 물건 번호(상세링크 끝 숫자)로 가린다.
   - 법원은 노션에 없다. 사건번호 뒤에 (안산)처럼 적혀 있을 때만 채우고, 나머지는 '법원 미확인'.
   - 노션의 판정·배제사유·예상낙찰가는 가져오지 않는다. 판정은 이 앱이 다시 한다.
   ========================================================= */
import * as propsRepo from '../repositories/properties';
import type { PropertyRow } from '../repositories/properties';
import { env } from '../env';
import { todayKst } from '../time';
import { UserError } from './errors';
import { fillMissingCoordinates, type GeocodeReport } from './geocode';
import { saveProperties } from './imports';
import { syncTrades, type MolitReport } from './molit';
import { parseInput, type PropertyInput } from './properties';

const NOTION_VERSION = '2025-09-03';
/** 노션 자료에는 법원이 없다. 법원은 물건 수정 화면에서 고칠 수 있다. */
export const NOTION_COURT = '법원 미확인';

export interface NotionReport {
  saved: boolean;
  total: number;       // 노션 전체 줄
  upcoming: number;    // 그중 매각기일이 내일 이후
  created: number;
  updated: number;
  skipped: { caseNo: string; message: string }[];
  sample: { caseNo: string; complex: string; gu: string; saleDate: string; minPrice: number }[];
  geocode?: GeocodeReport; // 저장 뒤 좌표 자동 채우기 결과
  trades?: MolitReport;     // 저장 뒤 국토부 실거래 조회 결과
}

/* ---------- 노션 값 읽기 ---------- */

type Cell = string | number | null;
export type NotionRow = Record<string, Cell>;

interface NotionProp { type: string; [k: string]: unknown }

function plain(p: NotionProp): Cell {
  const v = p[p.type] as unknown;
  switch (p.type) {
    case 'title': case 'rich_text': return (v as { plain_text: string }[]).map((x) => x.plain_text).join('').trim();
    case 'select': case 'status': return (v as { name: string } | null)?.name ?? null;
    case 'number': return v as number | null;
    case 'date': return (v as { start: string } | null)?.start ?? null;
    case 'url': case 'phone_number': case 'email': return v as string | null;
    case 'multi_select': return (v as { name: string }[]).map((x) => x.name).join(',') || null;
    case 'relation': return (v as { id: string }[]).map((x) => x.id).join(',') || null; // 연결된 페이지 id, 쉼표로 구분
    default: return null;
  }
}

async function notion(path: string, body: unknown): Promise<Record<string, unknown>> {
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(`https://api.notion.com/v1/${path}`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${env('NOTION_TOKEN').trim()}`, 'Notion-Version': NOTION_VERSION, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      cache: 'no-store',
    });
    if (res.status === 429 && attempt < 5) { // 요청이 많으면 노션이 잠깐 기다리라고 한다
      await new Promise((r) => setTimeout(r, (Number(res.headers.get('retry-after')) || 1) * 1000));
      continue;
    }
    const json = await res.json() as Record<string, unknown>;
    if (!res.ok) {
      if (res.status === 401) throw new UserError('노션 토큰이 올바르지 않습니다. NOTION_TOKEN 값을 확인하세요 (내 컴퓨터는 .env.local, 운영 사이트는 Vercel 환경변수).');
      if (res.status === 404) throw new UserError('노션 DB를 찾지 못했습니다. DB의 「… → 연결」에 통합이 추가되어 있는지 확인하세요.');
      throw new UserError(`노션 오류: ${String(json.message ?? res.status)}`);
    }
    return json;
  }
}

/** 데이터 소스의 모든 줄을 읽는다 (한 번에 100줄, 노션 제한인 초당 3회를 넘지 않게) */
async function readAll(): Promise<NotionRow[]> {
  return (await readDataSource(env('NOTION_DATA_SOURCE_ID').trim())).map((p) => p.row);
}

/** 아무 데이터 소스나 끝까지 읽는다. 페이지 id도 함께 돌려준다 (다시 가져올 때 같은 줄을 찾으려고) */
export async function readDataSource(id: string): Promise<{ pageId: string; row: NotionRow }[]> {
  const rows: { pageId: string; row: NotionRow }[] = [];
  let cursor: string | undefined;
  do {
    const r = await notion(`data_sources/${encodeURIComponent(id)}/query`, { page_size: 100, ...(cursor ? { start_cursor: cursor } : {}) });
    for (const page of r.results as { id: string; properties: Record<string, NotionProp> }[]) {
      rows.push({ pageId: page.id, row: Object.fromEntries(Object.entries(page.properties).map(([k, p]) => [k, plain(p)])) });
    }
    cursor = r.has_more ? String(r.next_cursor) : undefined;
    if (cursor) await new Promise((res) => setTimeout(res, 350));
  } while (cursor);
  return rows;
}

/* ---------- 노션 줄 → 물건 ---------- */

/** 노션 '특수권리' 글에서 판정 엔진이 아는 권리 이름을 뽑는다 */
const RIGHT_WORDS: [RegExp, string][] = [
  [/대항력\s*임차인/, '대항력임차인'],
  [/선순위\s*임차권/, '선순위임차권'],
  [/선순위\s*전세권/, '선순위전세권'],
  [/임차권\s*등기/, '임차권등기'],
  [/HUG|인수\s*조건\s*변경/, 'HUG인수조건변경'],
  [/위반\s*건축물/, '위반건축물'],
  [/대지권\s*미등기/, '대지권미등기'],
  [/지분\s*매각/, '지분매각'],
  [/별도\s*등기/, '별도등기'],
  [/구분\s*지상권/, '구분지상권'],
  [/법정\s*지상권/, '법정지상권'],
  [/유치권/, '유치권'],
  [/가등기/, '선순위가등기'],
  [/가처분/, '선순위가처분'],
  [/토지만\s*매각/, '토지만매각'],
  [/건물만\s*매각/, '건물만매각'],
  [/재매각/, '재매각'],
  [/특별\s*매각\s*조건/, '특별매각조건'],
];
/** 판독이 불확실하다는 표시 → 확인필요 사유로 넘긴다 */
const UNSURE_WORDS: [RegExp, string][] = [
  [/판독\s*실패/, '노션 기록에 판독 실패 표시'],
  [/재확인/, '노션 기록에 재확인 필요 표시'],
  [/중복\s*사건/, '노션 기록에 중복사건 표시'],
];

export function parseRights(text: string): { rights: string[]; notes: string[] } {
  // [공시지가 …] [투기과열지구 …] 같은 꼬리표와 괄호 속 설명(예: "없음(동일 단지 타 호실은 위반건축물)")은 권리가 아니다
  const body = text.replace(/\[[^\]]*\]/g, ' ').replace(/\([^)]*\)/g, ' ');
  const rights = RIGHT_WORDS.filter(([re]) => re.test(body)).map(([, name]) => name);
  const notes = UNSURE_WORDS.filter(([re]) => re.test(text)).map(([, n]) => n);
  return { rights: [...new Set(rights)], notes };
}

/** 사건번호 뒤 괄호에 적힌 법원 약칭 → 법원 이름. 같은 사건번호가 다른 법원에 있을 때 노션이 이렇게 적는다 */
const COURT_HINT: Record<string, string> = {
  '서울중앙': '서울중앙지방법원', '서울동부': '서울동부지방법원', '서울서부': '서울서부지방법원',
  '서울남부': '서울남부지방법원', '서울북부': '서울북부지방법원',
  '의정부': '의정부지방법원', '고양': '의정부지방법원 고양지원', '남양주': '의정부지방법원 남양주지원',
  '인천': '인천지방법원', '부천': '인천지방법원 부천지원',
  '수원': '수원지방법원', '성남': '수원지방법원 성남지원', '여주': '수원지방법원 여주지원',
  '평택': '수원지방법원 평택지원', '안산': '수원지방법원 안산지원', '안양': '수원지방법원 안양지원',
};

/** '2026타경173(2)' → 물건번호 2.  '2026타경133(안산)' → 법원 수원지방법원 안산지원 */
export function splitCaseNo(raw: string): { caseNo: string; itemNo: number; court: string | null } {
  const m = raw.replace(/\s/g, '').match(/^(\d{4}타경\d+)(?:\(([^)]+)\))?$/);
  if (!m) throw new Error(`사건번호 형식을 알 수 없습니다: ${raw}`);
  const tail = m[2] ?? '';
  if (!tail) return { caseNo: m[1], itemNo: 1, court: null };
  if (/^\d+$/.test(tail)) return { caseNo: m[1], itemNo: Number(tail), court: null };
  const court = COURT_HINT[tail.replace(/(지방법원|지법|지원)$/, '')];
  if (!court) throw new Error(`사건번호 뒤 법원 표시를 알 수 없습니다: ${raw}`);
  return { caseNo: m[1], itemNo: 1, court };
}

/** 최저가율(감정가 대비 누적 비율)과 유찰 횟수로 회차당 저감률을 구한다. 예: 0.49, 2회 → 0.7 */
export function dropRateOf(minRate: number | null, stage: number): number {
  if (!stage || minRate == null || !(minRate > 0 && minRate < 1)) return 0.8;
  const r = Math.round(minRate ** (1 / stage) * 100) / 100;
  return r >= 0.5 && r <= 0.95 ? r : 0.8;
}

const text = (v: Cell): string => (v == null ? '' : String(v).trim());
const numCell = (v: Cell): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);

export interface NotionItem extends PropertyInput { sourceItemId: string | null; sourceUrl: string | null; parseNotes: string[] }

export function notionRowToInput(r: NotionRow): NotionItem {
  const { caseNo, itemNo, court } = splitCaseNo(text(r['사건번호']));
  const sido = text(r['시도']), gu = text(r['시군구']);
  if (!sido) throw new Error('시도가 비어 있습니다');
  if (!gu) throw new Error('시군구가 비어 있습니다');
  const saleDate = text(r['매각기일']).slice(0, 10);
  if (!saleDate) throw new Error('매각기일이 비어 있습니다');
  const dong = text(r['법정동']), complex = text(r['단지명']);
  const stage = numCell(r['유찰']) ?? 0;
  const market = numCell(r['시세']);
  const { rights, notes } = parseRights(text(r['특수권리']));
  const url = text(r['상세링크']) || null;
  const v = parseInput({
    court: court ?? NOTION_COURT, caseNo, itemNo, cat: 'apt', kind: '아파트',
    sido, gu, dong, jibun: '', complex,
    address: [sido, gu, dong, complex].filter(Boolean).join(' '),
    areaM2: numCell(r['전용면적']), floor: null, lat: null, lng: null,
    appraisal: Math.round(numCell(r['감정가']) ?? 0), minPrice: Math.round(numCell(r['최저가']) ?? 0),
    stage, dropRate: dropRateOf(numCell(r['최저가율']), stage), saleDate, status: 'active',
    rights, malso: '', resale: false,
    // 노션의 시세는 마이옥션 화면에 표시된 값이다. 실거래로 검증한 값이 아니므로 '수동 입력 시세'로 넣는다 (판정에서 주의로 표시됨)
    marketManual: market && market > 0 ? Math.round(market) : null,
    households: null, unpaidFee: null, eviction: null,
    specStatus: 'unchecked', specComment: '', tenants: [], claimDeadline: null, seniorClaims: null,
  });
  return { ...v, sourceItemId: url?.match(/\/view\/(\d+)/)?.[1] ?? null, sourceUrl: url, parseNotes: notes };
}

/* ---------- 가져오기 ---------- */

/**
 * save=false 면 검사만 한다. limit 을 주면 매각기일이 가까운 순으로 그 건수만 가져온다 (시험용).
 * minDaysAhead: 매각기일이 오늘로부터 며칠 뒤 이상인 물건만 (기본 1 = 내일부터).
 */
export async function importNotion(save: boolean, limit?: number, minDaysAhead = 1): Promise<NotionReport> {
  const all = await readAll();
  const today = todayKst();
  const from = new Date(Date.parse(`${today}T00:00:00Z`) + Math.max(1, minDaysAhead) * 86400000).toISOString().slice(0, 10);
  const rep: NotionReport = { saved: false, total: all.length, upcoming: 0, created: 0, updated: 0, skipped: [], sample: [] };

  const upcoming = all
    .filter((r) => text(r['매각기일']).slice(0, 10) >= from)
    .sort((a, b) => text(a['매각기일']).localeCompare(text(b['매각기일'])));
  rep.upcoming = upcoming.length;

  const existing = await propsRepo.listProperties();
  const bySourceId = new Map(existing.filter((p) => p.source_item_id).map((p) => [p.source_item_id!, p]));
  const byKey = new Map(existing.map((p) => [`${p.court}|${p.case_no}|${p.item_no}`, p]));

  const creates: NotionItem[] = [];
  const updates: { id: string; v: NotionItem }[] = [];
  const seen = new Set<string>();
  for (const r of upcoming) {
    if (limit && creates.length + updates.length >= limit) break;
    const label = text(r['사건번호']) || '(사건번호 없음)';
    try {
      const v = notionRowToInput(r);
      const key = `${v.court}|${v.caseNo}|${v.itemNo}`;
      if (seen.has(key)) throw new Error('노션에 같은 사건번호가 두 번 있습니다');
      seen.add(key);
      const old: PropertyRow | undefined = (v.sourceItemId && bySourceId.get(v.sourceItemId)) || byKey.get(key);
      if (old && old.source_item_id && v.sourceItemId && old.source_item_id !== v.sourceItemId) {
        throw new Error('같은 사건번호의 다른 물건이 이미 있습니다 (법원이 다를 수 있음). 직접 확인해 주세요');
      }
      // 노션에 법원이 없으면, 수정 화면에서 고친 법원은 다시 가져와도 그대로 둔다
      if (old) updates.push({ id: old.id, v: v.court === NOTION_COURT ? { ...v, court: old.court } : v }); else creates.push(v);
    } catch (e) {
      rep.skipped.push({ caseNo: label, message: e instanceof Error ? e.message : String(e) });
    }
  }
  rep.created = creates.length; rep.updated = updates.length;
  rep.sample = [...creates, ...updates.map((u) => u.v)].slice(0, 10)
    .map((v) => ({ caseNo: v.caseNo + (v.itemNo > 1 ? `(${v.itemNo})` : ''), complex: v.complex, gu: v.gu, saleDate: v.saleDate, minPrice: v.minPrice }));
  if (!save || !(creates.length + updates.length)) return rep;

  await saveProperties(
    creates.map((v) => ({ v, source: 'notion', sourceItemId: v.sourceItemId, sourceUrl: v.sourceUrl, parseNotes: v.parseNotes })),
    updates.map(({ id, v }) => ({ id, v, sourceUrl: v.sourceUrl, parseNotes: v.parseNotes })),
  );
  rep.saved = true;
  rep.geocode = await fillMissingCoordinates(); // 좌표가 빈 물건의 위치를 찾아 둔다 (매각기일 가까운 순)
  rep.trades = await syncTrades();               // 그 지역의 국토부 실거래를 받아 둔다
  return rep;
}
