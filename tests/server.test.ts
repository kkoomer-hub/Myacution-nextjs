/* 서버 코드 테스트 — 메모리 저장소를 쓴다 (Supabase에 접속하지 않는다) */
import { beforeEach, describe, expect, it, vi } from 'vitest';

// 세션은 요청(쿠키)이 있어야 하므로 만들기·지우기만 가짜로 바꾼다
const created: string[] = [];
vi.mock('@/server/auth/session', () => ({
  createSession: vi.fn(async (id: string) => { created.push(id); }),
  destroySession: vi.fn(async () => {}),
}));

import { hashPassword, passwordProblem, verifyPassword } from '@/server/auth/password';
import { decrypt, encrypt } from '@/server/crypto';
import { db } from '@/server/db';
import * as auth from '@/server/services/auth';
import * as clients from '@/server/services/clients';
import { parseCsv } from '@/server/services/csv';
import { importCsv } from '@/server/services/imports';
import * as properties from '@/server/services/properties';
import * as settings from '@/server/services/settings';
import { clientAnalyses, loadWorkspace, matchCounts, propertyTrades, quoteBid } from '@/server/services/workspace';
import { todayKst } from '@/server/time';

const TABLES = ['users', 'sessions', 'properties', 'property_reviews', 'market_trades', 'sale_results', 'clients', 'app_settings'];
beforeEach(async () => {
  for (const t of TABLES) await db().remove(t, {});
  created.length = 0;
});

const future = () => new Date(Date.now() + 20 * 86400000).toISOString().slice(0, 10);
const past = (days: number) => new Date(Date.now() - days * 86400000).toISOString().slice(0, 10);

const input = (over: Record<string, unknown> = {}) => ({
  court: '서울중앙지방법원', caseNo: '2026타경100', itemNo: 1, cat: 'apt', kind: '아파트',
  sido: '서울', gu: '강남구', dong: '대치동', jibun: '316', complex: '테스트아파트', address: '서울 강남구 대치동 316',
  areaM2: 84.9, floor: 5, lat: null, lng: null, appraisal: 2_000_000_000, minPrice: 1_600_000_000, stage: 1, dropRate: 0.8,
  saleDate: future(), status: 'active', rights: [], malso: '근저당 2020.03.02', resale: false,
  marketManual: null, households: 1000, unpaidFee: 0, eviction: '보통',
  specStatus: 'clean', specComment: '', tenants: [], claimDeadline: null, seniorClaims: null, ...over,
});

const TRADES = (n: number, price = 210000) => ['용도,시도,시군구,법정동,지번,단지명,전용면적,층,계약일,거래금액(만원),해제',
  ...Array.from({ length: n }, (_x, i) => `아파트,서울,강남구,대치동,316,다른표기 아파트,84.9,${i + 3},${past(10 + i * 7)},${price + i},N`)].join('\n');
const SALES = (n: number) => ['법원,사건번호,물건번호,용도,시군구,법정동,단지명,유찰횟수,매각일,감정가,낙찰가,감정가÷시세,응찰자수',
  ...Array.from({ length: n }, (_x, i) => `서울중앙지방법원,2025타경${500 + i},1,아파트,강남구,대치동,테스트아파트,1,${past(20 + i * 9)},2000000000,${1_780_000_000 + i * 10_000_000},0.95,5`)].join('\n');

describe('비밀번호와 암호화', () => {
  it('해시는 매번 다르고, 맞는 비밀번호만 통과한다', async () => {
    const a = await hashPassword('correct horse battery'), b = await hashPassword('correct horse battery');
    expect(a).not.toBe(b);
    expect(a.startsWith('scrypt$')).toBe(true);
    expect(await verifyPassword('correct horse battery', a)).toBe(true);
    expect(await verifyPassword('wrong password!!', a)).toBe(false);
    expect(await verifyPassword('x', 'not-a-hash')).toBe(false);
    expect(passwordProblem('short')).toBeTruthy();
    expect(passwordProblem('long enough 123')).toBeNull();
  });

  it('연락처는 암호문으로 바뀌고, 다시 풀면 원래 값이다', () => {
    const c = encrypt('010-1234-5678');
    expect(c).not.toContain('1234');
    expect(decrypt(c)).toBe('010-1234-5678');
    expect(encrypt('010-1234-5678')).not.toBe(c);
    expect(() => decrypt(c.slice(0, -2) + 'AA')).toThrow();
  });
});

