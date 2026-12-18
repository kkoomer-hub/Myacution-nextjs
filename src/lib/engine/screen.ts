/* =========================================================
   screen.ts — 3단 게이트(권리·가격·자금) 판정 + 점수
   근거: auction-screen 스킬 + 인터뷰에서 정한 배제 기준
   판정: pass(통과) / caution(주의) / check(확인필요) / exclude(배제)
   (기존 js/engine/screen.js와 로직 동일)
   ========================================================= */
import { won } from '../format';
import type {
  Analysis, Client, Comp, Config, EstimateResult, Gate, MarketResult, Property, Score, TenantResult, Verdict,
} from '../types';
import { breakEven, costs, estimate, market } from './estimate';
import { cashNeed, limit, maxBid } from './loan';
import { TENANT_RIGHT, tenantCheck } from './tenant';

export const VERDICT: Record<Verdict, { label: string; rank: number }> = {
  pass: { label: '통과', rank: 0 },
  caution: { label: '주의', rank: 1 },
  check: { label: '확인필요', rank: 2 },
  exclude: { label: '배제', rank: 3 },
};

function gateRights(p: Property, cfg: Config, bid: number): { gate: Gate; tenant?: TenantResult } {
  const out: Gate = { name: '권리', verdict: 'pass', reasons: [], cautions: [], checks: [...(p.checks || [])] };
  let tenant: TenantResult | undefined;
  p.rights.forEach((code) => {
    const cls = cfg.rights[code] || 'caution';
    // 대항력 임차인: 임차인 정보가 있는 실제 물건은 배당을 계산해 판정한다 (설정이 '주의'일 때)
    if (code === TENANT_RIGHT && cls === 'caution' && p.tenantInfo) {
      tenant = tenantCheck(p.tenantInfo, bid);
      if (tenant.status === 'exclude') out.reasons.push(`${code} — 보증금 ${won(tenant.assumed)} 인수 예상 (낙찰가 ${won(bid)} 기준)`);
      else if (tenant.status === 'check') out.checks.push(`${code} — ${tenant.missing.join(', ')} 미확인`);
      else out.notes = [...(out.notes || []), `${code} — 낙찰가 ${won(bid)} 기준 보증금 전액 배당 예상`];
      return;
    }
    if (cls === 'exclude') out.reasons.push(`${code} — 즉시 배제 항목`);
    else if (cls === 'caution') out.cautions.push(code);
  });
  if (out.reasons.length) out.verdict = 'exclude';
  else if (out.checks.length) out.verdict = 'check';
  else if (out.cautions.length) out.verdict = 'caution';
  return { gate: out, tenant };
}

function gatePrice(p: Property, mkt: MarketResult, est: EstimateResult, totalCost: number, cfg: Config): Gate {
  const out: Gate = { name: '가격', verdict: 'pass', reasons: [], cautions: [], checks: [] };
  if (!mkt.value && p.tradesUnknown) {
    // 실제 물건: 실거래를 아직 연결하지 못한 것은 '0건'이 아니라 '모름'이다
    out.verdict = 'check';
    out.checks.push('시세 미확인 — 연결된 실거래가 없음 (실거래를 올리거나 시세를 직접 입력)');
    return out;
  }
  if (!mkt.value) {
    out.verdict = 'exclude';
    out.reasons.push('시세 검증 불가 — 최근 12개월 동일단지·동일평형 실거래 0건');
    return out;
  }
  if (mkt.source === '수동입력') out.cautions.push('시세는 수동 입력값 (실거래 검증 아님)');
  if (mkt.widened) out.cautions.push(`실거래가 부족해 시세 산정 기간을 ${Math.round(mkt.windowDays! / 30)}개월로 넓힘`);
  const am = p.appraisal / mkt.value;
  if (am > cfg.price.maxAppraisalToMarket) {
    out.reasons.push(`감정가 과대 — 감정가÷시세 ${(am * 100).toFixed(1)}% > ${Math.round(cfg.price.maxAppraisalToMarket * 100)}%`);
  }
  if (!est.ok) {
    out.checks.push(`예상 낙찰가 산정 불가 — ${est.reason}`);
  } else {
    const bid = est.plans[0].bid;
    if (bid + totalCost >= mkt.value * cfg.price.minMarginRatio) {
      out.reasons.push(`수익 없음 — 예상낙찰가+부대비용이 시세의 ${Math.round(((bid + totalCost) / mkt.value) * 100)}%`);
    }
  }
  if (out.reasons.length) out.verdict = 'exclude';
  else if (out.checks.length) out.verdict = 'check';
  else if (out.cautions.length) out.verdict = 'caution';
  return out;
}

