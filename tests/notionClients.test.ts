/* 노션 고객 가져오기 테스트 — 노션 응답은 가짜로 만들고, 저장은 메모리 저장소에 한다 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '@/server/db';
import type { NotionRow } from '@/server/services/notion';
import { catsOf, importNotionClients, mergeNote, notionClientOf, prospectOf, sidoOf } from '@/server/services/notionClients';
import * as clientsRepo from '@/server/repositories/clients';
import * as clients from '@/server/services/clients';
import { decryptOrEmpty } from '@/server/crypto';

const CLIENTS_DS = 'ds-clients', CALLS_DS = 'ds-calls';

/** 노션 API 응답 모양: 칸마다 type 과 값 */
function page(id: string, r: Record<string, unknown>) {
  const props: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(r)) {
    if (k === '이름' || k === '고객명') props[k] = { type: 'title', title: [{ plain_text: v }] };
    else if (['단계', '대출 구분', '목적', '고객 구분', '시도'].includes(k)) props[k] = { type: 'select', select: v ? { name: v } : null };
    else if (k === '종류' || k === '물건종류') props[k] = { type: 'multi_select', multi_select: (v as string[]).map((name) => ({ name })) };
    else if (k === '통화 요구사항') props[k] = { type: 'relation', relation: (v as string[]).map((id) => ({ id })) };
    else if (k === '전화번호') props[k] = { type: 'phone_number', phone_number: v };
    else if (typeof v === 'number' || v === null) props[k] = { type: 'number', number: v };
    else props[k] = { type: 'rich_text', rich_text: v ? [{ plain_text: v }] : [] };
  }
  return { id, properties: props };
}

function fakeNotion(clientPages: ReturnType<typeof page>[], callPages: ReturnType<typeof page>[], callsStatus = 200) {
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    if (url.includes(CALLS_DS)) {
      if (callsStatus !== 200) return new Response(JSON.stringify({ message: 'not shared' }), { status: callsStatus });
      return new Response(JSON.stringify({ results: callPages, has_more: false, next_cursor: null }), { status: 200 });
    }
    return new Response(JSON.stringify({ results: clientPages, has_more: false, next_cursor: null }), { status: 200 });
  }));
}

beforeEach(async () => {
  process.env.NOTION_TOKEN = 'ntn_test';
  process.env.NOTION_CLIENTS_DATA_SOURCE_ID = CLIENTS_DS;
  process.env.NOTION_CALLS_DATA_SOURCE_ID = CALLS_DS;
  process.env.PII_ENCRYPTION_KEY ||= Buffer.alloc(32, 7).toString('base64');
  for (const t of ['clients', 'app_settings']) await db().remove(t, {});
});
afterEach(() => { vi.unstubAllGlobals(); });

describe('노션 고객 값 바꾸기', () => {
  it('지역 글에서 시도를 찾는다', () => {
    expect(sidoOf('군포 산본·당정')).toEqual(['경기']);
    expect(sidoOf('선릉·역삼·양재·사당 → 성수·광교')).toEqual(['서울', '경기']);
    expect(sidoOf('서울 신촌(창천동)')).toEqual(['서울']);
    expect(sidoOf('')).toEqual([]);
  });

  it('노션 종류를 앱 용도로 바꾼다', () => {
    expect(catsOf(['근린·상가', '오피스텔', '단독·다가구', '토지'])).toEqual(['shop', 'villa', 'etc']);
  });

  it('대출 구분과 주택 수로 주택 상태를 정한다', () => {
    const of = (over: NotionRow) => notionClientOf({ 이름: '가', 단계: '계약만', ...over }, []);
    expect(of({ '대출 구분': '생애최초' }).houseStatus).toBe('first');
    expect(of({ '대출 구분': '서민실수요자' }).houseStatus).toBe('lowIncome');
    expect(of({ '주택 수': 1 }).houseStatus).toBe('oneHouse');
    expect(of({ '대출 구분': '전액 현금', '주택 수': 2 })).toMatchObject({ houseStatus: 'general' });
    expect(of({ '대출 구분': '전액 현금', '주택 수': 2 }).needs).toContain('다주택(2주택) 대출 규제');
    expect(of({ '대출 구분': '미확인' })).toMatchObject({ houseStatus: null });
    expect(of({ '대출 구분': '미확인' }).needs).toContain('주택 수·대출 구분');
  });

  it('낙찰·환불로 끝난 고객은 건너뛴다', () => {
    expect(() => notionClientOf({ 이름: '가', 단계: '낙찰' }, [])).toThrow('이미 끝난 고객');
    expect(() => notionClientOf({ 이름: '', 단계: '계약만' }, [])).toThrow('이름');
  });

  it('통화 기록에서 전화번호·시도·시군구·예산을 보탠다', () => {
    const v = notionClientOf(
      { 이름: '가', 단계: '보류', '현금(억)': 0.7, 목적: '시세차익', 지역: '', 종류: '' },
      [{ 시도: '경기', 시군구: '화성시', 전화번호: '010-1234-5678', 예산_최대_만원: 50000, 물건종류: '아파트' }],
    );
    expect(v).toMatchObject({
      cash: 70000000, residence: false, prefSido: ['경기'], prefGu: ['화성시'], prefCats: ['apt'],
      priceMax: 500000000, phone: '010-1234-5678', status: 'paused',
    });
    expect(v.notionNote.startsWith('[노션] 단계 보류')).toBe(true);
    expect(v.notionNote).not.toMatch(/—|→/);
  });

  it('메모는 앱에서 쓴 앞부분을 남기고 노션 부분만 바꾼다', () => {
    expect(mergeNote('', '[노션] 새것')).toBe('[노션] 새것');
    expect(mergeNote('직접 쓴 메모', '[노션] 새것')).toBe('직접 쓴 메모 / [노션] 새것');
    expect(mergeNote('직접 쓴 메모 / [노션] 옛것', '[노션] 새것')).toBe('직접 쓴 메모 / [노션] 새것');
  });
});

