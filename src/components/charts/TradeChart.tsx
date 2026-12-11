'use client';
/* =========================================================
   TradeChart — 실거래 점 그래프 (물건 상세 · 시세·실거래)
   동일단지·동일평형 실거래를 날짜×가격으로 찍고,
   시세 계산에 쓴 구간(매각기일 기준 최근 N개월)과 시세선,
   감정가·예상 낙찰(안정) 선을 함께 그린다.
   ========================================================= */
import { CartesianGrid, ReferenceArea, ReferenceLine, Scatter, ScatterChart, Tooltip, XAxis, YAxis } from 'recharts';
import { toDate, won } from '@/lib/format';
import type { MarketResult, Trade } from '@/lib/types';
import { C, SrSummary, TICK, TipBox, eokTick, niceTicks, topLabel } from './common';

const DAY = 86400000;

interface Pt { x: number; y: number; t: Trade }

export default function TradeChart({ trades, mkt, saleDate, appraisal, stableBid }: {
  trades: Trade[]; mkt: MarketResult; saleDate: string; appraisal: number; stableBid: number | null;
}) {
  if (!trades.length) return null;
  const sale = toDate(saleDate).getTime();
  const winStart = mkt.source === '실거래' && mkt.windowDays ? sale - mkt.windowDays * DAY : null;
  const pts: Pt[] = trades.map((t) => ({ x: toDate(t.date).getTime(), y: t.price, t }));

  const x0 = Math.min(...pts.map((p) => p.x), winStart ?? Infinity) - 12 * DAY, x1 = sale + 12 * DAY;
  const ys = [...pts.map((p) => p.y), appraisal, stableBid, mkt.value].filter((v): v is number => !!v);
  const ySpan = Math.max(...ys) - Math.min(...ys) || Math.max(...ys) * 0.1;
  const lo = Math.min(...ys) - ySpan * 0.08, hi = Math.max(...ys) + ySpan * 0.12;

  // 매달 1일 눈금
  const months: number[] = [];
  const d = new Date(x0); d.setDate(1); d.setMonth(d.getMonth() + 1);
  for (; d.getTime() <= x1; d.setMonth(d.getMonth() + 1)) months.push(d.getTime());
  const multiYear = new Date(x0).getFullYear() !== new Date(x1).getFullYear();
  const monthLabel = (v: number) => {
    const m = new Date(v);
    return multiYear && m.getMonth() === 0 ? `${String(m.getFullYear()).slice(2)}.${m.getMonth() + 1}월` : `${m.getMonth() + 1}월`;
  };
  const step = months.length > 8 ? 2 : 1;

  return (
    <div className="chart">
      <ScatterChart responsive style={{ width: '100%', height: 250 }} margin={{ top: 26, right: 12, bottom: 0, left: 0 }}>
        <CartesianGrid vertical={false} stroke={C.border} />
        {winStart != null && (
          <ReferenceArea x1={winStart} x2={sale} fill={C.tint} fillOpacity={1} />
        )}
        <ReferenceLine y={appraisal} stroke={C.muted} strokeDasharray="6 4"
          label={{ value: `감정가 ${won(appraisal)}`, position: 'insideTopRight', fill: 'var(--muted)', fontSize: 12, className: 'chart-label' }} />
        {stableBid != null && (
          <ReferenceLine y={stableBid} stroke={C.primary} strokeDasharray="6 4"
            label={{ value: `예상 낙찰(안정) ${won(stableBid)}`, position: 'insideBottomRight', fill: 'var(--primary)', fontSize: 12, fontWeight: 700, className: 'chart-label' }} />
        )}
        {mkt.value != null && (winStart != null
          ? <ReferenceLine segment={[{ x: winStart, y: mkt.value }, { x: sale, y: mkt.value }]} stroke={C.ok} strokeWidth={2}
              label={{ value: `시세 ${won(mkt.value)}`, position: 'insideTopLeft', fill: 'var(--ok)', fontSize: 12, fontWeight: 700, className: 'chart-label' }} />
          : <ReferenceLine y={mkt.value} stroke={C.ok} strokeWidth={2}
              label={{ value: `시세(${mkt.source}) ${won(mkt.value)}`, position: 'insideTopLeft', fill: 'var(--ok)', fontSize: 12, fontWeight: 700, className: 'chart-label' }} />)}
        <ReferenceLine x={sale} stroke={C.muted} strokeDasharray="3 3" label={topLabel('매각기일', 0, 'end', 'var(--muted)')} />
        <XAxis type="number" dataKey="x" domain={[x0, x1]} ticks={months.filter((_, i) => i % step === 0)} tickFormatter={monthLabel} tick={TICK} stroke={C.border} />
        <YAxis type="number" dataKey="y" domain={[lo, hi]} ticks={niceTicks(lo, hi, 5).filter((t) => t >= lo && t <= hi)} tickFormatter={eokTick} tick={TICK} width={52} axisLine={false} tickLine={false} />
        <Tooltip cursor={false} isAnimationActive={false}
          content={({ active, payload }) => {
            const pt = active && payload?.[0] ? (payload[0].payload as Pt) : null;
            if (!pt) return null;
            return <TipBox title={`실거래 ${pt.t.date}`} rows={[['거래가', won(pt.t.price)], ['층', `${pt.t.floor}층`]]} />;
          }} />
        <Scatter data={pts} fill={C.primary} stroke={C.surface} strokeWidth={2} isAnimationActive={false}
          shape={(props: unknown) => { const { cx = 0, cy = 0 } = props as { cx?: number; cy?: number }; return <circle cx={cx} cy={cy} r={6} fill={C.primary} stroke={C.surface} strokeWidth={2} />; }} />
      </ScatterChart>
      <div className="chart-legend">
        <span><i className="dot" style={{ background: C.primary }} />실거래 {trades.length}건</span>
        {winStart != null && <span><i style={{ background: C.tint }} />시세 계산 구간 (매각기일 전 {Math.round(mkt.windowDays! / 30)}개월)</span>}
        {mkt.value != null && <span><i className="line" style={{ background: C.ok }} />시세(중앙값)</span>}
      </div>
      <SrSummary>
        실거래 {trades.length}건, {trades.map((t) => `${t.date} ${won(t.price)}`).join(', ')}. 시세 {won(mkt.value)}. 감정가 {won(appraisal)}.
      </SrSummary>
    </div>
  );
}
