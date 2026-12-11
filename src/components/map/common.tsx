'use client';
/* 지도 공용 — 상태 안내문 · 마커(핀) DOM 만들기 */
import { VERDICT } from '@/lib/engine/screen';
import { won } from '@/lib/format';
import type { Property, Verdict } from '@/lib/types';
import type { KakaoState } from './useKakao';

/** 지도를 그릴 수 없을 때 지도 자리에 띄우는 안내 */
export function MapStatus({ status, height }: { status: KakaoState['status']; height?: number }) {
  if (status === 'ready') return null;
  const msg = {
    loading: '지도를 불러오는 중…',
    nokey: '지도 키(NEXT_PUBLIC_KAKAO_MAP_KEY)가 설정되지 않았습니다 — 개발: 프로젝트 맨 위 .env.local / 배포: Vercel 프로젝트의 Environment Variables 에 넣고 다시 배포하세요.',
    error: '지도를 불러오지 못했습니다 — 인터넷 연결과, 카카오 콘솔의 JavaScript SDK 도메인에 지금 주소가 등록되어 있는지 확인하세요.',
  }[status];
  return <div className={`map-status ${status === 'loading' ? '' : 'warn'}`} style={height ? { height } : undefined}>{msg}</div>;
}

/**
 * 지도 위 핀 — 카카오 CustomOverlay에 넣는 DOM 요소.
 * 글자는 textContent로만 넣는다 (HTML 해석 안 함).
 */
export function makePin(p: Property, opts: { verdict?: Verdict; current?: boolean; onClick?: () => void }): HTMLElement {
  const el = document.createElement(opts.onClick ? 'button' : 'div');
  if (el instanceof HTMLButtonElement) el.type = 'button';
  el.className = `map-pin ${opts.verdict ? 'pin-' + opts.verdict : 'pin-other'}${opts.current ? ' pin-current' : ''}`;

  const dot = document.createElement('span');
  dot.className = 'dot';
  const name = document.createElement('b');
  name.textContent = p.complex;
  const price = document.createElement('span');
  price.className = 'price';
  price.textContent = won(p.minPrice);
  el.append(dot, name, price);

  el.title = `${p.complex} · ${p.kind} · 최저가 ${won(p.minPrice)}${opts.verdict ? ' · ' + VERDICT[opts.verdict].label : ''}`;
  if (opts.onClick) el.addEventListener('click', opts.onClick);
  return el;
}
