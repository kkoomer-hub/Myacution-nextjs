/* =========================================================
   roadview.ts — 지도와 로드뷰 연결 (상세 카드 · 지도 검색 화면 공용)
   - 지도 위에 '로드뷰 보는 사람' 아이콘을 띄우고, 부채꼴로 보는 방향을 보여 준다
   - 로드뷰를 끌어 방향을 바꾸거나 앞으로 이동하면 아이콘도 따라 움직인다
   - 아이콘을 끌어다 놓거나 지도의 길을 누르면 그 자리 로드뷰로 이동한다
   - 로드뷰가 있는 길(파란 선)을 지도에 겹쳐 보여 줄 수 있다
   ========================================================= */
import type { Kakao } from '@/lib/kakao';

/** 사람 아이콘 + 보는 방향 부채꼴 (북쪽 = 위, 회전은 CSS 변수 --pan) */
const WALKER_SVG = `
<svg viewBox="0 0 80 80" width="80" height="80" aria-hidden="true">
  <g class="cone"><path d="M40 40 L22 6 A38 38 0 0 1 58 6 Z" /></g>
  <circle class="body" cx="40" cy="40" r="12" />
  <circle cx="40" cy="35" r="3" fill="#fff" />
  <path d="M34.5 47 q5.5 -9 11 0" fill="#fff" />
</svg>`;

export interface RoadviewLink {
  /** latlng 가까이(반경 m)의 로드뷰로 이동. 없으면 onMiss */
  moveTo(latlng: Kakao, radius?: number, onMiss?: () => void): void;
  /** 보는 방향을 deg만큼 돌린다 (+ 시계 방향) */
  rotate(deg: number): void;
  /** 로드뷰 있는 길 표시 켜기/끄기 */
  setRoads(on: boolean): void;
  destroy(): void;
}

export function linkRoadview(
  kakao: Kakao,
  map: Kakao,
  mapEl: HTMLElement,
  rv: Kakao,
  opts: { onReady?: () => void; onMiss?: () => void } = {},
): RoadviewLink {
  const client = new kakao.maps.RoadviewClient();
  const el = document.createElement('div');
  el.className = 'rv-walker';
  el.title = '로드뷰 보는 위치 — 끌어서 옮길 수 있습니다';
  el.innerHTML = WALKER_SVG; // 고정 문자열 (사용자 입력 없음)
  const walker = new kakao.maps.CustomOverlay({ content: el, position: map.getCenter(), xAnchor: 0.5, yAnchor: 0.5, zIndex: 10, clickable: true });

  const listeners: [Kakao, string, (...a: Kakao[]) => void][] = [];
  const on = (target: Kakao, type: string, fn: (...a: Kakao[]) => void) => {
    kakao.maps.event.addListener(target, type, fn);
    listeners.push([target, type, fn]);
  };

  // 로드뷰 → 지도: 위치·방향 따라가기
  const syncPos = () => {
    const pos = rv.getPosition();
    if (!pos) return;
    walker.setPosition(pos);
    walker.setMap(map);
    if (!map.getBounds().contain(pos)) map.panTo(pos);
  };
  const syncView = () => { el.style.setProperty('--pan', `${rv.getViewpoint().pan}deg`); };
  on(rv, 'init', () => { syncPos(); syncView(); opts.onReady?.(); });
  on(rv, 'position_changed', syncPos);
  on(rv, 'viewpoint_changed', syncView);

  const moveTo: RoadviewLink['moveTo'] = (latlng, radius = 50, onMiss = opts.onMiss) => {
    client.getNearestPanoId(latlng, radius, (panoId: number | null) => {
      if (panoId) rv.setPanoId(panoId, latlng);
      else onMiss?.();
    });
  };

  // 지도 → 로드뷰: 지도를 누르면 그 자리로
  on(map, 'click', (e: Kakao) => moveTo(e.latLng));

  // 아이콘 끌어서 옮기기
  const toLatLng = (ev: PointerEvent) => {
    const r = mapEl.getBoundingClientRect();
    return map.getProjection().coordsFromContainerPoint(new kakao.maps.Point(ev.clientX - r.left, ev.clientY - r.top));
  };
  const onDown = (ev: PointerEvent) => {
    ev.preventDefault();
    ev.stopPropagation();
    el.setPointerCapture(ev.pointerId);
    map.setDraggable(false);
    el.classList.add('dragging');
    const move = (e: PointerEvent) => walker.setPosition(toLatLng(e));
    const end = (e: PointerEvent) => {
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', end);
      el.removeEventListener('pointercancel', end);
      map.setDraggable(true);
      el.classList.remove('dragging');
      if (e.type === 'pointercancel') { syncPos(); return; }
      // 놓은 자리에 로드뷰가 없으면 원래 자리로 되돌린다
      moveTo(toLatLng(e), 60, () => { syncPos(); opts.onMiss?.(); });
    };
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
  };
  el.addEventListener('pointerdown', onDown);

  let roads = false;
  const setRoads = (v: boolean) => {
    if (v === roads) return;
    roads = v;
    if (v) map.addOverlayMapTypeId(kakao.maps.MapTypeId.ROADVIEW);
    else map.removeOverlayMapTypeId(kakao.maps.MapTypeId.ROADVIEW);
  };

  return {
    moveTo,
    rotate(deg) {
      const vp = rv.getViewpoint();
      rv.setViewpoint(new kakao.maps.Viewpoint(((vp.pan + deg) % 360 + 360) % 360, vp.tilt, vp.zoom));
    },
    setRoads,
    destroy() {
      listeners.forEach(([t, type, fn]) => kakao.maps.event.removeListener(t, type, fn));
      el.removeEventListener('pointerdown', onDown);
      walker.setMap(null);
      setRoads(false);
    },
  };
}
