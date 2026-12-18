import 'server-only';
/* =========================================================
   services/geocode.ts — 물건 주소로 좌표(위도·경도) 찾기
   카카오 로컬 API(REST 키, 서버에서만 사용)로 단지명을 검색한다.
   - 1순위: "시군구 법정동 단지명" 키워드 검색 → 분류가 아파트이고 같은 시군구인 곳
   - 2순위: "시도 시군구 단지명" 키워드 검색
   - 3순위: 지번 주소 검색 (지번이 있을 때)
   못 찾으면 비워 둔다 (엉뚱한 곳에 핀을 찍지 않는다).
   KAKAO_REST_KEY 가 없으면 아무것도 하지 않는다.
   ========================================================= */
import * as propsRepo from '../repositories/properties';
import type { PropertyRow } from '../repositories/properties';
import { optionalEnv } from '../env';
import { nowIso } from '../time';

interface Doc { place_name?: string; category_name?: string; address_name?: string; y: string; x: string }

export const geocodeEnabled = () => !!optionalEnv('KAKAO_REST_KEY');

async function kakao(path: string, query: string): Promise<Doc[]> {
  const res = await fetch(`https://dapi.kakao.com/v2/local/search/${path}.json?query=${encodeURIComponent(query)}&size=10`, {
    headers: { Authorization: `KakaoAK ${optionalEnv('KAKAO_REST_KEY')!.trim()}` },
    cache: 'no-store',
  });
  if (!res.ok) throw new Error(`카카오 로컬 API 오류 (${res.status})`);
  return ((await res.json()) as { documents: Doc[] }).documents ?? [];
}

const squash = (s: string) => s.replace(/\s+/g, '').replace(/아파트$/, '');

/** 검색 결과에서 이 물건으로 볼 수 있는 곳을 고른다 */
export function pickPlace(docs: Doc[], p: { gu: string; complex: string | null }): Doc | null {
  const city = p.gu.split(/\s+/)[0]; // '고양시 일산동구' → '고양시'
  const inArea = (d: Doc) => (d.address_name ?? '').includes(city);
  const isApt = (d: Doc) => /아파트$|주거시설/.test(d.category_name ?? '') && !/상가|입출구|관리사무소/.test(d.category_name ?? '');
  const name = squash(p.complex ?? '');
  const sameName = (d: Doc) => !!name && squash(d.place_name ?? '').startsWith(name.slice(0, Math.max(2, name.length - 2)));
  return docs.find((d) => inArea(d) && isApt(d) && sameName(d))
    ?? docs.find((d) => inArea(d) && isApt(d))
    ?? null;
}

const toLatLng = (d: Doc) => ({ lat: Math.round(Number(d.y) * 1e6) / 1e6, lng: Math.round(Number(d.x) * 1e6) / 1e6 });

export async function geocodeProperty(p: Pick<PropertyRow, 'sido' | 'gu' | 'dong' | 'complex' | 'jibun'>): Promise<{ lat: number; lng: number } | null> {
  if (!geocodeEnabled()) return null;
  if (p.complex) {
    for (const q of [[p.gu, p.dong, p.complex], [p.sido, p.gu, p.complex]]) {
      const hit = pickPlace(await kakao('keyword', q.filter(Boolean).join(' ')), p);
      if (hit) return toLatLng(hit);
    }
  }
  if (p.jibun && p.dong) {
    const docs = await kakao('address', `${p.sido} ${p.gu} ${p.dong} ${p.jibun}`);
    if (docs[0]) return toLatLng(docs[0]);
  }
  return null;
}

export interface GeocodeReport { enabled: boolean; tried: number; filled: number; remaining: number; failed: { caseNo: string; name: string }[] }

/**
 * 좌표가 비어 있는 물건의 좌표를 찾아 저장한다.
 * ids 를 주면 그 물건만. 한 번에 max 건까지 (나머지는 remaining 으로 알려 준다).
 */
export async function fillMissingCoordinates(opts: { ids?: string[]; max?: number } = {}): Promise<GeocodeReport> {
  const max = opts.max ?? 150;
  const want = opts.ids ? new Set(opts.ids) : null;
  const missing = (await propsRepo.listProperties())
    .filter((p) => (p.lat == null || p.lng == null) && (!want || want.has(p.id)))
    .sort((a, b) => (a.sale_date ?? '9999').localeCompare(b.sale_date ?? '9999'));
  const rep: GeocodeReport = { enabled: geocodeEnabled(), tried: 0, filled: 0, remaining: missing.length, failed: [] };
  if (!rep.enabled || !missing.length) return rep;

  const batch = missing.slice(0, max);
  const now = nowIso();
  // 4개씩 동시에 — 카카오 호출 제한 안에서 빠르게
  for (let i = 0; i < batch.length; i += 4) {
    await Promise.all(batch.slice(i, i + 4).map(async (p) => {
      rep.tried++;
      try {
        const g = await geocodeProperty(p);
        if (g) { await propsRepo.updateProperty(p.id, { lat: g.lat, lng: g.lng, updated_at: now }); rep.filled++; return; }
      } catch { /* 한 건 실패는 건너뛰고 계속 */ }
      rep.failed.push({ caseNo: p.case_no + (p.item_no > 1 ? `(${p.item_no})` : ''), name: p.complex || p.address });
    }));
  }
  rep.remaining = missing.length - rep.filled;
  return rep;
}

/* ---------- 좌표 → 지역코드·법정동·지번 (국토부 실거래 조회와 연결에 쓴다) ---------- */

async function kakaoGeo(path: string, lat: number, lng: number): Promise<Record<string, unknown>[]> {
  const res = await fetch(`https://dapi.kakao.com/v2/local/geo/${path}.json?x=${lng}&y=${lat}`, {
    headers: { Authorization: `KakaoAK ${optionalEnv('KAKAO_REST_KEY')!.trim()}` },
    cache: 'no-store',
  });
  if (!res.ok) throw new Error(`카카오 로컬 API 오류 (${res.status})`);
  return ((await res.json()) as { documents: Record<string, unknown>[] }).documents ?? [];
}

/** 좌표의 법정동 코드(10자리)와 법정동 이름. 앞 5자리가 국토부 지역코드(LAWD_CD) */
export async function regionOf(lat: number, lng: number): Promise<{ code: string; dong: string } | null> {
  if (!geocodeEnabled()) return null;
  const b = (await kakaoGeo('coord2regioncode', lat, lng)).find((d) => d.region_type === 'B');
  return b ? { code: String(b.code), dong: String(b.region_3depth_name ?? '') } : null;
}

/** 좌표의 지번 (예: 1487, 199-6). 산 번지는 비운다 */
export async function lotOf(lat: number, lng: number): Promise<string | null> {
  if (!geocodeEnabled()) return null;
  const a = (await kakaoGeo('coord2address', lat, lng))[0]?.address as Record<string, string> | undefined;
  if (!a || a.mountain_yn === 'Y' || !a.main_address_no) return null;
  return a.sub_address_no ? `${a.main_address_no}-${a.sub_address_no}` : a.main_address_no;
}
