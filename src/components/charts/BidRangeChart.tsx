'use client';
/* =========================================================
   BidRangeChart — 예상 낙찰가 수직선 (물건 상세 · 예상 낙찰가 3안)
   금액 축 하나 위에: 68% 예측구간 · 손해 구간(수익한계 초과) ·
   최저가/수익한계/시세 기준선 · 3안(●) · 내 입찰가(◆)
   ========================================================= */
import { CartesianGrid, ReferenceArea, ReferenceLine, Scatter, ScatterChart, Tooltip, XAxis, YAxis } from 'recharts';
import { pct, won } from '@/lib/format';
import type { EstimateOk } from '@/lib/types';
import { C, SrSummary, TICK, TipBox, anchorFor, eokShort, eokTick, frac, niceTicks, topLabel, useWidth } from './common';

interface Pt { x: number; y: number; name: string; prob: number; kind: 'plan' | 'bid'; note: string }

export default function BidRangeChart({ e, minPrice, market, breakEven, bid, bidProb }: {
  e: EstimateOk; minPrice: number; market: number | null; breakEven: number | null; bid: number; bidProb: number;
}) {
  const [box, width] = useWidth<HTMLDivElement>();
  const narrow = width > 0 && width < 480;
  const amt = narrow ? eokShort : won;
  const vals = [minPrice, e.interval[0], e.interval[1], bid, ...e.plans.map((p) => p.bid), market, breakEven].filter((v): v is number => !!v);
  const span = Math.max(...vals) - Math.min(...vals);
  const lo = Math.min(...vals) - span * 0.04, hi = Math.max(...vals) + span * 0.04;
  const ticks = niceTicks(lo, hi, 7).filter((t) => t >= lo && t <= hi);

  const loss = breakEven != null && bid > breakEven;
  const pts: Pt[] = [
    ...e.plans.map((pl, i) => ({ x: pl.bid, y: i, name: pl.label, prob: pl.prob, kind: 'plan' as const, note: pl.note })),
    { x: bid, y: 3, name: '내 입찰가', prob: bidProb, kind: 'bid', note: loss ? '수익한계 초과 — 시세보다 비싸게 사는 셈' : '' },
  ];
  const rowNames = [...e.plans.map((p) => p.label), '내 입찰가'];

  // 기준선 — 왼쪽부터 정렬해 위/아래 줄을 번갈아 쓴다
  const refs = ([
    { v: minPrice, label: `최저가 ${amt(minPrice)}`, color: C.muted },
    breakEven != null ? { v: breakEven, label: `수익한계 ${amt(breakEven)}`, color: C.bad } : null,
    market != null ? { v: market, label: `시세 ${amt(market)}`, color: C.ok } : null,
  ].filter(Boolean) as { v: number; label: string; color: string }[]).sort((a, b) => a.v - b.v);

  const shape = (props: unknown) => {
    const { cx = 0, cy = 0, payload } = props as { cx?: number; cy?: number; payload: Pt };
    const right = frac(payload.x, lo, hi) < (narrow ? 0.45 : 0.55);
    const text = narrow ? `${eokShort(payload.x)} · ${pct(payload.prob, 0)}` : `${won(payload.x)} · 확률 ${pct(payload.prob, 0)}`;
    return (
      <g>
        {payload.kind === 'plan'
          ? <circle cx={cx} cy={cy} r={7} fill={C.primary} stroke={C.surface} strokeWidth={2} />
          : <rect x={cx - 7} y={cy - 7} width={14} height={14} transform={`rotate(45 ${cx} ${cy})`} fill={loss ? C.bad : C.text} stroke={C.surface} strokeWidth={2} />}
        <text x={cx + (right ? 13 : -13)} y={cy + 4} textAnchor={right ? 'start' : 'end'} className="chart-label" fill={C.text} fontSize={12} fontWeight={700}>{text}</text>
      </g>
    );
  };

  return (
    <div className="chart" ref={box}>
      <ScatterChart responsive style={{ width: '100%', height: 236 }} margin={{ top: 46, right: 12, bottom: 0, left: 0 }}>
        <CartesianGrid vertical={false} stroke={C.border} />
        <ReferenceArea x1={e.interval[0]} x2={e.interval[1]} fill={C.tint} fillOpacity={1} stroke={C.primary} strokeOpacity={0.45} />
        {breakEven != null && breakEven < hi && <ReferenceArea x1={Math.max(breakEven, lo)} x2={hi} fill={C.badBg} fillOpacity={1} />}
        {refs.map((r, i) => (
          <ReferenceLine key={r.label} x={r.v} stroke={r.color} strokeWidth={2}
            label={topLabel(r.label, (i % 2) as 0 | 1, anchorFor(frac(r.v, lo, hi)), r.color === C.muted ? C.text : r.color)} />
        ))}
        <XAxis type="number" dataKey="x" domain={[lo, hi]} ticks={ticks} tickFormatter={eokTick} tick={TICK} stroke={C.border} allowDataOverflow />
        <YAxis type="number" dataKey="y" domain={[-0.5, 3.5]} ticks={[0, 1, 2, 3]} reversed tickFormatter={(v: number) => (narrow ? (rowNames[v] ?? '').slice(0, 2) : rowNames[v] ?? '')}
          tick={TICK} width={narrow ? 36 : 68} axisLine={false} tickLine={false} />
        <Tooltip cursor={false} isAnimationActive={false}
          content={({ active, payload }) => {
            const pt = active && payload?.[0] ? (payload[0].payload as Pt) : null;
            if (!pt) return null;
            return <TipBox title={pt.name} rows={[['금액', won(pt.x)], ['낙찰확률', pct(pt.prob, 0)], ...(pt.note ? [['비고', pt.note] as [string, string]] : [])]} />;
          }} />
        <Scatter data={pts} shape={shape} isAnimationActive={false} />
      </ScatterChart>
      <div className="chart-legend">
        <span><i style={{ background: C.tint, border: `1px solid ${C.primary}` }} />68% 예측구간</span>
        {breakEven != null && <span><i style={{ background: C.badBg, border: `1px solid ${C.bad}` }} />손해 구간 (입찰가+부대비용 &gt; 시세)</span>}
        <span><i className="dot" style={{ background: C.primary }} />3안</span>
        <span><i className="diamond" style={{ background: loss ? C.bad : C.text }} />내 입찰가</span>
      </div>
      <SrSummary>
        예상 낙찰가 {e.plans.map((p) => `${p.label} ${won(p.bid)}`).join(', ')}. 68% 예측구간 {won(e.interval[0])}~{won(e.interval[1])}.
        최저가 {won(minPrice)}{breakEven != null ? `, 수익한계 ${won(breakEven)}` : ''}{market != null ? `, 시세 ${won(market)}` : ''}. 내 입찰가 {won(bid)}.
      </SrSummary>
    </div>
  );
}
