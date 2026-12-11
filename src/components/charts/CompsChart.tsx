'use client';
/* =========================================================
   CompsChart — 낙찰사례 분포 (물건 상세 · 낙찰사례 표본)
   낙찰가율을 가까운 정도(동일 단지 / 같은 법정동 / 같은 구) 줄로 나눠 찍고,
   모델이 적용한 낙찰가율과 앵커(축소추정 전)를 세로선으로 표시한다.
   ========================================================= */
import { CartesianGrid, ReferenceLine, Scatter, ScatterChart, Tooltip, XAxis, YAxis } from 'recharts';
import { pct } from '@/lib/format';
import type { Comp, Property } from '@/lib/types';
import { C, SrSummary, TICK, TipBox, anchorFor, frac, niceTicks, topLabel } from './common';

interface Pt { x: number; y: number; c: Comp }

export default function CompsChart({ comps, p, applied, anchor }: {
  comps: Comp[]; p: Property; applied: number | null; anchor: number | null;
}) {
  if (!comps.length) return null;
  const rowOf = (c: Comp) => (c.complex === p.complex ? 0 : c.dong === p.dong ? 1 : 2);
  const pts: Pt[] = comps.map((c) => ({ x: c.rate * 100, y: rowOf(c), c }));
  const count = [0, 1, 2].map((r) => pts.filter((pt) => pt.y === r).length);
  const rowNames = [`동일 단지 ${count[0]}건`, `같은 법정동 ${count[1]}건`, `같은 구 ${count[2]}건`];

  const xs = [...pts.map((pt) => pt.x), applied != null ? applied * 100 : null, anchor != null ? anchor * 100 : null].filter((v): v is number => v != null);
  const lo = Math.floor(Math.min(...xs) - 1), hi = Math.ceil(Math.max(...xs) + 1);

  // 두 세로선이 가까우면 위아래 줄로 나눈다
  const lines = ([
    applied != null ? { v: applied * 100, label: `적용 ${pct(applied, 2)}`, color: C.text, dash: undefined } : null,
    anchor != null ? { v: anchor * 100, label: `앵커 ${pct(anchor, 2)}`, color: C.muted, dash: '5 4' } : null,
  ].filter(Boolean) as { v: number; label: string; color: string; dash?: string }[]).sort((a, b) => a.v - b.v);

  return (
    <div className="chart">
      <ScatterChart responsive style={{ width: '100%', height: 200 }} margin={{ top: 46, right: 14, bottom: 0, left: 0 }}>
        <CartesianGrid vertical={false} stroke={C.border} />
        {lines.map((l, i) => (
          <ReferenceLine key={l.label} x={l.v} stroke={l.color} strokeWidth={2} strokeDasharray={l.dash}
            label={topLabel(l.label, (i % 2) as 0 | 1, anchorFor(frac(l.v, lo, hi)), l.color === C.muted ? 'var(--muted)' : C.text)} />
        ))}
        <XAxis type="number" dataKey="x" domain={[lo, hi]} ticks={niceTicks(lo, hi, 7).filter((t) => t >= lo && t <= hi)} tickFormatter={(v: number) => `${v}%`} tick={TICK} stroke={C.border} />
        <YAxis type="number" dataKey="y" domain={[-0.5, 2.5]} ticks={[0, 1, 2]} reversed tickFormatter={(v: number) => rowNames[v] ?? ''} tick={TICK} width={96} axisLine={false} tickLine={false} />
        <Tooltip cursor={false} isAnimationActive={false}
          content={({ active, payload }) => {
            const pt = active && payload?.[0] ? (payload[0].payload as Pt) : null;
            if (!pt) return null;
            return <TipBox title={`${pt.c.caseNo} · ${pt.c.date}`} rows={[['위치', `${pt.c.dong} · ${pt.c.complex}`], ['낙찰가율', pct(pt.c.rate)], ['감정가÷시세', pct(pt.c.am)]]} />;
          }} />
        <Scatter data={pts} isAnimationActive={false}
          shape={(props: unknown) => { const { cx = 0, cy = 0 } = props as { cx?: number; cy?: number }; return <circle cx={cx} cy={cy} r={7} fill={C.primary} fillOpacity={0.8} stroke={C.surface} strokeWidth={2} />; }} />
      </ScatterChart>
      <div className="chart-legend">
        <span><i className="dot" style={{ background: C.primary }} />낙찰사례 1건</span>
        {applied != null && <span><i className="line" style={{ background: C.text }} />적용 낙찰가율</span>}
        {anchor != null && <span><i className="line dashed" style={{ borderColor: C.muted }} />앵커 (축소추정 전)</span>}
      </div>
      <SrSummary>
        낙찰사례 {comps.length}건의 낙찰가율 {pts.map((pt) => pct(pt.c.rate)).join(', ')}.{applied != null ? ` 적용 낙찰가율 ${pct(applied, 2)}.` : ''}
      </SrSummary>
    </div>
  );
}
