/* 좌표 찾기 테스트 — 카카오 응답은 가짜로 만들고, 저장은 메모리 저장소에 한다 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '@/server/db';
import { fillMissingCoordinates, pickPlace } from '@/server/services/geocode';
import * as properties from '@/server/services/properties';

const doc = (place_name: string, category_name: string, address_name: string, y = '37.5', x = '127.0') => ({ place_name, category_name, address_name, y, x });

describe('검색 결과 고르기', () => {
  const p = { gu: '고양시 일산동구', complex: '위시티일산자이1단지' };
  it('같은 시의 아파트 중 이름이 맞는 곳', () => {
    const hit = pickPlace([
      doc('위시티일산자이1단지아파트 상가동', '부동산 > 주거시설 > 아파트 > 아파트상가', '경기 고양시 일산동구 식사동'),
      doc('위시티일산자이1단지아파트 정문', '교통 > 입출구', '경기 고양시 일산동구 식사동'),
      doc('위시티일산자이1단지아파트', '부동산 > 주거시설 > 아파트', '경기 고양시 일산동구 식사동 1556', '37.68', '126.81'),
    ], p);
    expect(hit?.place_name).toBe('위시티일산자이1단지아파트');
  });
  it('다른 도시의 같은 이름 아파트는 고르지 않는다', () => {
    expect(pickPlace([doc('한양아파트', '부동산 > 주거시설 > 아파트', '서울 영등포구 여의도동')], { gu: '안산시 상록구', complex: '한양아파트' })).toBeNull();
  });
  it('아파트가 아닌 곳(공인중개사·문구점)은 고르지 않는다', () => {
    expect(pickPlace([doc('뜨란채공인중개사', '서비스,산업 > 부동산중개업', '경기 파주시 금촌동')], { gu: '파주시', complex: '새꽃마을뜨란채' })).toBeNull();
  });
});

describe('좌표 채우기', () => {
  const input = (caseNo: string, complex: string) => ({
    court: '법원 미확인', caseNo, itemNo: 1, cat: 'apt', kind: '아파트', sido: '경기', gu: '파주시', dong: '금촌동', jibun: '', complex,
    address: `경기 파주시 금촌동 ${complex}`, areaM2: 84, floor: null, lat: null, lng: null, appraisal: 300000000, minPrice: 210000000,
    stage: 1, dropRate: 0.7, saleDate: new Date(Date.now() + 9 * 86400000).toISOString().slice(0, 10), status: 'active', rights: [],
    malso: '', resale: false, marketManual: null, households: null, unpaidFee: null, eviction: null,
    specStatus: 'unchecked', specComment: '', tenants: [], claimDeadline: null, seniorClaims: null,
  });

  beforeEach(async () => {
    process.env.KAKAO_REST_KEY = 'test-rest-key';
    for (const t of ['properties', 'property_reviews']) await db().remove(t, {});
  });
  afterEach(() => { vi.unstubAllGlobals(); delete process.env.KAKAO_REST_KEY; });

  it('찾은 물건만 좌표를 넣고, 못 찾은 물건은 비워 둔다', async () => {
    const found = await properties.createProperty(input('2026타경1', '새꽃마을뜨란채'));
    const lost = await properties.createProperty(input('2026타경2', '없는단지'));
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      const q = decodeURIComponent(new URL(url).searchParams.get('query') || '');
      const docs = q.includes('새꽃마을뜨란채') ? [doc('새꽃마을뜨란채1단지아파트', '부동산 > 주거시설 > 아파트', '경기 파주시 금촌동 1', '37.756128', '126.766761')] : [];
      return new Response(JSON.stringify({ documents: docs }), { status: 200 });
    }));
    const rep = await fillMissingCoordinates();
    expect(rep).toMatchObject({ enabled: true, tried: 2, filled: 1, remaining: 1 });
    expect(rep.failed).toEqual([{ caseNo: '2026타경2', name: '없는단지' }]);
    const rows = await db().select('properties', 'id');
    expect(rows.find((r) => r.id === found.id)).toMatchObject({ lat: 37.756128, lng: 126.766761 });
    expect(rows.find((r) => r.id === lost.id)).toMatchObject({ lat: null, lng: null });
  });

  it('키가 없으면 아무것도 하지 않는다', async () => {
    delete process.env.KAKAO_REST_KEY;
    await properties.createProperty(input('2026타경3', '새꽃마을뜨란채'));
    const f = vi.fn(); vi.stubGlobal('fetch', f);
    expect(await fillMissingCoordinates()).toMatchObject({ enabled: false, filled: 0, remaining: 1 });
    expect(f).not.toHaveBeenCalled();
  });
});