describe('로그인', () => {
  const add = async () => db().insert('users', [{
    id: 'u1', email: 'me@example.com', name: '나', password_hash: await hashPassword('right-password-1'),
    failed_count: 0, locked_until: null, created_at: new Date().toISOString(),
  }]);

  it('맞으면 세션을 만들고, 틀리면 만들지 않는다', async () => {
    await add();
    expect((await auth.login('ME@example.com ', 'right-password-1')).ok).toBe(true);
    expect(created).toEqual(['u1']);
    expect((await auth.login('me@example.com', 'nope')).ok).toBe(false);
    expect((await auth.login('nobody@example.com', 'right-password-1')).ok).toBe(false);
    expect(created).toHaveLength(1);
  });

  it('5번 틀리면 잠기고, 잠긴 동안은 맞는 비밀번호도 거부한다', async () => {
    await add();
    for (let i = 0; i < 5; i++) await auth.login('me@example.com', 'bad');
    const r = await auth.login('me@example.com', 'right-password-1');
    expect(r.ok).toBe(false);
    expect(created).toHaveLength(0);
    const [u] = await db().select('users', 'id');
    expect(new Date(u.locked_until as string).getTime()).toBeGreaterThan(Date.now());
  });
});

describe('CSV', () => {
  it('따옴표 안의 쉼표·줄바꿈과 BOM을 처리한다', () => {
    expect(parseCsv('﻿a,b\r\n"1,5","x ""y""\nz"\r\n\r\n')).toEqual([['a', 'b'], ['1,5', 'x "y"\nz']]);
  });
});

