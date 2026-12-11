'use client';
/* =========================================================
   charts/common — 차트 공용: 금액 눈금 · 기준선 글자 · 툴팁 상자
   색은 globals.css 토큰(var(--…))을 그대로 써서 다크모드를 따라간다.
   ========================================================= */
import { useEffect, useRef, useState, type ReactElement, type ReactNode } from 'react';

export const C = {
  primary: 'var(--primary)', ok: 'var(--ok)', bad: 'var(--bad)', badBg: 'var(--bad-bg)',
  tint: 'var(--tint)', text: 'var(--text)', muted: 'var(--muted)', border: 'var(--border)', surface: 'var(--surface)',
};

/** 축 글자 */
export const TICK = { fill: 'var(--muted)', fontSize: 12 };

/** 차트 상자 폭 — 좁으면 글자를 줄이는 데 쓴다 */
export function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [w, setW] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(e.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, w] as const;
}

/** 짧은 억 표기: 21.28억 */
export const eokShort = (v: number) => `${+(v / 1e8).toFixed(2)}억`;

/** 1억 단위 눈금 글자: 19억, 19.5억 */
export const eokTick = (v: number) => `${+(v / 1e8).toFixed(2)}억`;

/** 보기 좋은 눈금 — lo~hi 사이에 target개 안팎 */
export function niceTicks(lo: number, hi: number, target = 6): number[] {
  const raw = (hi - lo) / target;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? 10 * mag;
  const out: number[] = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi + step * 1e-6; v += step) out.push(+v.toFixed(6));
  return out;
}

/** 값이 domain 안에서 어디쯤인지 (0~1) */
export const frac = (v: number, lo: number, hi: number) => (v - lo) / (hi - lo);

type Anchor = 'start' | 'middle' | 'end';

/**
 * 세로 기준선 위쪽 글자. level 0/1 두 줄로 겹침을 피한다.
 * 좌우 끝에 가까우면 선 안쪽으로 글자를 붙인다.
 */
export function topLabel(text: string, level: 0 | 1, anchor: Anchor, color: string = C.text) {
  function TopLabel(props: { viewBox?: unknown }): ReactElement {
    const vb = (props.viewBox || {}) as { x?: number; y?: number };
    const x = (vb.x ?? 0) + (anchor === 'start' ? 4 : anchor === 'end' ? -4 : 0);
    const y = (vb.y ?? 0) - 8 - level * 17;
    return <text x={x} y={y} textAnchor={anchor} className="chart-label" fill={color} fontSize={12} fontWeight={700}>{text}</text>;
  }
  return TopLabel;
}

/** 기준선 위치로 글자 붙일 방향 고르기 */
export const anchorFor = (f: number): Anchor => (f < 0.25 ? 'start' : f > 0.75 ? 'end' : 'middle');

/** 툴팁 상자 */
export function TipBox({ title, rows }: { title: ReactNode; rows: [string, ReactNode][] }) {
  return (
    <div className="chart-tip">
      <div className="strong">{title}</div>
      {rows.map(([k, v]) => <div key={k} className="row-kv"><span className="muted">{k}</span><span>{v}</span></div>)}
    </div>
  );
}

/** 화면낭독기용 요약 */
export function SrSummary({ children }: { children: ReactNode }) {
  return <p className="sr-only">{children}</p>;
}
