/* =========================================================
   legacy-loader.ts — legacy/js의 기존 엔진을 Node에서 불러온다
   'new Date()'를 고정해 기존 샘플 생성기와 새 생성기의 오늘을 맞춘다.
   ========================================================= */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const LEGACY = path.resolve(__dirname, '../legacy/js');
const FILES = [
  'config.js', 'data/properties.js', 'data/clients.js', 'core/ui.js',
  'engine/estimate.js', 'engine/loan.js', 'engine/screen.js',
];

/* eslint-disable @typescript-eslint/no-explicit-any */
export type LegacyAW = any;

export function loadLegacy(now: Date): LegacyAW {
  const ctx: Record<string, unknown> = { console };
  vm.createContext(ctx);
  ctx.window = ctx;
  vm.runInContext(`
    (function () {
      const RealDate = Date;
      const FIXED = ${now.getTime()};
      class FixedDate extends RealDate {
        constructor(...a) { if (a.length === 0) super(FIXED); else super(...a); }
        static now() { return FIXED; }
      }
      globalThis.Date = FixedDate;
    })();`, ctx);
  for (const f of FILES) {
    vm.runInContext(readFileSync(path.join(LEGACY, f), 'utf8'), ctx, { filename: f });
  }
  return ctx.AW;
}

/** 다른 realm 객체를 비교할 수 있게 JSON으로 평탄화 (Infinity·NaN 구분 유지) */
export const plain = (o: unknown): unknown =>
  JSON.parse(JSON.stringify(o, (_k, v) => (typeof v === 'number' && !isFinite(v) ? `#${v}` : v)));
