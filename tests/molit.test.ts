/* 국토부 실거래 조회 테스트 — 국토부·카카오 응답은 가짜로 만들고, 저장은 메모리 저장소에 한다 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '@/server/db';
import { parseTradesXml, recentMonths, syncTrades, toTradeRow } from '@/server/services/molit';
import * as properties from '@/server/services/properties';
import { loadDomain } from '@/server/services/workspace';
import { todayKst } from '@/server/time';

const item = (o: Record<string, string>) => `<item>${Object.entries({
  aptNm: '위시티일산자이1단지', umdNm: '식사동', jibun: '1487', excluUseAr: '162.71', floor: '9',
  dealYear: '2026', dealMonth: '11', dealDay: '3', dealAmount: '69,600', cdealType: '', sggCd: '41285', ...o,
}).map(([k, v]) => `<${k}>${v}</${k}>`).join('')}</item>`;
const xml = (items: string[]) => `<?xml version="1.0"?><response><header><resultCode>000</resultCode><resultMsg>OK</resultMsg></header><body><items>${items.join('')}</items><totalCount>${items.length}</totalCount></body></response>`;

describe('국토부 응답 읽기', () => {
  it('거래를 줄로 바꾼다 (만원 → 원, 해제 표시)', () => {
    const { items } = parseTradesXml(xml([item({}), item({ cdealType: 'O', dealAmount: '70,000' })]));
    const area = { sido: '경기', gu: '고양시 일산동구', lawd: '41285' };
    expect(toTradeRow(items[0], area)).toMatchObject({
      cat: 'apt', sido: '경기', gu: '고양시 일산동구', lawd_cd: '41285', dong: '식사동', jibun: '1487',
      complex: '위시티일산자이1단지', area_m2: 162.71, floor: 9, trade_date: '2026-11-03', price: 696000000, canceled: false,
    });
    expect(toTradeRow(items[1], area)?.canceled).toBe(true);
  });
  it('키 오류는 알아볼 수 있게', () => {
    expect(() => parseTradesXml('<OpenAPI_ServiceResponse><cmmMsgHeader><returnAuthMsg>SERVICE_KEY_IS_NOT_REGISTERED_ERROR</returnAuthMsg></cmmMsgHeader></OpenAPI_ServiceResponse>'))
      .toThrow('SERVICE_KEY_IS_NOT_REGISTERED_ERROR');
  });
  it('최근 12개월', () => {
    expect(recentMonths('2026-12-18', 3)).toEqual(['202612', '202611', '202610']);
    expect(recentMonths('2026-01-05', 2)).toEqual(['202601', '202512']);
  });
});

describe('실거래 동기화', () => {
  let calls: string[] = [];
  beforeEach(async () => {
    process.env.DATA_GO_KR_KEY = 'abc%2Bdef';
    process.env.KAKAO_REST_KEY = 'kakao';
    for (const t of ['properties', 'property_reviews', 'market_trades', 'app_settings']) await db().remove(t, {});
    calls = [];
    const ym = recentMonths(todayKst(), 1)[0];
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      calls.push(url);
      if (url.includes('coord2regioncode')) return Response.json({ documents: [{ region_type: 'B', code: '4128510600', region_3depth_name: '식사동' }] });
      if (url.includes('coord2address')) return Response.json({ documents: [{ address: { main_address_no: '1487', sub_address_no: '', mountain_yn: 'N' } }] });
      // 이번 달에만 거래 2건 (같은 단지·같은 평형 1건, 다른 단지 1건)
      const thisMonth = url.includes(`DEAL_YMD=${ym}`);
      return new Response(xml(thisMonth ? [
        item({ dealYear: ym.slice(0, 4), dealMonth: ym.slice(4), dealDay: '1' }),
        item({ aptNm: '다른단지', jibun: '9', dealYear: ym.slice(0, 4), dealMonth: ym.slice(4), dealDay: '2' }),
      ] : []));
    }));
  });
  afterEach(() => { vi.unstubAllGlobals(); delete process.env.DATA_GO_KR_KEY; delete process.env.KAKAO_REST_KEY; });

  const input = () => ({
    court: '법원 미확인', caseNo: '2026타경4520', itemNo: 1, cat: 'apt', kind: '아파트', sido: '경기', gu: '고양시 일산동구',
    dong: '', jibun: '', complex: '위시티일산자이1단지아파트(노션 표기)', address: '경기 고양시 일산동구 위시티', areaM2: 162.71, floor: null,
    lat: 37.68, lng: 126.81, appraisal: 726000000, minPrice: 726000000, stage: 0, dropRate: 0.8,
    saleDate: new Date(Date.now() + 11 * 86400000).toISOString().slice(0, 10), status: 'active', rights: [], malso: '', resale: false,
    marketManual: 696000000, households: null, unpaidFee: null, eviction: null,
    specStatus: 'unchecked', specComment: '', tenants: [], claimDeadline: null, seniorClaims: null,
  });

  it('지역 12개월을 받고, 비어 있던 법정동·지번을 채워 같은 단지 거래만 연결한다', async () => {
    await properties.createProperty(input());
    const rep = await syncTrades();
    expect(rep).toMatchObject({ enabled: true, areas: ['고양시 일산동구'], calls: 12, saved: 2, remaining: 0, errors: [] });
    expect(calls.find((u) => u.includes('apis.data.go.kr'))).toContain('serviceKey=abc%2Bdef'); // 인코딩 키를 두 번 인코딩하지 않는다
    const d = await loadDomain();
    expect(d.properties[0]).toMatchObject({ dong: '식사동', jibun: '1487' });
    expect(d.properties[0].trades).toHaveLength(1); // 단지명 표기가 달라도 지번으로 연결
    expect(d.properties[0].trades[0].price).toBe(696000000);
  });

  it('두 번째에는 최근 3개월만 다시 받는다', async () => {
    await properties.createProperty(input());
    await syncTrades();
    const rep = await syncTrades();
    expect(rep.calls).toBe(3);
    expect((await db().select('market_trades', 'trade_key'))).toHaveLength(2); // 중복 없음
  });

  it('키가 없으면 아무것도 하지 않는다', async () => {
    delete process.env.DATA_GO_KR_KEY;
    await properties.createProperty(input());
    expect(await syncTrades()).toMatchObject({ enabled: false, calls: 0 });
    expect(calls).toHaveLength(0);
  });
});
