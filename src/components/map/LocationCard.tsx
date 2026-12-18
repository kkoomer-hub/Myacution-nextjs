'use client';
/* =========================================================
   LocationCard — 물건 상세 '위치·로드뷰'
   왼쪽: 지도 (이 물건 + 주변 경매 물건, 스카이뷰·지적편집도·로드뷰 길)
         + 로드뷰를 보는 위치·방향 아이콘 (끌어서 옮기기, 지도 누르면 그 자리로)
   오른쪽: 로드뷰 (끌어서 둘러보기, 방향 버튼)
   ========================================================= */
import { RotateCcw, RotateCw } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import { GEO_IS_APPROXIMATE, geoOf } from '@/lib/data/geo';
import { kakaoMapLink, kakaoRoadviewLink, type Kakao } from '@/lib/kakao';
import { useApp } from '@/lib/state/AppStateProvider';
import type { Property, Verdict } from '@/lib/types';
import { MapStatus, makePin } from './common';
import FillCoords from './FillCoords';
import { linkRoadview, type RoadviewLink } from './roadview';
import { useKakao } from './useKakao';

const HEIGHT = 360;

export default function LocationCard({ p, verdict }: { p: Property; verdict: Verdict }) {
  const router = useRouter();
  const { sample } = useApp();
  const { status, kakao } = useKakao();
  const mapBox = useRef<HTMLDivElement>(null);
  const rvBox = useRef<HTMLDivElement>(null);
  const map = useRef<Kakao>(null);
  const link = useRef<RoadviewLink | null>(null);
  const [district, setDistrict] = useState(false);
  const [sky, setSky] = useState(false);
  const [roads, setRoads] = useState(false); // 로드뷰 길(파란 선)은 기본으로 끈다
  const [rv, setRv] = useState<'loading' | 'ok' | 'none'>('loading');
  const [miss, setMiss] = useState(false);
  const { lat, lng } = p;
  const g = useMemo(() => geoOf({ lat, lng }), [lat, lng]);

  // 지도 + 로드뷰 — 물건이 바뀌면 컴포넌트를 새로 만든다 (key={p.id})
  useEffect(() => {
    const mapEl = mapBox.current, rvEl = rvBox.current;
    if (status !== 'ready' || !g || !mapEl || !rvEl) return;
    const pos = new kakao.maps.LatLng(g.lat, g.lng);
    const m = new kakao.maps.Map(mapEl, { center: pos, level: 4 });
    m.addControl(new kakao.maps.ZoomControl(), kakao.maps.ControlPosition.RIGHT);
    map.current = m;

    sample.properties.forEach((o) => {
      if (o.id === p.id) return;
      const og = geoOf(o);
      if (!og) return;
      const content = makePin(o, { onClick: () => router.push(`/detail/${encodeURIComponent(o.id)}`) });
      new kakao.maps.CustomOverlay({ map: m, position: new kakao.maps.LatLng(og.lat, og.lng), content, yAnchor: 1.15, clickable: true, zIndex: 1 });
    });
    new kakao.maps.CustomOverlay({ map: m, position: pos, content: makePin(p, { verdict, current: true }), yAnchor: 1.15, zIndex: 3 });

    let missTimer = 0;
    const view = new kakao.maps.Roadview(rvEl);
    const l = linkRoadview(kakao, m, mapEl, view, {
      onReady: () => setRv('ok'),
      onMiss: () => { setMiss(true); clearTimeout(missTimer); missTimer = window.setTimeout(() => setMiss(false), 2500); },
    });
    link.current = l;
    l.moveTo(pos, 300, () => setRv('none'));
    return () => {
      clearTimeout(missTimer); l.destroy(); link.current = null; map.current = null;
      mapEl.replaceChildren(); rvEl.replaceChildren(); // 개발 모드에서 두 번 그릴 때 겹치지 않게
    };
  }, [status, kakao, g, p, verdict, sample, router]);

  // 스카이뷰 · 지적편집도 · 로드뷰 길
  useEffect(() => {
    const m = map.current;
    if (status !== 'ready' || !m) return;
    m.setMapTypeId(sky ? kakao.maps.MapTypeId.HYBRID : kakao.maps.MapTypeId.ROADMAP);
    if (district) m.addOverlayMapTypeId(kakao.maps.MapTypeId.USE_DISTRICT);
    else m.removeOverlayMapTypeId(kakao.maps.MapTypeId.USE_DISTRICT);
    link.current?.setRoads(roads);
  }, [status, kakao, district, sky, roads]);

  if (!g) {
    return (
      <div className="card"><h2>위치·로드뷰</h2>
        <div className="empty stack">
          <span>이 물건은 위치 정보가 없습니다</span>
          <FillCoords missing={1} compact />
        </div>
      </div>
    );
  }

  return (
    <div className="card">
      <h2>
        위치·로드뷰
        <span className="sub">{GEO_IS_APPROXIMATE ? '샘플 물건: 법정동 중심 위치 기준' : p.address}</span>
      </h2>
      <div className="grid grid-2">
        <div>
          <div className="map-wrap" style={{ height: HEIGHT }}>
            <div ref={mapBox} className="map-box" />
            <MapStatus status={status} height={HEIGHT} />
            {miss && <div className="map-toast">그 자리에는 로드뷰가 없습니다. &apos;로드뷰 길&apos;을 켜고 파란 길 위를 눌러 보세요</div>}
          </div>
          <div className="row map-tools">
            <button type="button" className={`btn btn-sm ${sky ? '' : 'btn-outline'}`} aria-pressed={sky} onClick={() => setSky(!sky)}>스카이뷰</button>
            <button type="button" className={`btn btn-sm ${district ? '' : 'btn-outline'}`} aria-pressed={district} onClick={() => setDistrict(!district)}>지적편집도</button>
            <button type="button" className={`btn btn-sm ${roads ? '' : 'btn-outline'}`} aria-pressed={roads} onClick={() => setRoads(!roads)}>로드뷰 길</button>
            <span className="spacer" style={{ flex: 1 }} />
            <a className="small" href={kakaoMapLink(p.complex, g.lat, g.lng)} target="_blank" rel="noopener noreferrer">카카오맵에서 크게 보기 ↗</a>
          </div>
          <div className="small muted" style={{ marginTop: 6 }}>
            <span className="rv-legend" aria-hidden="true" /> 로드뷰 보는 위치·방향. 아이콘을 끌어 옮기거나 지도를 누르면 그 자리로 이동합니다. &apos;로드뷰 길&apos;을 켜면 로드뷰가 있는 길이 파랗게 보입니다
          </div>
        </div>
        <div>
          <div className="map-wrap" style={{ height: HEIGHT }}>
            <div ref={rvBox} className="map-box" />
            {status !== 'ready'
              ? <MapStatus status={status} height={HEIGHT} />
              : rv !== 'ok' && <div className="map-status" style={{ height: HEIGHT }}>{rv === 'loading' ? '로드뷰를 찾는 중…' : '반경 300m 안에 로드뷰가 없습니다'}</div>}
          </div>
          <div className="row map-tools">
            <button type="button" className="btn btn-sm btn-outline" aria-label="왼쪽으로 돌기" title="왼쪽으로 45° 돌기" disabled={rv !== 'ok'} onClick={() => link.current?.rotate(-45)}><RotateCcw className="icon" size="1em" aria-hidden="true" /></button>
            <button type="button" className="btn btn-sm btn-outline" aria-label="오른쪽으로 돌기" title="오른쪽으로 45° 돌기" disabled={rv !== 'ok'} onClick={() => link.current?.rotate(45)}><RotateCw className="icon" size="1em" aria-hidden="true" /></button>
            <span className="muted small">끌어서 둘러보기 · 화살표를 누르면 앞으로 이동</span>
            <span className="spacer" style={{ flex: 1 }} />
            <a className="small" href={kakaoRoadviewLink(g.lat, g.lng)} target="_blank" rel="noopener noreferrer">로드뷰 크게 보기 ↗</a>
          </div>
        </div>
      </div>
    </div>
  );
}
