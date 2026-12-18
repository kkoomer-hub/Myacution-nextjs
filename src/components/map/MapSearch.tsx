'use client';
/* =========================================================
   MapSearch — 지도 검색 (화면 전체를 쓰는 지도)
   왼쪽: 물건 목록 (검색어·용도·판정 필터) — 누르면 지도에서 그 물건으로 이동
   가운데: 지도 (판정 색 핀·묶음, 스카이뷰·지적편집도, 전체 화면)
   오른쪽(열었을 때): 로드뷰 — 지도에 보는 위치·방향 아이콘이 함께 움직인다
   ========================================================= */
import { Maximize2, Minimize2, RotateCcw, RotateCw, X } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import { CATEGORIES } from '@/lib/config';
import { GEO_IS_APPROXIMATE, geoOf } from '@/lib/data/geo';
import { VERDICT } from '@/lib/engine/screen';
import { dateLabel, won } from '@/lib/format';
import type { Kakao } from '@/lib/kakao';
import { useAnalyses, useApp } from '@/lib/state/AppStateProvider';
import type { Verdict } from '@/lib/types';
import { Chip, DDay, VerdictBadge } from '../ui';
import { MapStatus, makePin } from './common';
import FillCoords from './FillCoords';
import { linkRoadview, type RoadviewLink } from './roadview';
import { useKakao } from './useKakao';

const VERDICTS: Verdict[] = ['pass', 'caution', 'check', 'exclude'];

