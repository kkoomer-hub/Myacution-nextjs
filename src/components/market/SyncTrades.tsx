'use client';
/* =========================================================
   SyncTrades — 국토부 실거래 불러오기 버튼
   물건이 있는 지역의 최근 12개월 아파트 매매 실거래를 서버가 받아 저장한다.
   물건 상세 '시세·실거래' 카드(거래가 없을 때)와 자료 올리기 화면에서 쓴다.
   ========================================================= */
import { useState } from 'react';
import { syncTradesAction } from '@/server/actions/workspace';

export default function SyncTrades({ label = '국토부 실거래 불러오기' }: { label?: string }) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');

  const run = async () => {
    setBusy(true); setMsg('');
    try {
      const r = await syncTradesAction();
      if (!r.ok) setMsg(r.error);
      else if (!r.report.enabled) setMsg('국토부 키(DATA_GO_KR_KEY)가 설정되지 않았습니다.');
      else {
        const { areas, saved, remaining, noRegion, errors } = r.report;
        const parts = [`${areas.length}개 지역에서 거래 ${saved.toLocaleString()}건을 받았습니다.`];
        if (remaining) parts.push(`호출 한도 때문에 ${remaining}개월분이 남았습니다. 한 번 더 누르세요.`);
        if (noRegion) parts.push(`위치가 없는 물건 ${noRegion}건은 빠졌습니다.`);
        if (errors.length) parts.push(`오류 ${errors.length}건: ${errors[0]}`);
        setMsg(parts.join(' '));
      }
    } catch {
      setMsg('서버에 연결하지 못했습니다. 잠시 뒤 다시 시도해 주세요.');
    }
    setBusy(false);
  };

  return (
    <div className="sync-trades">
      <button type="button" className="btn btn-outline btn-sm" disabled={busy} onClick={run}>
        {busy ? '실거래 받는 중 (최대 1~2분)' : label}
      </button>
      {msg && <span className="small" role="status">{msg}</span>}
    </div>
  );
}