describe('노션 고객 가져오기', () => {
  const clientPages = [
    page('aaaa-1', { 이름: '김고객', 단계: '계약만', '대출 구분': '생애최초', '주택 수': 0, '현금(억)': 1.5, 목적: '실거주', 지역: '서울 강서', 종류: ['아파트'], 메모: '첫 메모', '통화 요구사항': ['cccc-1'] }),
    page('aaaa-2', { 이름: '박고객', 단계: '입찰 중(미낙찰)', 지역: '안산 단원구', 종류: ['오피스텔'], '통화 요구사항': [] }),
    page('aaaa-3', { 이름: '끝난고객', 단계: '낙찰', '통화 요구사항': [] }),
  ];
  const callPages = [page('cccc1', { 고객명: '김고객', 시도: '서울', 시군구: '강서구', 전화번호: '010-0000-1111', 예산_최대_만원: 60000, 물건종류: [] })];

  it('검사만 하면 저장하지 않는다', async () => {
    fakeNotion(clientPages, callPages);
    const rep = await importNotionClients(false);
    expect(rep).toMatchObject({ saved: false, total: 3, created: 2, updated: 0, callsLinked: true });
    expect(rep.skipped).toEqual([{ name: '끝난고객', message: '이미 끝난 고객입니다 (단계: 낙찰)' }]);
    expect(await clientsRepo.listClients()).toHaveLength(0);
  });

  it('저장하면 고객이 생기고, 다시 가져오면 앱에서 입력한 값은 그대로 둔다', async () => {
    fakeNotion(clientPages, callPages);
    await importNotionClients(true);
    let rows = await clientsRepo.listClients();
    expect(rows).toHaveLength(2);
    const kim = rows.find((r) => r.name === '김고객')!;
    expect(kim).toMatchObject({
      house_status: 'first', cash: 150000000, income: 0, residence: true, pref_sido: ['서울'], pref_gu: ['강서구'],
      pref_cats: ['apt'], price_max: 600000000, consent_at: null, notion_page_id: 'aaaa1',
    });
    expect(decryptOrEmpty(kim.phone_enc)).toBe('010-0000-1111');

    // 앱에서 소득·메모를 입력한 뒤 다시 가져온다
    await clients.updateClient(kim.id, kim.version, { income: 70000000, note: `내 메모 / ${kim.note}`, consent: true });
    const rep = await importNotionClients(true);
    expect(rep).toMatchObject({ created: 0, updated: 2 });
    rows = await clientsRepo.listClients();
    expect(rows).toHaveLength(2);
    const again = rows.find((r) => r.name === '김고객')!;
    expect(again.income).toBe(70000000);
    expect(again.consent_at).not.toBeNull();
    expect(again.note.startsWith('내 메모 / [노션]')).toBe(true);
  });

  it('통화 기록 DB를 못 읽어도 고객은 가져오고 이유를 알린다', async () => {
    fakeNotion(clientPages, callPages, 404);
    const rep = await importNotionClients(false);
    expect(rep.callsLinked).toBe(false);
    expect(rep.callsWarning).toContain('고객 요구사항 DB');
    expect(rep.created).toBe(2);
  });

  it('고객 DB ID가 없으면 무엇을 넣을지 알려 준다', async () => {
    delete process.env.NOTION_CLIENTS_DATA_SOURCE_ID;
    await expect(importNotionClients(false)).rejects.toThrow('NOTION_CLIENTS_DATA_SOURCE_ID');
  });
});

