/* =========================================================
   config-merge.ts — 기본 CONFIG 위에 설정 화면에서 바꾼 값을 덮어쓴다
   (기존 js/app.js의 cfg()·setCfg()·clone()과 같은 규칙)
   ========================================================= */
import { CONFIG } from '../config';
import type { Config, ConfigOverride } from '../types';

/** 깊은 복사 — JSON에 없는 Infinity를 문자열로 바꿔 왕복시킨다 */
export const clone = <T>(o: T): T =>
  JSON.parse(JSON.stringify(o, (_k, v) => (v === Infinity ? 'Infinity' : v)),
    (_k, v) => (v === 'Infinity' ? Infinity : v));

export function mergeConfig(o: ConfigOverride): Config {
  const base = clone(CONFIG);
  if (o.rights) Object.assign(base.rights, o.rights);
  if (o.price) Object.assign(base.price, o.price);
  if (o.costs) Object.assign(base.costs, o.costs);
  if (o.loan) Object.assign(base.loan, o.loan);
  if (o.model) {
    const { correction, ...rest } = o.model;
    Object.assign(base.model, rest);
    if (correction) Object.assign(base.model.correction, correction);
  }
  return base;
}

export type ConfigSection = 'rights' | 'price' | 'costs' | 'loan' | 'model';

/** 섹션 단위 얕은 병합 (새 객체를 돌려준다) */
export function patchOverride(o: ConfigOverride, section: ConfigSection, patch: Record<string, unknown>): ConfigOverride {
  return { ...o, [section]: Object.assign({}, o[section] || {}, patch) };
}
