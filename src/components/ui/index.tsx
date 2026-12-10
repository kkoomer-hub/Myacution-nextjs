'use client';
/* =========================================================
   공통 UI 조각 — 판정 배지 · 태그 · 권리 태그 · 관심 별 · 칩 · 확정 입력
   ========================================================= */
import { Star } from 'lucide-react';
import { useEffect, useRef, useState, type CSSProperties, type InputHTMLAttributes, type ReactNode } from 'react';
import { VERDICT } from '@/lib/engine/screen';
import { actions, useApp } from '@/lib/state/AppStateProvider';
import type { Config, Property, Verdict } from '@/lib/types';

export function VerdictBadge({ v }: { v: Verdict }) {
  return <span className={`badge badge-${v}`}><span className="dot" aria-hidden="true" />{VERDICT[v].label}</span>;
}

export function Tag({ children, kind = '' }: { children: ReactNode; kind?: string }) {
  return <span className={`tag ${kind}`}>{children}</span>;
}

/** 권리 태그 — 배제 항목은 빨강, 나머지는 주의 색 */
export function RightTags({ p, cfg }: { p: Property; cfg: Config }) {
  return <>{p.rights.map((r) => <Tag key={r} kind={cfg.rights[r] === 'exclude' ? 'tag-bad' : 'tag-warn'}>{r}</Tag>)}</>;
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
  return <button className={`chip ${on ? onClass : ''}`} aria-pressed={on} onClick={onClick}>{children}</button>;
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