describe('상담 고객 가져오기', () => {
  const clientPages = [
    page('aaaa-1', { 이름: '김고객', 단계: '계약만', '통화 요구사항': ['cccc-1'] }),
    page('aaaa-2', { 이름: '끝난고객', 단계: '낙찰', '통화 요구사항': ['cccc-2'] }),
  ];
  const callPages = [
    page('cccc1', { 고객명: '김고객', 전화번호: '010-0000-1111' }),             // 계약 고객과 연결됨
    page('cccc2', { 고객명: '끝난고객', 전화번호: '010-0000-2222' }),           // 끝난 계약 고객과 연결됨
    page('dddd1', { 고객명: '최상담', 시도: '경기', 시군구: '영등포 / 성남 중원', 물건종류: ['빌라'], 전화번호: '010-3333-4444', 예산_최소_만원: 40000, 예산_최대_만원: 50000, 마지막통화일: '2026-10-20', 통화요약: '빌라 문의' }),
    page('dddd2', { 고객명: '최상담', 전화번호: '01033334444', 마지막통화일: '2026-09-01' }), // 같은 전화번호, 더 오래됨
    page('dddd3', { 고객명: '김평가(평가)', 전화번호: '010-9999-0000' }),
    page('dddd4', { 고객명: '홍길동(테스트3)' }),
    page('dddd5', { 고객명: '정연락(010-0000-1111 저장명)', 전화번호: '010 0000 1111' }), // 계약 고객과 같은 번호
  ];

  it('통화 기록 한 줄을 상담 고객으로 바꾼다', () => {
    const v = prospectOf({ 고객명: '최상담', 시도: '기타', 시군구: '영등포 / 성남 중원', 물건종류: '빌라,상가', 예산_최대_만원: 50000, 평수_최소: 30 });
    expect(v).toMatchObject({ houseStatus: null, cash: null, prefSido: ['서울', '경기'], prefCats: ['villa', 'shop'], priceMax: 500000000, status: 'active' });
    expect(v.notionNote).toContain('[노션] 상담 고객(계약 전)');
    expect(v.notionNote).toContain('예산 50,000만원 이하');
    expect(v.notionNote).toContain('평수 30평 이상');
    expect(() => prospectOf({ 고객명: '김평가(평가)' })).toThrow('시험용');
    expect(() => prospectOf({ 고객명: '이름(테스트12)' })).toThrow('시험용');
  });

  it('끄면 계약 고객만, 켜면 연결되지 않은 상담 고객도 가져온다', async () => {
    fakeNotion(clientPages, callPages);
    const off = await importNotionClients(false, false);
    expect(off).toMatchObject({ contractCount: 1, prospectCount: 0, prospects: false });

    const on = await importNotionClients(false, true);
    expect(on).toMatchObject({ contractCount: 1, prospectCount: 1, created: 2 });
    expect(on.sample.map((x) => [x.kind, x.name])).toEqual([['계약', '김고객'], ['상담', '최상담']]);
    const reasons = Object.fromEntries(on.skipped.map((x) => [x.name, x.message]));
    expect(reasons['김평가(평가)']).toBe('시험용 줄입니다');
    expect(reasons['홍길동(테스트3)']).toBe('시험용 줄입니다');
    expect(reasons['정연락(010-0000-1111 저장명)']).toBe('같은 전화번호의 고객을 이미 가져옵니다');
    expect(on.skipped.filter((x) => x.name === '최상담')).toHaveLength(1); // 오래된 중복 줄
  });

  it('상담 고객을 저장하고, 다시 가져와도 중복되지 않는다', async () => {
    fakeNotion(clientPages, callPages);
    await importNotionClients(true, true);
    await importNotionClients(true, true);
    const rows = await clientsRepo.listClients();
    expect(rows).toHaveLength(2);
    const p = rows.find((r) => r.name === '최상담')!;
    expect(p).toMatchObject({ notion_page_id: 'dddd1', price_max: 500000000, pref_sido: ['경기', '서울'] });
    expect(decryptOrEmpty(p.phone_enc)).toBe('010-3333-4444');
  });
});