describe('물건', () => {
  it('등록하면 목록에 나오고, 같은 사건번호는 다시 등록할 수 없다', async () => {
    const { id } = await properties.createProperty(input());
    const w = await loadWorkspace('나');
    expect(w.properties.map((p) => p.id)).toEqual([id]);
    await expect(properties.createProperty(input())).rejects.toThrow('이미 등록된');
    await expect(properties.createProperty(input({ caseNo: '2026타경101', appraisal: 0 }))).rejects.toThrow();
  });

  it('명세서를 안 봤거나 시세를 모르면 통과가 되지 않는다', async () => {
    await properties.createProperty(input({ specStatus: 'unchecked' }));
    const [a] = (await loadWorkspace('나')).analyses[''];
    expect(a.gates[0].verdict).toBe('check');
    expect(a.gates[0].checks).toContain('매각물건명세서 미확인');
    expect(a.gates[1].verdict).toBe('check'); // 실거래 없음 → 배제가 아니라 확인필요
    expect(a.verdict).toBe('check');
  });

  it('실거래와 낙찰사례를 올리면 시세와 예상 낙찰가가 나온다', async () => {
    await properties.createProperty(input());
    expect((await importCsv('trades', TRADES(4), true)).saved).toBe(true);
    expect((await importCsv('sales', SALES(4), true)).saved).toBe(true);
    const w = await loadWorkspace('나');
    const a = w.analyses[''][0];
    expect(await propertyTrades(w.properties[0].id)).toHaveLength(4); // 지번으로 연결 (단지명 표기가 달라도)
    expect(w.properties[0].trades).toHaveLength(0); // 화면 공통 자료에는 실거래 목록을 싣지 않는다
    expect(a.mkt.source).toBe('실거래');
    expect(a.mkt.value).toBeGreaterThan(2_000_000_000);
    expect(a.est.ok).toBe(true);
    expect(a.verdict === 'pass' || a.verdict === 'caution').toBe(true);
    expect(a.score).not.toBeNull();
  });

  it('같은 파일을 두 번 올려도 중복되지 않는다', async () => {
    await importCsv('trades', TRADES(3), true);
    const again = await importCsv('trades', TRADES(3), true);
    expect(again.created).toBe(0);
    expect(again.updated).toBe(3);
    expect(await db().select('market_trades', 'trade_key')).toHaveLength(3);
    await importCsv('sales', SALES(3), true);
    await importCsv('sales', SALES(3), true);
    expect(await db().select('sale_results', 'id')).toHaveLength(3);
  });

  it('물건 파일: 오류가 한 줄이라도 있으면 아무것도 저장하지 않는다', async () => {
    const head = '법원,사건번호,물건번호,용도,종류,시도,시군구,법정동,지번,단지명,주소,전용면적,층,감정가,최저가,유찰횟수,저감율,매각기일,특수권리';
    const good = `서울중앙지방법원,2026타경1,1,아파트,아파트,서울,강남구,대치동,316,가,서울 강남구 대치동 316,84.9,5,"2,000,000,000",1600000000,1,0.8,${future()},대항력임차인;재매각`;
    const bad = `서울중앙지방법원,2026타경2,1,아파트,아파트,서울,강남구,대치동,316,나,서울 강남구 대치동 316,84.9,5,이십억,1600000000,1,0.8,${future()},`;
    const r = await importCsv('properties', [head, good, bad].join('\n'), true);
    expect(r.saved).toBe(false);
    expect(r.errors).toEqual([{ line: 3, message: "'감정가' 칸이 숫자가 아닙니다: 이십억" }]);
    expect(await db().select('properties', 'id')).toHaveLength(0);

    const ok = await importCsv('properties', [head, good].join('\n'), true);
    expect(ok).toMatchObject({ saved: true, created: 1, updated: 0 });
    const [row] = await db().select('properties', 'id');
    expect(row.appraisal).toBe(2_000_000_000);
    expect(row.rights).toEqual(['대항력임차인', '재매각']);
  });

  it('물건 파일을 다시 올리면 수집값만 바뀌고 내가 적은 메모·명세서 확인은 남는다', async () => {
    const head = '법원,사건번호,용도,종류,시도,시군구,주소,감정가,최저가,매각기일';
    const row = (min: number) => `수원지방법원,2026타경9,아파트,아파트,경기,수원시 영통구,경기 수원시 영통구 영통동 1,800000000,${min},${future()}`;
    await importCsv('properties', [head, row(640_000_000)].join('\n'), true);
    const [p] = await db().select('properties', 'id');
    const id = p.id as string;
    await properties.saveMemo(id, { text: '임장 완료', checks: { '현장 임장': true } });
    await properties.setFavorite(id, true);

    const again = await importCsv('properties', [head, row(512_000_000)].join('\n'), true);
    expect(again).toMatchObject({ created: 0, updated: 1 });
    const w = await loadWorkspace('나');
    expect(w.properties[0].minPrice).toBe(512_000_000);
    expect(w.memo[id].text).toBe('임장 완료');
    expect(w.favs).toEqual([id]);
  });

  it('대항력 임차인: 정보가 없으면 확인필요, 전액 배당이면 통과, 입찰가를 낮추면 떠안는다', async () => {
    const { id } = await properties.createProperty(input({ rights: ['대항력임차인'] }));
    await importCsv('trades', TRADES(4), true);
    await importCsv('sales', SALES(4), true);
    let a = (await loadWorkspace('나')).analyses[''][0];
    expect(a.gates[0].verdict).toBe('check');

    const found = (await properties.getPropertyInput(id))!;
    await properties.updateProperty(id, found.reviewVersion, {
      ...found.input, seniorClaims: 100_000_000,
      tenants: [{ name: '', moveIn: '2019-05-01', fixedDate: '2019-05-02', noFixedDate: false, deposit: 1_500_000_000, claimed: true }],
    });
    a = (await loadWorkspace('나')).analyses[''][0];
    expect(a.gates[0].verdict).toBe('pass');
    expect(a.tenant?.minSafeBid).toBe(1_600_000_000);

    const q = await quoteBid(id, null, 1_600_000_000 - 50_000_000); // 최저가 아래로는 못 내려가므로 최저가로 계산
    expect(q.bid).toBe(1_600_000_000);
    expect(q.tenant?.status).toBe('pass');
    // 예전에 읽은 버전으로 저장하면 거부한다
    await expect(properties.updateProperty(id, found.reviewVersion, found.input)).rejects.toThrow('다른 곳에서');
  });
});

