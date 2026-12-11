/* =========================================================
   ScoreMeter — 점수 세 칸 막대 (대시보드 · 점수 TOP 5)
   가격 메리트(/40) · 환금성(/40) · 리스크(/20)를 각자 최대치 칸에 채운다.
   빈 부분이 깎인 점수. 라이브러리 없이 HTML로.
   ========================================================= */
import type { Score } from '@/lib/types';

export const SCORE_PARTS = [
  { key: 'meritPts', label: '가격', full: '가격 메리트', max: 40, color: 'var(--s1)' },
  { key: 'liqPts', label: '환금성', full: '환금성', max: 40, color: 'var(--s2)' },
  { key: 'riskPts', label: '리스크', full: '리스크', max: 20, color: 'var(--s3)' },
] as const;

export default function ScoreMeter({ s, full }: { s: Score; full?: boolean }) {
  return (
    <div className="meter" role="img" aria-label={SCORE_PARTS.map((x) => `${x.full} ${s[x.key]}/${x.max}`).join(', ')}>
      {SCORE_PARTS.map((x) => (
        <div key={x.key} title={`${x.full} ${s[x.key]} / ${x.max}`}>
          <div className="slot"><i style={{ width: `${Math.min(100, (s[x.key] / x.max) * 100)}%`, background: x.color }} /></div>
          <div className="lab"><b>{s[x.key]}</b>/{x.max}<span className="lab-name"> {full ? x.full : x.label}</span></div>
        </div>
      ))}
    </div>
  );
}

export function ScoreLegend() {
  return (
    <div className="chart-legend">
      {SCORE_PARTS.map((x) => <span key={x.key}><i style={{ background: x.color }} />{x.full} /{x.max}</span>)}
      <span>빈 칸 = 깎인 점수</span>
    </div>
  );
}
