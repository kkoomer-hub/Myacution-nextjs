'use client';
/* =========================================================
   ListMap — 물건 목록 '지도로 보기'
   필터를 통과한 물건을 판정 색 핀으로 표시하고, 멀리 보면 묶어서(클러스터) 개수를 보여 준다.
   핀을 누르면 상세 화면으로 간다.
   ========================================================= */
import { useRouter } from 'next/navigation';
import { useEffect, useRef } from 'react';
import { GEO_IS_APPROXIMATE, PROPERTY_GEO } from '@/lib/data/geo';
import { VERDICT } from '@/lib/engine/screen';
import type { Kakao } from '@/lib/kakao';
import type { Analysis, Verdict } from '@/lib/types';
import { MapStatus, makePin } from './common';
import { useKakao } from './useKakao';

const HEIGHT = 560;

export default function ListMap({ items }: { items: Analysis[] }) {
  const router = useRouter();
  const { status, kakao } = useKakao();
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<Kakao>(null);
  const clusterer = useRef<Kakao>(null);

  // 지도는 한 번만 만든다
  useEffect(() => {
    if (status !== 'ready' || !box.current || map.current) return;
    const m = new kakao.maps.Map(box.current, { center: new kakao.maps.LatLng(37.5, 127.0), level: 9 });
    m.addControl(new kakao.maps.ZoomControl(), kakao.maps.ControlPosition.RIGHT);
    map.current = m;
    // 멀리 볼 때(레벨 8 이상)는 핀에서 가격을 빼서 겹침을 줄인다
    const box_ = box.current;
    const syncFar = () => box_.classList.toggle('map-far', m.getLevel() >= 8);
    kakao.maps.event.addListener(m, 'zoom_changed', syncFar);
    syncFar();
    clusterer.current = new kakao.maps.MarkerClusterer({
      map: m, averageCenter: true, minLevel: 8, gridSize: 90, disableClickZoom: false,
      styles: [{
        width: '44px', height: '44px', lineHeight: '44px', borderRadius: '22px', textAlign: 'center',
        background: 'rgba(40, 100, 240, .88)', color: '#fff', fontWeight: '700', fontSize: '14px',
        border: '2px solid #fff', boxShadow: '0 1px 4px rgba(0,0,0,.3)',
      }],
    });
  }, [status, kakao]);

  // 필터 결과가 바뀌면 핀을 다시 놓고 화면을 맞춘다
  useEffect(() => {
    if (status !== 'ready' || !map.current) return;
    const m = map.current, cl = clusterer.current;
    cl.clear();
    const bounds = new kakao.maps.LatLngBounds();
    const pins = items.flatMap((a) => {
      const g = PROPERTY_GEO[a.p.id];
      if (!g) return [];
      const pos = new kakao.maps.LatLng(g.lat, g.lng);
      bounds.extend(pos);
      const content = makePin(a.p, { verdict: a.verdict, onClick: () => router.push(`/detail/${encodeURIComponent(a.p.id)}`) });
      return [new kakao.maps.CustomOverlay({ position: pos, content, yAnchor: 1.15, clickable: true })];
    });
    cl.addMarkers(pins);
    if (pins.length === 1) { m.setCenter(pins[0].getPosition()); m.setLevel(6); }
    else if (pins.length > 1) m.setBounds(bounds, 60, 60, 60, 60);
    box.current?.classList.toggle('map-far', m.getLevel() >= 8);
  }, [status, kakao, items, router]);

  const missing = items.filter((a) => !PROPERTY_GEO[a.p.id]).length;

  return (
    <div className="card" style={{ padding: 12 }}>
      <div className="map-wrap" style={{ height: HEIGHT }}>
        <div ref={box} className="map-box" />
        <MapStatus status={status} height={HEIGHT} />
      </div>
      <div className="row map-legend">
        {(['pass', 'caution', 'check', 'exclude'] as Verdict[]).map((v) => (
          <span key={v} className={`legend pin-${v}`}><span className="dot" />{VERDICT[v].label}</span>
        ))}
        <span className="muted small">· 핀을 누르면 분석 화면 · 숫자 원은 물건이 모인 곳 (누르면 확대)</span>
        {GEO_IS_APPROXIMATE && <span className="muted small">· 샘플 물건은 법정동 중심 위치</span>}
        {missing > 0 && <span className="small up">· 위치 정보 없는 물건 {missing}건은 표시 안 됨</span>}
      </div>
    </div>
  );
}