describe('저장소 조건', () => {
  it('면적 범위와 「지번 같음 또는 단지명 패턴」으로 거른다', async () => {
    const row = (k: string, complex: string, jibun: string, area: number) => ({ trade_key: k, complex, jibun, area_m2: area });
    await db().insert('scratch_or', [
      row('a', '래미안 퍼스티지 아파트', '1-1', 84.9), row('b', '다른단지', '22', 84.5),
      row('c', '다른단지', '9', 84.5), row('d', '래미안퍼스티지', '9', 59.9),
    ]);
    const got = await db().select('scratch_or', 'trade_key', {
      between: { col: 'area_m2', min: 83.9, max: 85.9 },
      or: [{ col: 'jibun', eq: '22' }, { col: 'complex', like: '래*미*안*퍼*스*티*지*' }],
    });
    expect(got.map((r) => r.trade_key)).toEqual(['a', 'b']);
    const any = await db().select('scratch_or', 'trade_key', {
      anyOf: [{ eq: { jibun: '9' }, between: { col: 'area_m2', min: 59, max: 61 } }, { eq: { complex: '다른단지', jibun: '22' } }],
    });
    expect(any.map((r) => r.trade_key)).toEqual(['b', 'd']);
  });
});

describe('고객과 설정', () => {
  it('고객을 만들고 고치면 판정에 반영되고, 연락처는 암호문으로 저장된다', async () => {
    await properties.createProperty(input());
    const { id } = await clients.createClient();
    const { version } = await clients.updateClient(id, 1, { name: '홍길동', phone: '010-1111-2222', cash: 50_000_000, consent: true });
    expect(version).toBe(2);
    const [row] = await db().select('clients', 'id');
    expect(row.phone_enc).not.toContain('1111');
    expect(row.consent_at).toBeTruthy();

    const w = await loadWorkspace('나');
    expect(w.clients[0]).toMatchObject({ name: '홍길동', phone: '010-1111-2222', cash: 50_000_000, version: 2 });
    expect(Object.keys(w.analyses)).toEqual(['']); // 판정 결과는 선택 고객(없음) 것만 싣는다
    expect((await matchCounts())[id]).toBe(0);
    expect((await clientAnalyses(id))[0].gates[2].verdict).toBe('exclude'); // 현금 5천만원 < 입찰보증금 1.6억
    await settings.setActiveClient(id);
    expect(Object.keys((await loadWorkspace('나')).analyses)).toEqual([id]);

    await expect(clients.updateClient(id, 1, { name: '옛 화면' })).rejects.toThrow('다른 곳에서');
    await expect(clients.updateClient(id, 2, { cash: -1 })).rejects.toThrow();
    await expect(clients.updateClient(id, 2, { id: 'x' })).rejects.toThrow(); // 허용하지 않은 칸
  });

  it('판정 고객과 판정 기준을 저장하고, 고객을 지우면 판정 고객도 풀린다', async () => {
    const { id } = await clients.createClient();
    await settings.setActiveClient(id);
    await settings.patchConfig('rights', { '유치권': 'exclude' });
    await settings.patchConfig('price', { maxAppraisalToMarket: 1.2 });
    let w = await loadWorkspace('나');
    expect(w.activeClientId).toBe(id);
    expect(w.cfg.rights['유치권']).toBe('exclude');
    expect(w.cfg.price.maxAppraisalToMarket).toBe(1.2);
    await expect(settings.patchConfig('nope', {})).rejects.toThrow();

    await clients.deleteClient(id);
    await settings.resetConfig();
    w = await loadWorkspace('나');
    expect(w.activeClientId).toBeNull();
    expect(w.clients).toHaveLength(0);
    expect(w.cfg.rights['유치권']).toBe('caution');
  });

  it('오늘 날짜는 한국 시간 기준', () => {
    expect(todayKst(new Date('2026-12-17T15:30:00Z'))).toBe('2026-12-18');
    expect(todayKst(new Date('2026-12-17T14:59:00Z'))).toBe('2026-12-17');
  });
});

describe('환경변수가 빠졌을 때', () => {
  it('화면에 어떤 값이 빠졌는지 그대로 보여 준다', async () => {
    const { env } = await import('@/server/env');
    const { run } = await import('@/server/services/errors');
    const r = await run(async () => { env('AW_TEST_MISSING_VALUE'); return {}; });
    expect(r).toEqual({ ok: false, error: expect.stringContaining('AW_TEST_MISSING_VALUE') });
  });
});
