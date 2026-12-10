/* =========================================================
   store.ts — localStorage 래퍼 (기존 js/core/store.js)
   키 접두사 `aw.v1.`를 그대로 써서 기존 사이트에 저장된 값을 이어 쓴다.
   사생활 모드·저장소 차단 시에도 메모리로 동작한다.
   ========================================================= */
const PREFIX = 'aw.v1.';
const mem: Record<string, unknown> = {};

export function get<T>(key: string, def: T): T {
  try {
    const raw = window.localStorage.getItem(PREFIX + key);
    if (raw != null) return JSON.parse(raw) as T;
  } catch { /* 차단됨 → 메모리 사용 */ }
  return key in mem ? (mem[key] as T) : def;
}

export function set(key: string, val: unknown): void {
  mem[key] = val;
  try { window.localStorage.setItem(PREFIX + key, JSON.stringify(val)); } catch { /* 무시 */ }
}

export function remove(key: string): void {
  delete mem[key];
  try { window.localStorage.removeItem(PREFIX + key); } catch { /* 무시 */ }
}
