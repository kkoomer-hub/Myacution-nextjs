/* =========================================================
   format.ts — 공통 포맷터 (기존 js/core/ui.js)
   ========================================================= */

/** 원 → '12억 3,400만' */
export function won(v: number | null | undefined): string {
  if (v == null || isNaN(v)) return '—';
  const neg = v < 0;
  v = Math.abs(Math.round(v));
  const eok = Math.floor(v / 100000000);
  const man = Math.floor((v % 100000000) / 10000);
  let s = '';
  if (eok) s += `${eok.toLocaleString('ko-KR')}억`;
  if (man) s += `${eok ? ' ' : ''}${man.toLocaleString('ko-KR')}만`;
  if (!s) s = `${v.toLocaleString('ko-KR')}`;
  return (neg ? '−' : '') + s;
}

/** 원 → '1,234,567,777원' (입찰가처럼 끝자리까지 보여야 할 때) */
export const wonFull = (v: number | null | undefined): string =>
  v == null ? '—' : `${Math.round(v).toLocaleString('ko-KR')}원`;

export const pct = (v: number | null | undefined, d = 1): string =>
  v == null || isNaN(v) ? '—' : `${(v * 100).toFixed(d)}%`;

export const pyeong = (m2: number): string => (m2 / 3.3058).toFixed(1);

/** 'YYYY-MM-DD' → 로컬 자정 Date */
export const toDate = (s: string): Date => new Date(s + 'T00:00:00');

export function dday(dateStr: string, today: Date): string {
  const d = toDate(dateStr);
  const n = Math.round((d.getTime() - today.getTime()) / 86400000);
  return n === 0 ? 'D-DAY' : n > 0 ? `D-${n}` : `D+${-n}`;
}

export function dateLabel(s: string): string {
  const d = toDate(s);
  return `${d.getMonth() + 1}.${String(d.getDate()).padStart(2, '0')} (${'일월화수목금토'[d.getDay()]})`;
}

/** Date → 'YYYY-MM-DD' (로컬 기준) */
export function ymd(d: Date): string {
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${dd}`;
}

/** 오늘 자정 (로컬) */
export function startOfToday(now: Date = new Date()): Date {
  return new Date(now.getFullYear(), now.getMonth(), now.getDate());
}
