/* =========================================================
   loan.ts — 경락잔금대출 한도 · 고객 최대 입찰가
   근거: auction-quick-brief / references/loan-rules-20260815.md
   한도 = min( 기준가×LTV − 방공제, 낙찰가×80%, 시가구간 캡, DSR 한도 )
   (기존 js/engine/loan.js와 로직 동일)
   ========================================================= */
import { won } from '../format';
import type { Client, Config, HouseStatus, LoanResult, LoanRow, Property } from '../types';
import { costs } from './estimate';

export function isRegulated(p: Property, cfg: Config): boolean {
  const list = cfg.loan.regulated[p.sido];
  if (!list) return false;
  return list.includes('*') || list.some((g) => p.gu === g || p.gu.startsWith(g));
}

export function roomDeduction(p: Property, cfg: Config): number {
  const t = cfg.loan.roomDeduction;
  if (p.gu.startsWith('평택')) return t['평택'];
  return t[p.sido] != null ? t[p.sido] : t['기타'];
}

/** 원리금균등 상환 시 '대출 1원당 연 상환액' */
function annualPayPerWon(cfg: Config): number {
  const r = (cfg.loan.rate + cfg.loan.stressRate) / 12, n = cfg.loan.years * 12;
  return 12 * r / (1 - Math.pow(1 + r, -n));
}

/** 대출 한도 — bid: 낙찰(입찰)가, mkt: 시세(아파트 KB일반가 대용) */
export function limit(p: Property, client: Client, bid: number, mkt: number | null, cfg: Config): LoanResult {
  const L = cfg.loan;
  if (p.cat !== 'apt' && p.cat !== 'villa') {
    return { manual: true, value: client.nonHousingLoan || 0, binding: '비주택 — 고객 정보의 수동 입력값', rows: [] };
  }
  if (client.residence === false) {
    return { manual: true, value: 0, binding: '실거주 불가 — 6개월 내 전입 조건 미충족으로 경락잔금대출 불가', rows: [] };
  }
  const regulated = isRegulated(p, cfg);
  const basis = p.cat === 'apt' ? (mkt || p.appraisal) : p.appraisal;
  const basisLabel = p.cat === 'apt' ? 'KB일반가(시세 대용)' : '감정가';

  let status: HouseStatus = client.houseStatus, statusNote = '';
  if (status === 'lowIncome' && (basis > L.lowIncomeMaxPrice || client.coupleIncome > L.lowIncomeMaxIncome)) {
    status = 'general'; statusNote = '서민실수요 요건 미충족 → 일반 적용';
  }
  const ltv = L.ltv[regulated ? 'regulated' : 'nonRegulated'][status];
  const ded = roomDeduction(p, cfg);

  const rows: LoanRow[] = [];
  const a = basis * ltv - ded;
  rows.push({ key: 'ltv', label: `${basisLabel} × LTV ${Math.round(ltv * 100)}% − 방공제 ${won(ded)}`, value: a });

  const noBidCap = regulated && client.houseStatus === 'oneHouse';
  if (!noBidCap) rows.push({ key: 'bid', label: `낙찰가 × ${Math.round(L.bidCapRatio * 100)}%`, value: bid * L.bidCapRatio });

  const capRow = L.priceCaps.find((x) => basis <= x.upTo)!;
  rows.push({ key: 'cap', label: `시가구간 캡 (${basis <= 1500000000 ? '15억 이하' : basis <= 2500000000 ? '15~25억' : '25억 초과'})`, value: capRow.cap });

  const dsrRoom = client.income * L.dsrRatio - (client.annualDebtPay || 0);
  const dsr = Math.max(0, dsrRoom / annualPayPerWon(cfg));
  rows.push({ key: 'dsr', label: `DSR ${Math.round(L.dsrRatio * 100)}% (금리 ${((L.rate + L.stressRate) * 100).toFixed(1)}%·${L.years}년)`, value: dsr });

  const minRow = rows.reduce((m, r) => (r.value < m.value ? r : m), rows[0]);
  const value = Math.max(0, Math.floor(minRow.value / 1000000) * 1000000);
  return { manual: false, value, binding: minRow.label, bindingKey: minRow.key, rows, regulated, ltv, status, statusNote, basis };
}

/** 필요 현금 = 입찰가 + 부대비용 − 대출 */
export function cashNeed(p: Property, client: Client, bid: number, mkt: number | null, cfg: Config): number {
  const c = costs(p, bid, cfg).total;
  const ln = limit(p, client, bid, mkt, cfg).value;
  return bid + c - ln;
}

/** 고객이 낼 수 있는 최대 입찰가 (이분 탐색) */
export function maxBid(p: Property, client: Client, mkt: number | null, cfg: Config): number | null {
  const deposit = p.minPrice * 0.1;
  if (client.cash < deposit) return null;
  let lo = p.minPrice, hi = Math.max(p.appraisal, mkt || 0) * 1.3;
  if (cashNeed(p, client, lo, mkt, cfg) > client.cash) return null;
  for (let i = 0; i < 50; i++) {
    const mid = (lo + hi) / 2;
    if (cashNeed(p, client, mid, mkt, cfg) <= client.cash) lo = mid; else hi = mid;
  }
  return Math.floor(lo / 10000) * 10000;
}
