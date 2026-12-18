/* =========================================================
   dev-seed.ts — 메모리 저장소에 넣는 샘플 (가상 물건 15건, 가상 고객 3명)
   DB_DRIVER=memory 일 때만 쓴다. Supabase에는 아무것도 넣지 않는다.
   로그인: dev@local.test / DEV_PASSWORD (기본 dev-password-1234)
   ========================================================= */
import { randomUUID } from 'node:crypto';
import { SAMPLE_CLIENTS } from '@/lib/data/clients';
import { PROPERTY_GEO } from '@/lib/data/geo';
import { generateSample } from '@/lib/data/properties';
import { toDate } from '@/lib/format';
import { hashPassword } from '../auth/password';
import { nowIso, todayKst } from '../time';
import type { Driver } from './types';

export async function seedMemory(d: Driver): Promise<void> {
  const now = nowIso();
  const sample = generateSample(toDate(todayKst()));

  await d.insert('users', [{
    id: randomUUID(), email: 'dev@local.test', name: '개발용 계정',
    password_hash: await hashPassword(process.env.DEV_PASSWORD || 'dev-password-1234'),
    failed_count: 0, locked_until: null, created_at: now,
  }]);

  const trades: Record<string, unknown>[] = [];
  for (const p of sample.properties) {
    const id = randomUUID();
    const geo = PROPERTY_GEO[p.id];
    await d.insert('properties', [{
      id, court: p.court, case_no: p.caseNo, item_no: 1, source: 'manual', source_item_id: null, source_url: null,
      cat: p.cat, kind: p.kind, sido: p.sido, gu: p.gu, dong: p.dong, jibun: null, complex: p.complex, address: p.address,
      area_m2: p.areaM2, floor: p.floor, lat: geo?.lat ?? null, lng: geo?.lng ?? null,
      appraisal: p.appraisal, min_price: p.minPrice, stage: p.stage, drop_rate: p.dropRate, sale_date: p.saleDate,
      status: 'active', rights: p.rights, malso: p.malso, resale: p.resale, parse_notes: [],
      first_seen_at: now, last_seen_at: now, updated_at: now,
    }]);
    await d.insert('property_reviews', [{
      property_id: id, review_status: 'new', overrides: {},
      market_manual: p.marketManual, households: p.households || null, unpaid_fee: p.unpaidFee, eviction: p.eviction,
      spec_status: p.checks.length ? 'issue' : 'clean', spec_comment: p.checks.join(' / ') || null, court_checked_at: null,
      tenants: [], claim_deadline: null, senior_claims: null,
      favorite: false, memo: '', checklist: {}, version: 1, updated_at: now,
    }]);
    p.trades.forEach((t, i) => trades.push({
      trade_key: `sample|${p.id}|${i}`, cat: p.cat, sido: p.sido, gu: p.gu, lawd_cd: null, dong: p.dong, jibun: null,
      complex: p.complex, area_m2: p.areaM2, floor: t.floor, trade_date: t.date, price: t.price, canceled: false,
    }));
  }
  await d.insert('market_trades', trades);

  await d.insert('sale_results', sample.comps.map((c, i) => ({
    id: randomUUID(), court: '샘플법원', case_no: c.caseNo, item_no: i + 1,
    cat: c.cat, gu: c.gu, dong: c.dong, complex: c.complex, stage: c.stage, sale_date: c.date,
    appraisal: 1000000000, sale_price: Math.round(1000000000 * c.rate), appraisal_to_market: c.am,
    bidder_count: null, source: 'sample',
  })));

  await d.insert('clients', SAMPLE_CLIENTS.map((c) => ({
    id: randomUUID(), name: c.name, phone_enc: null, email_enc: null,
    house_status: c.houseStatus, income: c.income, couple_income: c.coupleIncome, cash: c.cash,
    annual_debt_pay: c.annualDebtPay, non_housing_loan: c.nonHousingLoan, residence: c.residence,
    pref_sido: c.prefSido, pref_gu: [], pref_cats: c.prefCats, area_min: null, area_max: null, price_max: null,
    status: 'active', consent_at: null, note: c.note, version: 1, created_at: now, updated_at: now,
  })));
}
