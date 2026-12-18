/* 노션 가져오기 테스트 — 노션 응답은 가짜로 만들고, 저장은 메모리 저장소에 한다 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '@/server/db';
import { dropRateOf, importNotion, notionRowToInput, parseRights, splitCaseNo, type NotionRow } from '@/server/services/notion';
import * as properties from '@/server/services/properties';
import { loadWorkspace } from '@/server/services/workspace';

const day = (n: number) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);

const row = (over: NotionRow = {}): NotionRow => ({
  사건번호: '2026타경4520', 시도: '경기', 시군구: '고양시 일산동구', 법정동: '식사동', 단지명: '위시티일산자이1단지',
  전용면적: 162.71, 감정가: 726000000, 최저가: 508200000, 최저가율: 0.7, 유찰: 1, 시세: 696000000,
  매각기일: day(10), 특수권리: '', 상세링크: 'https://www.my-auction.co.kr/view/1562116',
  판정: '통과', 배제사유: '', 상태: '신규', ...over,
});

/** 노션 API 응답 모양: 칸마다 type 과 값 */
function page(r: NotionRow) {
  const props: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(r)) {
    if (k === '사건번호') props[k] = { type: 'title', title: [{ plain_text: v }] };
    else if (k === '매각기일') props[k] = { type: 'date', date: v ? { start: v } : null };
    else if (k === '상세링크') props[k] = { type: 'url', url: v };
    else if (k === '시도' || k === '시군구' || k === '판정' || k === '상태') props[k] = { type: 'select', select: v ? { name: v } : null };
    else if (typeof v === 'number' || v === null) props[k] = { type: 'number', number: v };
    else props[k] = { type: 'rich_text', rich_text: v ? [{ plain_text: v }] : [] };
  }
  return { properties: props };
}

function fakeNotion(rows: NotionRow[], pageSize = 2) {
  const calls: unknown[] = [];
  vi.stubGlobal('fetch', vi.fn(async (_url: string, init: { body: string }) => {
    const body = JSON.parse(init.body); calls.push(body);
    const start = Number(body.start_cursor ?? 0);
    const slice = rows.slice(start, start + pageSize);
    const more = start + pageSize < rows.length;
    return new Response(JSON.stringify({ results: slice.map(page), has_more: more, next_cursor: more ? String(start + pageSize) : null }), { status: 200 });
  }));
  return calls;
}

beforeEach(async () => {
  process.env.NOTION_TOKEN = 'ntn_test';
  process.env.NOTION_DATA_SOURCE_ID = 'ds-test';
  for (const t of ['properties', 'property_reviews', 'market_trades', 'sale_results', 'clients', 'app_settings']) await db().remove(t, {});
});
afterEach(() => { vi.unstubAllGlobals(); });

describe('노션 값 바꾸기', () => {
  it('사건번호에서 물건번호를 나눈다', () => {
    expect(splitCaseNo('2026타경173(2)')).toEqual({ caseNo: '2026타경173', itemNo: 2, court: null });
    expect(splitCaseNo('2025타경512963')).toEqual({ caseNo: '2025타경512963', itemNo: 1, court: null });
    expect(splitCaseNo('2026타경133(안산)')).toEqual({ caseNo: '2026타경133', itemNo: 1, court: '수원지방법원 안산지원' });
    expect(splitCaseNo('2025타경1822(인천)').court).toBe('인천지방법원');
    expect(() => splitCaseNo('2026타경1(화성)')).toThrow('법원 표시');
    expect(() => splitCaseNo('중복')).toThrow();
  });

  it('최저가율과 유찰 횟수로 회차당 저감률을 구한다', () => {
    expect(dropRateOf(0.7, 1)).toBe(0.7);
    expect(dropRateOf(0.49, 2)).toBe(0.7);
    expect(dropRateOf(0.64, 2)).toBe(0.8);
    expect(dropRateOf(1, 0)).toBe(0.8);   // 신건은 알 수 없으므로 기본값
    expect(dropRateOf(0, 3)).toBe(0.8);   // '최저가율 0%' 같은 이상값
  });

  it('특수권리 글에서 권리 이름만 뽑고, 꼬리표와 괄호 설명은 무시한다', () => {
    expect(parseRights('[공시지가 2~3억] [투기과열지구,조정대상지역]').rights).toEqual([]);
    expect(parseRights('대항력임차인·HUG·임차권·인수조건변경·임차권등기').rights)
      .toEqual(['대항력임차인', '임차권등기', 'HUG인수조건변경']);
    expect(parseRights('없음(동일 단지 타 호실은 위반건축물)').rights).toEqual([]);
    expect(parseRights('누적유찰 1회').rights).toEqual([]);
    expect(parseRights('단지명 판독실패').notes).toEqual(['노션 기록에 판독 실패 표시']);
  });

  it('노션 한 줄을 물건으로 바꾼다', () => {
    const v = notionRowToInput(row({ 사건번호: '2026타경173(2)', 특수권리: '지분매각' }));
    expect(v).toMatchObject({
      court: '법원 미확인', caseNo: '2026타경173', itemNo: 2, cat: 'apt', sido: '경기', gu: '고양시 일산동구',
      address: '경기 고양시 일산동구 식사동 위시티일산자이1단지', appraisal: 726000000, minPrice: 508200000,
      stage: 1, dropRate: 0.7, marketManual: 696000000, rights: ['지분매각'], specStatus: 'unchecked',
      sourceItemId: '1562116', sourceUrl: 'https://www.my-auction.co.kr/view/1562116',
    });
  });

  it('필수 값이 없으면 오류', () => {
    expect(() => notionRowToInput(row({ 시도: null }))).toThrow('시도');
    expect(() => notionRowToInput(row({ 감정가: null }))).toThrow();
  });
});