export default function MapSearch() {
  const d = useApp();
  const all = useAnalyses();
  const { status, kakao } = useKakao();
  const geoById = (id: string) => { const a = all.find((x) => x.p.id === id); return a ? geoOf(a.p) : null; };

  const [cat, setCat] = useState('all');
  const [verdicts, setVerdicts] = useState<Verdict[]>([]);
  const [q, setQ] = useState('');
  const [sel, setSel] = useState<string | null>(null);
  const [sky, setSky] = useState(false);
  const [district, setDistrict] = useState(false);
  const [rvOpen, setRvOpen] = useState(false);
  const [rvState, setRvState] = useState<'loading' | 'ok' | 'none'>('loading');
  const [roads, setRoads] = useState(false); // 로드뷰 길(파란 선)은 기본으로 끈다
  const [miss, setMiss] = useState(false);
  const [full, setFull] = useState(false);

  const page = useRef<HTMLDivElement>(null);
  const mapBox = useRef<HTMLDivElement>(null);
  const rvBox = useRef<HTMLDivElement>(null);
  const map = useRef<Kakao>(null);
  const clusterer = useRef<Kakao>(null);
  const pinEls = useRef(new Map<string, HTMLElement>());
  const link = useRef<RoadviewLink | null>(null);
  const missTimer = useRef(0);

  const items = useMemo(() => {
    const word = q.trim();
    return all
      .filter((a) => (cat === 'all' || a.p.cat === cat)
        && (!verdicts.length || verdicts.includes(a.verdict))
        && (!word || `${a.p.complex} ${a.p.address} ${a.p.caseNo} ${a.p.kind}`.includes(word)))
      .sort((x, y) => x.p.saleDate.localeCompare(y.p.saleDate));
  }, [all, cat, verdicts, q]);
  const selected = all.find((a) => a.p.id === sel) || null;

  const showMiss = () => {
    setMiss(true);
    clearTimeout(missTimer.current);
    missTimer.current = window.setTimeout(() => setMiss(false), 2500);
  };

  // 지도 만들기 (한 번)
  useEffect(() => {
    const el = mapBox.current;
    if (status !== 'ready' || !el || map.current) return;
    const m = new kakao.maps.Map(el, { center: new kakao.maps.LatLng(37.5, 127.0), level: 9 });
    m.addControl(new kakao.maps.ZoomControl(), kakao.maps.ControlPosition.RIGHT);
    const syncFar = () => el.classList.toggle('map-far', m.getLevel() >= 8);
    kakao.maps.event.addListener(m, 'zoom_changed', syncFar);
    map.current = m;
    clusterer.current = new kakao.maps.MarkerClusterer({
      map: m, averageCenter: true, minLevel: 8, gridSize: 90,
      styles: [{
        width: '44px', height: '44px', lineHeight: '44px', borderRadius: '22px', textAlign: 'center',
        background: 'rgba(40, 100, 240, .88)', color: '#fff', fontWeight: '700', fontSize: '14px',
        border: '2px solid #fff', boxShadow: '0 1px 4px rgba(0,0,0,.3)',
      }],
    });
  }, [status, kakao]);

  // 핀 다시 놓기 — 필터가 바뀔 때만
  useEffect(() => {
    const m = map.current, cl = clusterer.current;
    if (status !== 'ready' || !m) return;
    cl.clear();
    pinEls.current.clear();
    const bounds = new kakao.maps.LatLngBounds();
    const pins = items.flatMap((a) => {
      const g = geoOf(a.p);
      if (!g) return [];
      const pos = new kakao.maps.LatLng(g.lat, g.lng);
      bounds.extend(pos);
      const content = makePin(a.p, { verdict: a.verdict, onClick: () => setSel(a.p.id) });
      pinEls.current.set(a.p.id, content);
      return [new kakao.maps.CustomOverlay({ position: pos, content, yAnchor: 1.15, clickable: true })];
    });
    cl.addMarkers(pins);
    if (pins.length === 1) { m.setCenter(pins[0].getPosition()); m.setLevel(6); }
    else if (pins.length > 1) m.setBounds(bounds, 60, 60, 60, 60);
    mapBox.current?.classList.toggle('map-far', m.getLevel() >= 8);
  }, [status, kakao, items]);

  // 고른 물건 핀 강조
  useEffect(() => {
    pinEls.current.forEach((el, id) => el.classList.toggle('pin-selected', id === sel));
  }, [sel, items]);

  // 스카이뷰 · 지적편집도 · 로드뷰 길
  useEffect(() => {
    const m = map.current;
    if (status !== 'ready' || !m) return;
    m.setMapTypeId(sky ? kakao.maps.MapTypeId.HYBRID : kakao.maps.MapTypeId.ROADMAP);
    if (district) m.addOverlayMapTypeId(kakao.maps.MapTypeId.USE_DISTRICT);
    else m.removeOverlayMapTypeId(kakao.maps.MapTypeId.USE_DISTRICT);
    link.current?.setRoads(roads);
  }, [status, kakao, sky, district, roads, rvOpen]);

  // 로드뷰 열고 닫기 — 지도 크기가 바뀌므로 relayout
  useEffect(() => {
    const m = map.current, mapEl = mapBox.current, rvEl = rvBox.current;
    if (status !== 'ready' || !m || !mapEl) return;
    m.relayout();
    if (!rvOpen || !rvEl) return;
    const view = new kakao.maps.Roadview(rvEl);
    const l = linkRoadview(kakao, m, mapEl, view, { onReady: () => setRvState('ok'), onMiss: showMiss });
    link.current = l;
    l.setRoads(roads);
    // 시작 위치: 고른 물건 → 없으면 지도 가운데
    const g = sel ? geoById(sel) : null;
    l.moveTo(g ? new kakao.maps.LatLng(g.lat, g.lng) : m.getCenter(), 300, () => setRvState('none'));
    return () => {
      l.destroy();
      link.current = null;
      rvEl.replaceChildren();
      requestAnimationFrame(() => m.relayout());
    };
    // 로드뷰를 여는 순간의 위치만 쓴다 (sel·roads가 바뀌어도 다시 만들지 않음)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status, kakao, rvOpen]);

  // 전체 화면
  useEffect(() => {
    const onChange = () => {
      setFull(document.fullscreenElement === page.current);
      requestAnimationFrame(() => map.current?.relayout());
    };
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, []);
  const toggleFull = () => {
    if (document.fullscreenElement) document.exitFullscreen();
    else page.current?.requestFullscreen();
  };

  /** 목록에서 고르면 지도를 그 물건으로 옮긴다 (로드뷰가 열려 있으면 로드뷰도) */
  const focus = (id: string) => {
    setSel(id);
    const g = geoById(id), m = map.current;
    if (!g || !m) return;
    const pos = new kakao.maps.LatLng(g.lat, g.lng);
    if (m.getLevel() > 5) m.setLevel(5);
    m.panTo(pos);
    link.current?.moveTo(pos, 300);
  };
  const openRoadview = () => {
    if (rvOpen) {
      const g = sel ? geoById(sel) : null;
      if (g) link.current?.moveTo(new kakao.maps.LatLng(g.lat, g.lng), 300);
      return;
    }
    setRvState('loading');
    setRvOpen(true);
  };
  const toggleVerdict = (v: Verdict) => setVerdicts((vs) => (vs.includes(v) ? vs.filter((x) => x !== v) : [...vs, v]));

  return (
    <div ref={page} className={`map-page${rvOpen ? ' rv-open' : ''}${full ? ' is-full' : ''}`}>
      {/* 왼쪽 목록 */}
      <aside className="map-side">
        <div className="map-side-head">
          <input type="search" placeholder="단지명·주소·사건번호" aria-label="물건 검색" value={q} onChange={(e) => setQ(e.target.value)} />
          <div className="chips">
            {[{ id: 'all', label: '전체' }, ...CATEGORIES].map((c) => (
              <Chip key={c.id} on={cat === c.id} onClick={() => setCat(c.id)}>{c.label}</Chip>
            ))}
          </div>
          <div className="chips">
            {VERDICTS.map((v) => <Chip key={v} on={verdicts.includes(v)} onClick={() => toggleVerdict(v)}>{VERDICT[v].label}</Chip>)}
          </div>
          <div className="small muted">{items.length}건 · 매각기일 순{GEO_IS_APPROXIMATE ? ' · 위치는 법정동 중심' : ''}</div>
          <FillCoords missing={items.filter((a) => !geoOf(a.p)).length} />
        </div>
        <ul className="map-side-list">
          {items.length ? items.map((a) => (
            <li key={a.p.id}>
              <button type="button" className={a.p.id === sel ? 'on' : ''} aria-current={a.p.id === sel ? 'true' : undefined} onClick={() => focus(a.p.id)}>
                <span className={`legend pin-${a.verdict}`}><span className="dot" /></span>
                <span className="grow">
                  <b>{a.p.complex}</b> <span className="muted small">{a.p.kind}</span>
                  <span className="small muted ellipsis" style={{ display: 'block' }}>{a.p.gu} {a.p.dong} · {a.p.status}</span>
                </span>
                <span className="r small">
                  <b>{won(a.p.minPrice)}</b>
                  <span style={{ display: 'block' }}><DDay date={a.p.saleDate} today={d.today} /></span>
                </span>
              </button>
            </li>
          )) : <li className="empty">조건에 맞는 물건이 없습니다</li>}
        </ul>
      </aside>

      {/* 지도 */}
      <section className="map-main">
        <div ref={mapBox} className="map-box" />
        <MapStatus status={status} />
        <div className="map-float-tools">
          <button type="button" className={`btn btn-sm ${sky ? '' : 'btn-outline'}`} aria-pressed={sky} onClick={() => setSky(!sky)}>스카이뷰</button>
          <button type="button" className={`btn btn-sm ${district ? '' : 'btn-outline'}`} aria-pressed={district} onClick={() => setDistrict(!district)}>지적편집도</button>
          <button type="button" className={`btn btn-sm ${rvOpen ? '' : 'btn-outline'}`} aria-pressed={rvOpen} onClick={() => (rvOpen ? setRvOpen(false) : openRoadview())}>로드뷰</button>
          {rvOpen && <button type="button" className={`btn btn-sm ${roads ? '' : 'btn-outline'}`} aria-pressed={roads} onClick={() => setRoads(!roads)}>로드뷰 길</button>}
          <button type="button" className="btn btn-sm btn-outline" aria-label={full ? '전체 화면 끝내기' : '전체 화면'} title={full ? '전체 화면 끝내기' : '전체 화면'} onClick={toggleFull}>
            {full ? <Minimize2 className="icon" size="1em" aria-hidden="true" /> : <Maximize2 className="icon" size="1em" aria-hidden="true" />}
          </button>
        </div>
        {miss && <div className="map-toast">그 자리에는 로드뷰가 없습니다. &apos;로드뷰 길&apos;을 켜고 파란 길 위를 눌러 보세요</div>}
        {rvOpen && <div className="map-hint small"><span className="rv-legend" aria-hidden="true" /> 로드뷰 보는 위치·방향 · 아이콘을 끌거나 지도를 눌러 이동</div>}

        {selected && (
          <div className="map-info card">
            <button type="button" className="icon-btn map-info-close" aria-label="닫기" onClick={() => setSel(null)}><X className="icon" size="1em" aria-hidden="true" /></button>
            <div className="meta-line">
              <VerdictBadge v={selected.verdict} />
              <span>{selected.p.kind}</span>
              <span>{selected.p.status}</span>
            </div>
            <div className="strong" style={{ fontSize: 16, marginTop: 6 }}>{selected.p.complex}</div>
            <div className="small muted">{selected.p.address}</div>
            <dl className="kv small" style={{ marginTop: 8 }}>
              <dt>감정가</dt><dd>{won(selected.p.appraisal)}</dd>
              <dt>최저가</dt><dd className="strong">{won(selected.p.minPrice)} <span className="muted">({Math.round(selected.p.minPrice / selected.p.appraisal * 100)}%)</span></dd>
              <dt>예상낙찰(안정)</dt><dd>{selected.est.ok ? won(selected.est.plans[0].bid) : <span className="muted">산정불가</span>}</dd>
              <dt>매각기일</dt><dd>{dateLabel(selected.p.saleDate)} <DDay date={selected.p.saleDate} today={d.today} /></dd>
            </dl>
            <div className="row" style={{ marginTop: 10 }}>
              <Link className="btn btn-sm" href={`/detail/${encodeURIComponent(selected.p.id)}`}>분석 보기</Link>
              <button type="button" className="btn btn-sm btn-outline" onClick={openRoadview}>이 위치 로드뷰</button>
            </div>
          </div>
        )}
      </section>

      {/* 로드뷰 */}
      {rvOpen && (
        <section className="map-rv">
          <div ref={rvBox} className="map-box" />
          {rvState !== 'ok' && <div className="map-status">{rvState === 'loading' ? '로드뷰를 찾는 중…' : "근처에 로드뷰가 없습니다. '로드뷰 길'을 켜고 파란 길을 눌러 보세요"}</div>}
          <div className="map-rv-tools">
            <button type="button" className="btn btn-sm btn-outline" aria-label="왼쪽으로 돌기" title="왼쪽으로 45° 돌기" disabled={rvState !== 'ok'} onClick={() => link.current?.rotate(-45)}><RotateCcw className="icon" size="1em" aria-hidden="true" /></button>
            <button type="button" className="btn btn-sm btn-outline" aria-label="오른쪽으로 돌기" title="오른쪽으로 45° 돌기" disabled={rvState !== 'ok'} onClick={() => link.current?.rotate(45)}><RotateCw className="icon" size="1em" aria-hidden="true" /></button>
            <button type="button" className="btn btn-sm btn-outline" aria-label="로드뷰 닫기" title="로드뷰 닫기" onClick={() => setRvOpen(false)}><X className="icon" size="1em" aria-hidden="true" /></button>
          </div>
        </section>
      )}
    </div>
  );
}
