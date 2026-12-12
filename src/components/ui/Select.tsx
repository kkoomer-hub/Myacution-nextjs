'use client';
/* =========================================================
   Select · 드롭다운 (브라우저 기본 select 대신 쓰는 공용 부품)
   - 목록을 div로 그려 색·모서리·글자가 디자인 토큰을 따른다 (다크 모드 포함)
   - 키보드: ↑↓ 이동 · Home/End · Enter/Space 선택 · Esc 닫기 · 글자 입력으로 찾기
   - 목록은 body에 띄워(fixed) 표·카드 안에서도 잘리지 않는다. 아래 공간이 모자라면 위로 연다.
   ========================================================= */
import { Check, ChevronDown } from 'lucide-react';
import { useEffect, useId, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import { createPortal } from 'react-dom';

export interface SelectOption { value: string; label: string }

interface Props {
  value: string;
  options: SelectOption[];
  onChange: (value: string) => void;
  id?: string;
  disabled?: boolean;
  /** 보이는 label이 없을 때 쓰는 이름 */
  ariaLabel?: string;
  style?: CSSProperties;
}

interface Pos { left: number; width: number; top?: number; bottom?: number; maxHeight: number }

const ROW = 34; // 항목 한 줄 높이(px) · globals.css .select-opt 와 맞춘다

export function Select({ value, options, onChange, id, disabled, ariaLabel, style }: Props) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [pos, setPos] = useState<Pos | null>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const uid = useId();
  const listId = `${id ?? uid}-list`;
  const cur = options.findIndex((o) => o.value === value);

  /** 목록 위치 · 버튼 바로 아래, 공간이 모자라면 위 */
  const place = () => {
    const el = btn.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const below = window.innerHeight - r.bottom - 12;
    const above = r.top - 12;
    const want = Math.min(options.length * ROW + 10, 320);
    const up = below < Math.min(want, 160) && above > below;
    setPos({
      left: r.left, width: r.width,
      ...(up ? { bottom: window.innerHeight - r.top + 4 } : { top: r.bottom + 4 }),
      maxHeight: Math.max(120, Math.min(320, up ? above : below)),
    });
  };

  const show = () => {
    if (disabled) return;
    place();
    setActive(cur >= 0 ? cur : 0);
    setOpen(true);
  };
  const close = (refocus = true) => {
    setOpen(false);
    if (refocus) btn.current?.focus();
  };
  const pick = (i: number) => {
    const o = options[i];
    if (o && o.value !== value) onChange(o.value);
    close();
  };

  // 열려 있는 동안: 바깥을 누르거나 화면이 움직이면 닫는다
  useEffect(() => {
    if (!open) return;
    const inside = (t: EventTarget | null) => t instanceof Node && (btn.current?.contains(t) || list.current?.contains(t));
    const onDown = (e: MouseEvent) => { if (!inside(e.target)) setOpen(false); };
    const onScroll = (e: Event) => { if (!(e.target instanceof Node && list.current?.contains(e.target))) setOpen(false); };
    const onResize = () => setOpen(false);
    document.addEventListener('mousedown', onDown);
    window.addEventListener('scroll', onScroll, true);
    window.addEventListener('resize', onResize);
    return () => {
      document.removeEventListener('mousedown', onDown);
      window.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('resize', onResize);
    };
  }, [open]);

  // 키보드로 옮긴 항목이 목록 안에 보이게
  useEffect(() => {
    if (open) list.current?.querySelector('[data-active="true"]')?.scrollIntoView({ block: 'nearest' });
  }, [open, active]);

  const onKey = (e: KeyboardEvent<HTMLButtonElement>) => {
    const last = options.length - 1;
    if (!open) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); show(); }
      return;
    }
    switch (e.key) {
      case 'ArrowDown': e.preventDefault(); setActive((i) => Math.min(last, i + 1)); break;
      case 'ArrowUp': e.preventDefault(); setActive((i) => Math.max(0, i - 1)); break;
      case 'Home': e.preventDefault(); setActive(0); break;
      case 'End': e.preventDefault(); setActive(last); break;
      case 'Enter': case ' ': e.preventDefault(); pick(active); break;
      case 'Escape': e.preventDefault(); e.stopPropagation(); close(); break;
      case 'Tab': setOpen(false); break;
      default:
        // 글자를 치면 그 글자로 시작하는 다음 항목으로
        if (e.key.length === 1) {
          const k = e.key.toLowerCase();
          const n = options.length;
          for (let s = 1; s <= n; s++) {
            const i = (active + s) % n;
            if (options[i].label.toLowerCase().startsWith(k)) { setActive(i); break; }
          }
        }
    }
  };

  return (
    <div className={`select ${open ? 'open' : ''}`} style={style}>
      <button
        ref={btn}
        type="button"
        id={id}
        className="select-btn"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        aria-activedescendant={open ? `${listId}-${active}` : undefined}
        aria-label={ariaLabel}
        disabled={disabled}
        onClick={() => (open ? close() : show())}
        onKeyDown={onKey}
      >
        <span className="select-value">{cur >= 0 ? options[cur].label : ''}</span>
        <ChevronDown className="select-caret" size={16} aria-hidden="true" />
      </button>
      {open && pos && createPortal(
        <div
          ref={list}
          id={listId}
          className="select-pop"
          role="listbox"
          style={{ left: pos.left, minWidth: pos.width, top: pos.top, bottom: pos.bottom, maxHeight: pos.maxHeight }}
        >
          {options.map((o, i) => (
            <div
              key={o.value}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={i === cur}
              data-active={i === active}
              className="select-opt"
              onMouseDown={(e) => e.preventDefault()}
              onMouseMove={() => { if (i !== active) setActive(i); }}
              onClick={() => pick(i)}
            >
              <span>{o.label}</span>
              {i === cur && <Check size={14} aria-hidden="true" />}
            </div>
          ))}
        </div>,
        document.body,
      )}
    </div>
  );
}
