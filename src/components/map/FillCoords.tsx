'use client';
/* =========================================================
   FillCoords — 위치(좌표)가 없는 물건의 위치를 서버에서 찾아 채우는 버튼
   지도 검색 목록과 상세 '위치·로드뷰' 카드에서 쓴다.
   ========================================================= */
import { useState } from 'react';
import { fillCoordinatesAction } from '@/server/actions/workspace';

export default function FillCoords({ missing, compact = false }: { missing: number; compact?: boolean }) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');

  const run = async () => {
    setBusy(true); setMsg('');
    try {
      const r = await fillCoordinatesAction();
      if (!r.ok) setMsg(r.error);
      else if (!r.report.enabled) setMsg('위치 찾기 키(KAKAO_REST_KEY)가 설정되지 않았습니다.');
      else {
        const { filled, failed, remaining } = r.report;
        const parts = [`${filled}건의 위치를 찾았습니다.`];
        if (failed.length) parts.push(`못 찾은 ${failed.length}건(${failed.slice(0, 3).map((f) => f.name).join(', ')}${failed.length > 3 ? ' 등' : ''})은 물건 수정에서 위도·경도를 넣어 주세요.`);
        if (remaining - failed.length > 0) parts.push(`남은 ${remaining - failed.length}건은 한 번 더 누르세요.`);
        setMsg(parts.join(' '));
      }
    } catch {
      setMsg('서버에 연결하지 못했습니다. 잠시 뒤 다시 시도해 주세요.');
    }
    setBusy(false);
  };

  if (!missing && !msg) return null;
  return (
    <div className={`fill-coords${compact ? ' is-compact' : ''}`}>
      {missing > 0 && (
        <div className="fill-coords-row">
          {!compact && <span className="small muted">위치가 없는 물건 {missing}건은 지도에 표시되지 않습니다</span>}
          <button type="button" className="btn btn-outline btn-sm" disabled={busy} onClick={run}>
            {busy ? '위치 찾는 중' : compact ? '주소로 위치 찾기' : '위치 찾기'}
          </button>
        </div>
      )}
      {msg && <span className="small" role="status">{msg}</span>}
    </div>
  );
}
