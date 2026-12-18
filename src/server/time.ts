/* =========================================================
   time.ts — 서버 시각. 서버가 어느 나라에 있든 날짜는 한국 시간으로 센다.
   ========================================================= */

export const nowIso = (): string => new Date().toISOString();

/** 한국 시간 기준 오늘 'YYYY-MM-DD' */
export function todayKst(now: Date = new Date()): string {
  return new Date(now.getTime() + 9 * 3600 * 1000).toISOString().slice(0, 10);
}
