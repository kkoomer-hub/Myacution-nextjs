/* =========================================================
   kakao.ts — 카카오맵 JavaScript SDK 불러오기
   키: .env.local 의 NEXT_PUBLIC_KAKAO_MAP_KEY (빌드 때 코드에 들어간다).
   JavaScript 키는 카카오 콘솔에 등록한 도메인에서만 동작하는 공개용 키다.
   SDK는 지도가 실제로 화면에 나올 때 한 번만 불러온다.
   ========================================================= */

// 카카오 SDK는 공식 타입이 없다. 쓰는 범위가 좁아 any로 둔다.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Kakao = any;

declare global {
  interface Window { kakao?: Kakao }
}

const KEY = process.env.NEXT_PUBLIC_KAKAO_MAP_KEY || '';

export const hasKakaoKey = KEY.length > 0;

let pending: Promise<Kakao> | null = null;

export function loadKakaoMaps(): Promise<Kakao> {
  if (!hasKakaoKey) return Promise.reject(new Error('NEXT_PUBLIC_KAKAO_MAP_KEY 없음'));
  if (pending) return pending;
  pending = new Promise<Kakao>((resolve, reject) => {
    if (window.kakao?.maps?.LatLng) { resolve(window.kakao); return; }
    const s = document.createElement('script');
    s.src = `https://dapi.kakao.com/v2/maps/sdk.js?appkey=${encodeURIComponent(KEY)}&autoload=false&libraries=services,clusterer`;
    s.async = true;
    s.onload = () => {
      if (!window.kakao?.maps?.load) { fail(); return; }
      window.kakao.maps.load(() => resolve(window.kakao));
    };
    // 도메인 미등록(401)·네트워크 오류 — 다음 시도 때 다시 불러오게 비운다
    const fail = () => { s.remove(); pending = null; reject(new Error('카카오맵 SDK를 불러오지 못했습니다')); };
    s.onerror = fail;
    document.head.appendChild(s);
  });
  return pending;
}

/** 카카오맵 웹에서 크게 보기 · 로드뷰 링크 */
export const kakaoMapLink = (name: string, lat: number, lng: number) =>
  `https://map.kakao.com/link/map/${encodeURIComponent(name)},${lat},${lng}`;
export const kakaoRoadviewLink = (lat: number, lng: number) =>
  `https://map.kakao.com/link/roadview/${lat},${lng}`;
