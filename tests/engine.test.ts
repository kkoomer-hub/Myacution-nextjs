/* =========================================================
   engine.test.ts — 기존 검증값·손계산 대조
   ========================================================= */
import { describe, expect, it } from 'vitest';
import { CONFIG } from '@/lib/config';
import { generateSample } from '@/lib/data/properties';
import { costs, daysBefore, market, median } from '@/lib/engine/estimate';
import { limit } from '@/lib/engine/loan';
import { analyze } from '@/lib/engine/screen';
import type { Client, EstimateOk } from '@/lib/types';

const today = new Date(2026, 11, 10);
const sample = generateSample(today);
const find = (complex: string) => sample.properties.find((p) => p.complex === complex)!;
const all = sample.properties.map((p) => analyze(p, null, CONFIG, sample.comps));

describe('기존 검증값', () => {
  it('고객 미선택: 통과 3 · 주의 3 · 확인필요 3 · 배제 6', () => {
    const count = (v: string) => all.filter((a) => a.verdict === v).length;
    expect([count('pass'), count('caution'), count('check'), count('exclude')]).toEqual([3, 3, 3, 6]);
  });

  it('샘플 15건, 매각기일은 오늘 이후', () => {
    expect(sample.properties).toHaveLength(15);
    for (const p of sample.properties) expect(daysBefore(sample.todayStr, p.saleDate)).toBeGreaterThan(0);
  });
});

describe('손계산 대조 — 대치한빛', () => {
  const p = find('대치한빛');
  const a = all.find((x) => x.p.id === p.id)!;

  it('시세 = 창 안 실거래 중앙값', () => {
    const m = market(p, CONFIG);
    const inWin = p.trades.filter((t) => { const d = daysBefore(t.date, p.saleDate); return d >= 0 && d <= m.windowDays!; });
    expect(m.value).toBe(median(inWin.map((t) => t.price)));
    expect(inWin.length).toBe(m.n);
  });

  it('입찰가 끝자리는 7,777원', () => {
    const est = a.est as EstimateOk;
    expect(est.ok).toBe(true);
    for (const pl of est.plans) expect(pl.bid % 10000).toBe(7777);
    expect(est.plans[0].bid).toBe(Math.floor(Math.max(est.pred, p.minPrice) / 10000) * 10000 + 7777);
  });

  it('수익성 한계선: 한계선 + 부대비용 ≈ 시세', () => {
    const be = a.breakEven!;
    const total = be + costs(p, be, CONFIG).total;
    expect(Math.abs(total - a.mkt.value!)).toBeLessThan(10000 * 1.05);
  });

  it('반포새솔(시세 25억 초과)은 시가구간 캡 2억', () => {
    const b = find('반포새솔');
    const mkt = market(b, CONFIG).value!;
    expect(mkt).toBeGreaterThan(2500000000);
    const c: Client = { id: 't', name: 't', houseStatus: 'first', income: 1e10, coupleIncome: 1e10, cash: 1e10,
      annualDebtPay: 0, prefSido: ['서울'], prefCats: ['apt'], residence: true, nonHousingLoan: 0, note: '' };
    const ln = limit(b, c, 3000000000, mkt, CONFIG);
    expect(ln.manual).toBe(false);
    if (!ln.manual) {
      expect(ln.rows.find((r) => r.key === 'cap')!.value).toBe(200000000);
      expect(ln.bindingKey).toBe('cap');
      expect(ln.value).toBe(200000000);
    }
  });
});

describe('손계산 대조 — 상계초록', () => {
  const p = find('상계초록');

  it('낙찰가 80% 행이 적용되는 경우', () => {
    const mkt = market(p, CONFIG).value!;
    const c: Client = { id: 't', name: 't', houseStatus: 'first', income: 1e10, coupleIncome: 1e10, cash: 1e10,
      annualDebtPay: 0, prefSido: ['서울'], prefCats: ['apt'], residence: true, nonHousingLoan: 0, note: '' };
    const bid = 400000000; // 시세×70% − 방공제보다 낙찰가×80%가 작아지는 입찰가
    const ln = limit(p, c, bid, mkt, CONFIG);
    if (ln.manual) throw new Error('주택이어야 함');
    expect(ln.rows.find((r) => r.key === 'bid')!.value).toBe(bid * 0.8);
    expect(ln.bindingKey).toBe('bid');
    expect(ln.value).toBe(Math.floor((bid * 0.8) / 1e6) * 1e6);
  });

  it('주택 취득세 구간: 6억 이하 1.1%', () => {
    const c = costs(p, 500000000, CONFIG);
    expect(c.items[0]).toEqual({ label: '취득세 (1.1%)', value: 5500000 });
    expect(c.total).toBe(5500000 + 5000000 + 1000000 + 3000000 + 800000);
  });
});
