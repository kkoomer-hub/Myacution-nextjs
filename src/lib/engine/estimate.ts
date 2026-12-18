/* =========================================================
   estimate.ts — 시세 · 부대비용 · 예상 낙찰가 3안 (모델 v3)
   근거: auction-estimate 스킬 / references/model-v3.md
   화면 코드와 분리된 순수 함수만 둔다. (기존 js/engine/estimate.js와 로직 동일)
   ========================================================= */
import type { Comp, Config, CostResult, EstimateResult, MarketResult, Plan, Property } from '../types';

const DAY = 86400000;
const toDate = (s: string) => new Date(s + 'T00:00:00');
/** a가 b보다 며칠 앞서는가 */
export const daysBefore = (a: string, b: string): number => (toDate(b).getTime() - toDate(a).getTime()) / DAY;
const mean = (a: number[]) => a.reduce((s, v) => s + v, 0) / a.length;
export const median = (a: number[]): number => {
  const s = [...a].sort((x, y) => x - y), m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

/** 표준정규 누적분포 Φ */
export function phi(z: number): number {
  const t = 1 / (1 + 0.2316419 * Math.abs(z));
  const d = 0.3989423 * Math.exp(-z * z / 2);
  const p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));
  return z > 0 ? 1 - p : p;
}

/** 끝자리 7,777원: 만원 미만을 버리고 7,777을 얹는다 */
export function tail(v: number, cfg: Config): number {
  return Math.floor(v / 10000) * 10000 + cfg.model.tailWon;
}

/* ---------- 시세 ----------
   매각기일 기준 3개월(2건 이상) → 6개월 → 12개월 동일단지·동일평형 실거래 중앙값 */
export function market(p: Property, cfg: Config): MarketResult {
  const ref = p.saleDate;
  const within = (n: number) => p.trades.filter((t) => { const d = daysBefore(t.date, ref); return d >= 0 && d <= n; });
  const n12 = within(365).length;
  const wins = cfg.price.tradeWindowsDays;
  for (let i = 0; i < wins.length; i++) {
    const tr = within(wins[i]);
    const need = i === wins.length - 1 ? 1 : 2;
    if (tr.length >= need) {
      return {
        value: median(tr.map((t) => t.price)), source: '실거래', windowDays: wins[i], n: tr.length, n12,
        widened: i > 0,
      };
    }
  }
  if (p.marketManual) return { value: p.marketManual, source: '수동입력', windowDays: null, n: 0, n12: 0 };
  return { value: null, source: '없음', windowDays: null, n: 0, n12: 0 };
}

/* ---------- 부대비용 ---------- */
export function costs(p: Property, bid: number, cfg: Config): CostResult {
  const c = cfg.costs;
  const housing = p.cat === 'apt' || p.cat === 'villa';
  let taxRate = c.acqTaxNonHousing;
  if (housing) taxRate = c.acqTaxHousing.find((x) => bid <= x.upTo)!.rate;
  const items = [
    { label: `취득세 (${(taxRate * 100).toFixed(1)}%)`, value: Math.round(bid * taxRate) },
    { label: `컨설팅 수수료 (${(c.consultingFeeRate * 100).toFixed(1)}%)`, value: Math.round(bid * c.consultingFeeRate) },
    { label: `법무비 등 (${(c.legalFeeRate * 100).toFixed(1)}%)`, value: Math.round(bid * c.legalFeeRate) },
    { label: '명도비', value: c.evictionCost },
    { label: '미납관리비', value: p.unpaidFee || 0 },
  ];
  return { items, total: items.reduce((s, x) => s + x.value, 0) };
}

/** 수익성 한계선: 입찰가 + 부대비용 = 시세 가 되는 입찰가 */
export function breakEven(p: Property, mkt: number | null, cfg: Config): number | null {
  if (!mkt) return null;
  let L = mkt;
  for (let i = 0; i < 30; i++) L = mkt - costs(p, L, cfg).total;
  return Math.floor(L / 10000) * 10000;
}

export function prob(bid: number, pred: number, cfg: Config): number {
  const z = (bid - pred) / (pred * cfg.model.sigma);
  return Math.min(cfg.model.probCap, phi(z));
}

/* ---------- 예상 낙찰가 (축소추정 + 보정 + 3안) ---------- */
export function estimate(p: Property, comps: Comp[], mkt: number | null, cfg: Config): EstimateResult {
  const m = cfg.model;
  const prior = comps.filter((c) => c.cat === p.cat && daysBefore(c.date, p.saleDate) > 0);
  const anchor = prior.filter((c) => c.gu === p.gu && c.stage === p.stage && daysBefore(c.date, p.saleDate) <= 365);
  const path = [`동일구·동일단계 ${anchor.length}`];
  if (anchor.length < m.minAnchor) {
    return { ok: false, reason: `앵커 표본 부족 (동일구·동일단계 ${anchor.length}건 < ${m.minAnchor}건)`, path };
  }

  let r = mean(anchor.map((c) => c.rate));
  const anchorRate = r;
  const steps: { label: string; f: (c: Comp) => boolean }[] = [
    { label: '법정동 3개월', f: (c) => c.dong === p.dong && daysBefore(c.date, p.saleDate) <= 92 },
    { label: '단지 6개월', f: (c) => c.complex === p.complex && daysBefore(c.date, p.saleDate) <= 183 },
  ];
  steps.forEach((s) => {
    const sub = anchor.filter(s.f);
    path.push(`${s.label} ${sub.length}`);
    if (sub.length) r = (sub.length * mean(sub.map((c) => c.rate)) + m.K * r) / (sub.length + m.K);
  });

  const pred1 = p.appraisal * r;
  const am = mkt ? p.appraisal / mkt : null;
  let pred = pred1, corr: number | null = null;
  if (m.correction.enabled && am) {
    const e = m.correction.a + m.correction.b * am;
    if (Math.abs(e) < 0.5) { pred = pred1 / (1 + e); corr = e; }
  }

  // 균형안: 감정가÷시세가 비슷한 사례의 중심 낙찰가율
  let balanced: number, balNote: string;
  const sim = am ? anchor.filter((c) => c.am != null && Math.abs(c.am - am) <= m.similarAmBand) : [];
  if (sim.length >= 2) {
    balanced = p.appraisal * median(sim.map((c) => c.rate));
    balNote = `감정가÷시세 유사사례 ${sim.length}건 중앙값`;
  } else {
    balanced = pred * (1 + m.sigma / 2);
    balNote = '유사사례 부족 — 점추정 +½σ 로 대체';
  }
  balanced = Math.max(balanced, pred);
  const aggressive = Math.max(balanced, pred * (1 + m.sigma));

  const clampMin = (v: number) => Math.max(v, p.minPrice);
  const base: Pick<Plan, 'key' | 'label' | 'note' | 'raw'>[] = [
    { key: 'stable', label: '안정 투자', note: '모델 점추정', raw: pred },
    { key: 'balanced', label: '경쟁 균형', note: balNote, raw: balanced },
    { key: 'aggressive', label: '낙찰 우위', note: '68% 구간 상단 (+1σ)', raw: aggressive },
  ];
  const plans: Plan[] = base.map((x) => {
    const clamped = x.raw < p.minPrice;
    const bid = tail(clampMin(x.raw), cfg);
    return { ...x, bid, clamped, prob: prob(bid, pred, cfg) };
  });

  return {
    ok: true, pred, pred1, r, anchorRate, corr, path, am,
    interval: [pred * (1 - m.sigma), pred * (1 + m.sigma)],
    plans, sample: anchor.length,
  };
}
