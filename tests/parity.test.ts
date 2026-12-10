/* =========================================================
   parity.test.ts — 기존 엔진(legacy/js)과 새 엔진(lib/)의 출력이 한 건도 다르지 않은지 대조
   대상: 샘플 15건 × 고객 4가지(미선택 + 3명) × 기준일 여러 개 × 설정 변형
   ========================================================= */
import { describe, expect, it } from 'vitest';
import { CONFIG } from '@/lib/config';
import { SAMPLE_CLIENTS } from '@/lib/data/clients';
import { generateSample } from '@/lib/data/properties';
import { breakEven, costs, market, prob } from '@/lib/engine/estimate';
import { limit, maxBid } from '@/lib/engine/loan';
import { analyze } from '@/lib/engine/screen';
import { dateLabel, dday, pct, startOfToday, won, wonFull } from '@/lib/format';
import { mergeConfig } from '@/lib/state/config-merge';
import type { Client, Config, ConfigOverride } from '@/lib/types';
import { loadLegacy, plain } from './legacy-loader';

const DATES = ['2026-12-10T09:30:00', '2026-11-22T23:59:00', '2027-02-28T00:00:00', '2027-07-15T12:00:00'];

const OVERRIDES: { name: string; o: ConfigOverride }[] = [
  { name: '기본값', o: {} },
  { name: '보정 켬', o: { model: { correction: { enabled: true } } } },
  {
    name: '기준 변경',
    o: {
      rights: { '대항력임차인': 'exclude', '유치권': 'ignore', '지분매각': 'caution' },
      price: { maxAppraisalToMarket: 1.2, minMarginRatio: 0.9 },
      costs: { consultingFeeRate: 0.005, evictionCost: 5000000 },
      model: { K: 4, minAnchor: 2, sigma: 0.1 },
      loan: { dsrRatio: 0.5, rate: 0.045, years: 40, bidCapRatio: 0.7 },
    },
  },
];

/** 고객 변형 — 실거주 불가·서민실수요 미충족·보증금 부족 등 분기를 지나가게 */
const EXTRA_CLIENTS: Client[] = [
  { ...SAMPLE_CLIENTS[0], id: 'x1', residence: false },
  { ...SAMPLE_CLIENTS[2], id: 'x2', coupleIncome: 120000000 },
  { ...SAMPLE_CLIENTS[2], id: 'x3', cash: 10000000 },
  { ...SAMPLE_CLIENTS[1], id: 'x4', houseStatus: 'general', prefSido: ['경기', '인천'], prefCats: ['etc'] },
];

describe.each(DATES)('기준 시각 %s', (iso) => {
  const now = new Date(iso);
  const AW = loadLegacy(now);
  const sample = generateSample(startOfToday(now));

  it('샘플 물건·낙찰사례 생성 결과가 같다', () => {
    expect(sample.properties).toEqual(plain(AW.SAMPLE.properties));
    expect(sample.comps).toEqual(plain(AW.SAMPLE.comps));
    expect(sample.todayStr).toBe(AW.dayOffset(0));
  });

  it.each(OVERRIDES)('분석 결과가 같다 — $name', ({ o }) => {
    // 기존 cfg()와 같은 방식으로 legacy 설정을 만든다
    const legacyCfg = legacyMerge(AW, o);
    const cfg = mergeConfig(o);
    expect(plain(cfg)).toEqual(plain(legacyCfg));

    const clients: (Client | null)[] = [null, ...SAMPLE_CLIENTS, ...EXTRA_CLIENTS];
    for (const c of clients) {
      const legacyClient = c ? JSON.parse(JSON.stringify(c)) : null;
      sample.properties.forEach((p, i) => {
        const lp = AW.SAMPLE.properties[i];
        const mine = analyze(p, c, cfg, sample.comps);
        const theirs = AW.screen.analyze(lp, legacyClient, legacyCfg, AW.SAMPLE.comps);
        expect(plain(mine), `${p.id} / ${c ? c.id : '미선택'}`).toEqual(plain(theirs));
      });
    }
  });

  it('입찰가를 바꿔 계산한 대출·부대비용·확률이 같다 (상세 화면 입력)', () => {
    const cfg = CONFIG as Config;
    sample.properties.forEach((p, i) => {
      const lp = AW.SAMPLE.properties[i];
      const mkt = market(p, cfg).value;
      for (const k of [1, 1.07, 1.33, 2.1]) {
        const bid = Math.round(p.minPrice * k);
        expect(plain(costs(p, bid, cfg))).toEqual(plain(AW.est.costs(lp, bid, AW.CONFIG)));
        for (const c of [...SAMPLE_CLIENTS, ...EXTRA_CLIENTS]) {
          const lc = JSON.parse(JSON.stringify(c));
          expect(plain(limit(p, c, bid, mkt, cfg))).toEqual(plain(AW.loan.limit(lp, lc, bid, mkt, AW.CONFIG)));
        }
        if (mkt) expect(prob(bid, mkt * 0.9, cfg)).toBe(AW.est.prob(bid, mkt * 0.9, AW.CONFIG));
      }
      expect(breakEven(p, mkt, cfg)).toBe(AW.est.breakEven(lp, mkt, AW.CONFIG));
      for (const c of SAMPLE_CLIENTS) expect(maxBid(p, c, mkt, cfg)).toBe(AW.loan.maxBid(lp, JSON.parse(JSON.stringify(c)), mkt, AW.CONFIG));
    });
  });

  it('포맷터 출력이 같다', () => {
    const today = startOfToday(now);
    const vals = [null, NaN, 0, 7777, 9999, 10000, 123456789, 100000000, 2350007777, -55000000, 1e12 + 3];
    for (const v of vals) {
      expect(won(v)).toBe(AW.ui.won(v));
      expect(wonFull(v)).toBe(AW.ui.wonFull(v));
      expect(pct(v)).toBe(AW.ui.pct(v));
      expect(pct(v, 0)).toBe(AW.ui.pct(v, 0));
    }
    for (const p of sample.properties) {
      expect(dday(p.saleDate, today)).toBe(AW.ui.dday(p.saleDate));
      expect(dateLabel(p.saleDate)).toBe(AW.ui.dateLabel(p.saleDate));
      for (const t of p.trades) expect(dday(t.date, today)).toBe(AW.ui.dday(t.date));
    }
  });
});

/* legacy js/app.js의 cfg()를 그대로 재현 (store 대신 인자로 받은 덮어쓰기 값 사용) */
function legacyMerge(AW: ReturnType<typeof loadLegacy>, o: ConfigOverride) {
  const clone = (x: unknown) => JSON.parse(JSON.stringify(x, (k, v) => (v === Infinity ? 'Infinity' : v)),
    (k, v) => (v === 'Infinity' ? Infinity : v));
  const base = clone(AW.CONFIG);
  const ov = JSON.parse(JSON.stringify(o));
  if (ov.rights) Object.assign(base.rights, ov.rights);
  if (ov.price) Object.assign(base.price, ov.price);
  if (ov.costs) Object.assign(base.costs, ov.costs);
  if (ov.loan) Object.assign(base.loan, ov.loan);
  if (ov.model) {
    const { correction, ...rest } = ov.model;
    Object.assign(base.model, rest);
    if (correction) Object.assign(base.model.correction, correction);
  }
  return base;
}
