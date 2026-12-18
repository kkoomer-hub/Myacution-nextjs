'use client';
/* =========================================================
   공통 UI 조각 (디자인 시스템 부품 · 규칙은 DESIGN.md) · 판정 표식 · 권리 표기 · D-day · 관심 별 · 칩 · 확정 입력
   ========================================================= */
import { CircleCheck, CircleDashed, CircleHelp, CircleX, Star, TriangleAlert } from 'lucide-react';
import { useEffect, useRef, useState, type CSSProperties, type InputHTMLAttributes, type ReactNode } from 'react';
import { VERDICT } from '@/lib/engine/screen';
import { dday } from '@/lib/format';
import { actions, useApp } from '@/lib/state/AppStateProvider';
import type { Config, Property, Verdict } from '@/lib/types';

export { Select, type SelectOption } from './Select';

/** 판정 표식 · 8px 사각 + 굵은 글자 (색만으로 구분하지 않도록 글자를 항상 함께 쓴다) */
export function VerdictBadge({ v }: { v: Verdict }) {
  return <span className={`st st-${v}`}>{VERDICT[v].label}</span>;
}

const V_ICON = { pass: CircleCheck, caution: TriangleAlert, check: CircleHelp, exclude: CircleX } as const;

/** 판정 아이콘 + 글자 · 판정 패널처럼 결과를 크게 보여 줄 때 (색만으로 구분하지 않도록 모양·글자를 함께 쓴다) */
export function VerdictIcon({ v, skipped, big }: { v: Verdict; skipped?: boolean; big?: boolean }) {
  const Icon = skipped ? CircleDashed : V_ICON[v];
  return (
    <span className={`vi vi-${skipped ? 'skip' : v} ${big ? 'big' : ''}`}>
      <Icon className="icon" size="1.15em" aria-hidden="true" />{skipped ? '생략' : VERDICT[v].label}
    </span>
  );
}

/** 상태 표식 (판정 외: 자금 충분·생략 등). skip이면 속이 빈 사각 */
export function StatusMark({ kind, children }: { kind: Verdict | 'skip'; children: ReactNode }) {
  return <span className={`st st-${kind}`}>{children}</span>;
}

/** 엔진 문구의 '—', '→' 를 화면용으로 다듬는다 (엔진 출력은 기존 엔진과 대조 테스트 중이라 그대로 둔다) */
export const tidy = (s: string): string => s.replace(/\s*—\s*/g, ': ').replace(/\s*→\s*/g, ', ');

/** D-day · 평소엔 흐린 글자, 3일 이내면 빨간 굵은 글자 */
export function DDay({ date, today }: { date: string; today: Date }) {
  const n = Math.round((new Date(date + 'T00:00:00').getTime() - today.getTime()) / 86400000);
  return <span className={`dday num ${n >= 0 && n <= 3 ? 'soon' : ''}`}>{dday(date, today)}</span>;
}

/** 특수권리 · 테두리 없이 글자색만 (배제 항목은 빨강, 나머지는 주의 색) */
export function RightTags({ p, cfg }: { p: Property; cfg: Config }) {
  return (
    <span className="rights">
      {p.rights.map((r, i) => (
        <span key={r}>{i > 0 && ', '}<span className={cfg.rights[r] === 'exclude' ? 'up' : 'warn-text'}>{r}</span></span>
      ))}
    </span>
  );
}

/** 관심물건 별 — 누르면 관심 토글만 하고 클릭이 행으로 퍼지지 않는다 */
export function StarButton({ id, style }: { id: string; style?: CSSProperties }) {
  const { favs } = useApp();
  const on = favs.includes(id);
  return (
    <button
      className={`star ${on ? 'on' : ''}`}
      style={style}
      aria-label="관심물건"
      aria-pressed={on}
      onClick={(e) => { e.stopPropagation(); actions.toggleFav(id); }}
    >
      <Star className="icon" size="1em" aria-hidden="true" />
    </button>
  );
}

export function Chip({ on, onClick, children, onClass = 'on' }: { on: boolean; onClick: () => void; children: ReactNode; onClass?: string }) {
  return <button type="button" className={`chip ${on ? onClass : ''}`} aria-pressed={on} onClick={onClick}>{children}</button>;
}

type CommitInputProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'defaultValue' | 'onChange'> & {
  value: string | number;
  /** 입력을 끝냈을 때(change: 포커스 이동·Enter·스피너) 한 번 호출 */
  onCommit: (raw: string) => void;
  /** 입력하는 동안 매번 호출 */
  onDraft?: (raw: string) => void;
};

/**
 * 기존 사이트처럼 '입력 중(input)'과 '입력 끝(change)'을 나눠 처리하는 입력칸.
 * React의 onChange는 키 입력마다 불리므로 브라우저 고유 change 이벤트를 직접 듣는다.
 */
export function CommitInput({ value, onCommit, onDraft, ...rest }: CommitInputProps) {
  const ref = useRef<HTMLInputElement>(null);
  const [draft, setDraft] = useState(String(value));
  const [prev, setPrev] = useState(value);
  const [resync, setResync] = useState(false);
  // 바깥 값이 바뀌었거나 방금 확정했으면 입력칸을 확정된 값으로 맞춘다
  // (예: 최저가보다 낮게 입력 → 최저가로 올린 값이 다시 보인다)
  if (value !== prev || resync) {
    setPrev(value);
    setResync(false);
    setDraft(String(value));
  }

  const commitRef = useRef(onCommit);
  useEffect(() => { commitRef.current = onCommit; });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const h = () => { commitRef.current(el.value); setResync(true); };
    el.addEventListener('change', h);
    return () => el.removeEventListener('change', h);
  }, []);

  return (
    <input
      {...rest}
      ref={ref}
      value={draft}
      onChange={(e) => { setDraft(e.target.value); onDraft?.(e.target.value); }}
    />
  );
}