describe('노션 가져오기', () => {
  const rows = [
    row(),
    row({ 사건번호: '2025타경33700', 상세링크: 'https://www.my-auction.co.kr/view/2', 매각기일: day(3), 시세: null }),
    row({ 사건번호: '2024타경12063', 상세링크: 'https://www.my-auction.co.kr/view/3', 매각기일: day(-5) }), // 지난 물건
    row({ 사건번호: '2024타경1', 상세링크: 'https://www.my-auction.co.kr/view/4', 시도: null }),           // 건너뜀
    row({ 사건번호: '2024타경2', 상세링크: 'https://www.my-auction.co.kr/view/5', 단지명: '단지명 판독실패', 특수권리: '단지명 판독실패' }),
  ];

  it('검사만 하면 저장하지 않고, 노션을 끝까지 나눠 읽는다', async () => {
    const calls = fakeNotion(rows);
    const rep = await importNotion(false);
    expect(calls.length).toBe(3); // 2줄씩 3번
    expect(rep).toMatchObject({ saved: false, total: 5, upcoming: 4, created: 3, updated: 0 });
    expect(rep.skipped).toEqual([{ caseNo: '2024타경1', message: '시도가 비어 있습니다' }]);
    expect(rep.sample[0].caseNo).toBe('2025타경33700'); // 매각기일이 가까운 순
    expect(await db().select('properties', 'id')).toHaveLength(0);
  });

  it('저장하면 판정까지 이어지고, 모르는 값은 확인필요', async () => {
    fakeNotion(rows);
    await importNotion(true);
    const ws = await loadWorkspace('테스트');
    expect(ws.properties).toHaveLength(3);
    const noMarket = ws.properties.find((p) => p.caseNo === '2025타경33700')!;
    expect(ws.analyses[''].find((a) => a.pid === noMarket.id)!.gates[1].verdict).toBe('check');
    const unsure = ws.properties.find((p) => p.caseNo === '2024타경2')!;
    expect(unsure.checks).toContain('판독 불확실: 노션 기록에 판독 실패 표시');
    expect(unsure.sourceUrl).toBe('https://www.my-auction.co.kr/view/5');
  });

  it('다시 가져오면 중복 없이 갱신하고, 내가 입력한 값과 고친 법원은 그대로 둔다', async () => {
    fakeNotion(rows);
    await importNotion(true);
    const ws = await loadWorkspace('테스트');
    const id = ws.properties.find((p) => p.caseNo === '2026타경4520')!.id;
    await properties.saveMemo(id, { text: '현장 확인함', checks: {} });
    await properties.setFavorite(id, true);
    const cur = (await properties.getPropertyInput(id))!;
    await properties.updateProperty(id, cur.reviewVersion, { ...cur.input, court: '의정부지방법원 고양지원' });

    fakeNotion([row({ 최저가: 400000000, 유찰: 2, 최저가율: 0.49 }), ...rows.slice(1)]);
    const rep = await importNotion(true, 10);
    expect(rep).toMatchObject({ created: 0, updated: 3 });
    const after = await loadWorkspace('테스트');
    expect(after.properties).toHaveLength(3);
    const p = after.properties.find((x) => x.id === id)!;
    expect(p).toMatchObject({ minPrice: 400000000, stage: 2, dropRate: 0.7, court: '의정부지방법원 고양지원' });
    expect(after.memo[id]?.text).toBe('현장 확인함');
    expect(after.favs).toContain(id);
  });

  it('limit 만큼만 가져온다 (시험용)', async () => {
    fakeNotion(rows);
    const rep = await importNotion(true, 2);
    expect(rep.created).toBe(2);
    expect(await db().select('properties', 'id')).toHaveLength(2);
  });

  it('토큰이 틀리면 알아볼 수 있는 오류', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ message: 'API token is invalid.' }), { status: 401 })));
    await expect(importNotion(false)).rejects.toThrow('NOTION_TOKEN');
  });
});
