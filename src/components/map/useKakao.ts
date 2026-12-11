'use client';
import { useEffect, useState } from 'react';
import { hasKakaoKey, loadKakaoMaps, type Kakao } from '@/lib/kakao';

export type KakaoState =
  | { status: 'nokey' | 'loading' | 'error'; kakao?: undefined }
  | { status: 'ready'; kakao: Kakao };

/** 카카오맵 SDK 준비 상태 — 컴포넌트가 처음 화면에 나올 때 불러온다 */
export function useKakao(): KakaoState {
  const [state, setState] = useState<KakaoState>(() => ({ status: hasKakaoKey ? 'loading' : 'nokey' }));
  useEffect(() => {
    if (!hasKakaoKey) return;
    let alive = true;
    loadKakaoMaps().then(
      (kakao) => { if (alive) setState({ status: 'ready', kakao }); },
      () => { if (alive) setState({ status: 'error' }); },
    );
    return () => { alive = false; };
  }, []);
  return state;
}