function gateFunds(p: Property, client: Client | null, bid: number, mkt: MarketResult, cfg: Config): Gate {
  const out: Gate = { name: '자금', verdict: 'pass', reasons: [], cautions: [], checks: [], skipped: false };
  if (!client) { out.skipped = true; out.verdict = 'pass'; out.reasons = []; return out; }
  const deposit = p.minPrice * 0.1;
  const ln = limit(p, client, bid, mkt.value, cfg);
  const need = cashNeed(p, client, bid, mkt.value, cfg);
  out.loan = ln; out.need = need; out.deposit = deposit;
  if (client.cash < deposit) out.reasons.push(`입찰보증금 부족 — 최저가 10% ${won(deposit)} > 가용현금 ${won(client.cash)}`);
  if (need > client.cash) out.reasons.push(`예산 초과 — 필요 현금 ${won(need)} > 가용현금 ${won(client.cash)}`);
  if (ln.manual) out.cautions.push('비주택 대출은 수동 입력값 — 대출상담사 확인 필요');
  if (ln.statusNote) out.cautions.push(ln.statusNote);
  if (!client.prefSido.includes(p.sido)) out.cautions.push(`선호 지역(${client.prefSido.join('·')}) 밖`);
  if (!client.prefCats.includes(p.cat)) out.cautions.push('선호 용도 밖');
  if (out.reasons.length) out.verdict = 'exclude';
  else if (out.cautions.length) out.verdict = 'caution';
  return out;
}

function score(p: Property, mkt: MarketResult, bid: number, totalCost: number, gates: Gate[]): Score {
  const mv = mkt.value!;
  const merit = Math.max(0, (mv - (bid + totalCost)) / mv);
  const meritPts = Math.min(1, merit / 0.2) * 40;
  let liqPts: number;
  if (p.households > 0) liqPts = Math.min(1, (mkt.n12 / p.households) / 0.06) * 40;
  else liqPts = 12; // 상가·토지는 회전율 데이터 없음 → 보수적 기본값
  let risk = 20;
  if (p.eviction === '어려움') risk -= 8;
  if ((p.unpaidFee || 0) >= 2000000) risk -= 5;
  if (p.resale) risk -= 6;
  risk -= gates[0].cautions.length * 4;
  risk = Math.max(0, risk);
  return { total: Math.round(meritPts + liqPts + risk), merit, meritPts: Math.round(meritPts), liqPts: Math.round(liqPts), riskPts: risk };
}

/** 물건 1건을 끝까지 분석 */
const worstOf = (gates: Gate[]): Verdict =>
  gates.reduce<Verdict>((w, g) => (VERDICT[g.verdict].rank > VERDICT[w].rank ? g.verdict : w), 'pass');

/**
 * 이미 판정한 물건을 다른 고객 기준으로 다시 판정한다 (analyze(p, client).verdict와 같다).
 * 권리·가격 게이트는 고객과 무관하므로 그대로 두고 자금 게이트만 다시 본다. 고객이 많을 때 빠르다.
 */
export function verdictForClient(p: Property, a: Pick<Analysis, 'bid' | 'mkt' | 'gates'>, client: Client | null, cfg: Config): Verdict {
  return worstOf([a.gates[0], a.gates[1], gateFunds(p, client, a.bid, a.mkt, cfg)]);
}

export function analyze(p: Property, client: Client | null, cfg: Config, comps: Comp[]): Analysis {
  const mkt = market(p, cfg);
  const est = estimate(p, comps, mkt.value, cfg);
  const bid = est.ok ? est.plans[0].bid : p.minPrice;
  const cost = costs(p, bid, cfg);
  const { gate: g1, tenant } = gateRights(p, cfg, bid);
  const g2 = gatePrice(p, mkt, est, cost.total, cfg);
  const g3 = gateFunds(p, client, bid, mkt, cfg);
  const gates: [Gate, Gate, Gate] = [g1, g2, g3];
  const worst = worstOf(gates);
  const sc = (worst === 'pass' || worst === 'caution') && mkt.value ? score(p, mkt, bid, cost.total, gates) : null;
  const mb = client ? maxBid(p, client, mkt.value, cfg) : null;
  return {
    p, mkt, est, bid, cost, gates, verdict: worst, score: sc, maxBid: mb,
    am: mkt.value ? p.appraisal / mkt.value : null,
    discount: mkt.value && est.ok ? 1 - est.plans[0].bid / mkt.value : null,
    breakEven: breakEven(p, mkt.value, cfg),
    ...(tenant ? { tenant } : {}),
  };
}
