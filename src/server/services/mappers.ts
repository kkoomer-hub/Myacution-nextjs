/* =========================================================
   mappers.ts — DB 줄을 화면·판정 엔진이 쓰는 모양으로 바꾼다
   모르는 값은 통과가 되지 않도록 '확인필요' 사유로 넣는다.
   ========================================================= */
import type { Cat, Client, Comp, HouseStatus, Property, SpecStatus, Trade } from '@/lib/types';
import type { ClientRow } from '../repositories/clients';
import type { SaleResultRow, TradeRow } from '../repositories/market';
import type { PropertyRow, ReviewRow } from '../repositories/properties';

const num = (v: unknown): number | null => (v == null || v === '' ? null : Number(v));

/** 단지명 비교용: 공백과 '아파트'를 뺀다 */
export const normComplex = (s: string | null | undefined): string =>
  (s || '').replace(/\s+/g, '').replace(/아파트$/, '');

export const tradeGroupKey = (sido: string, gu: string, dong: string | null) => `${sido}|${gu}|${dong || ''}`;

/** 실거래를 지역별로 묶어 둔다 (해제된 거래는 뺀다) */
export function indexTrades(rows: TradeRow[]): Map<string, TradeRow[]> {
  const m = new Map<string, TradeRow[]>();
  rows.forEach((t) => {
    if (t.canceled) return;
    const k = tradeGroupKey(t.sido, t.gu, t.dong);
    if (!m.has(k)) m.set(k, []);
    m.get(k)!.push(t);
  });
  return m;
}

/**
 * 이 물건과 같은 단지·같은 평형의 실거래: 같은 법정동에서 지번이 같거나 단지명이 같은 거래. 면적 차이 1㎡ 이내.
 * (마이옥션과 국토부의 단지명 표기가 달라도 지번으로, 지번이 달라도 단지명으로 잡힌다)
 */
export function tradesFor(p: PropertyRow, index: Map<string, TradeRow[]>): Trade[] {
  const area = num(p.area_m2);
  if (area == null) return [];
  const list = index.get(tradeGroupKey(p.sido, p.gu, p.dong)) || [];
  const name = normComplex(p.complex);
  return list
    .filter((t) => t.cat === p.cat && Math.abs(Number(t.area_m2) - area) <= 1
      && ((!!p.jibun && p.jibun === t.jibun) || (!!name && name === normComplex(t.complex))))
    .map((t) => ({ date: t.trade_date, price: Number(t.price), floor: num(t.floor) ?? 0 }))
    .sort((a, b) => b.date.localeCompare(a.date));
}

export function toProperty(row: PropertyRow, review: ReviewRow | undefined, trades: Trade[], todayStr: string): Property {
  const stage = num(row.stage) ?? 0;
  const spec = (review?.spec_status || 'unchecked') as SpecStatus;
  const marketManual = num(review?.market_manual);

  const checks: string[] = [];
  if (spec === 'unchecked') checks.push('매각물건명세서 미확인');
  if (spec === 'not_open') checks.push('매각물건명세서 공개 전');
  if (spec === 'issue') checks.push(`명세서 확인 사항: ${review?.spec_comment || '내용 미입력'}`);
  if (!row.sale_date) checks.push('매각기일 미정');
  (row.parse_notes || []).forEach((n) => checks.push(`판독 불확실: ${n}`));

  const missing: string[] = [];
  if ((row.cat === 'apt' || row.cat === 'villa') && review?.households == null) missing.push('세대수');
  if (review?.unpaid_fee == null) missing.push('미납 관리비');
  if (!review?.eviction) missing.push('명도 난이도');

  const rights = row.rights || [];
  return {
    id: row.id, caseNo: row.case_no, court: row.court, cat: row.cat as Cat, kind: row.kind,
    sido: row.sido, gu: row.gu, dong: row.dong || '', complex: row.complex || row.address, address: row.address,
    areaM2: num(row.area_m2) ?? 0, floor: num(row.floor) ?? 0,
    appraisal: Number(row.appraisal), minPrice: Number(row.min_price), stage,
    dropRate: num(row.drop_rate) ?? 0.8, saleDate: row.sale_date || todayStr,
    status: stage === 0 ? '신건' : `유찰 ${stage}회`,
    rights, checks,
    households: num(review?.households) ?? 0, trades, marketManual,
    malso: row.malso || '미입력', unpaidFee: num(review?.unpaid_fee) ?? 0,
    eviction: review?.eviction || '보통', resale: !!row.resale,
    itemNo: row.item_no, jibun: row.jibun || '', dbStatus: row.status,
    sourceUrl: row.source_url && /^https:\/\//.test(row.source_url) ? row.source_url : null,
    lat: num(row.lat), lng: num(row.lng),
    tradesUnknown: trades.length === 0 && !marketManual,
    ...(rights.includes('대항력임차인') ? {
      tenantInfo: {
        tenants: (review?.tenants || []).map((t) => ({
          name: t.name || '', moveIn: t.moveIn || null, fixedDate: t.fixedDate || null,
          noFixedDate: !!t.noFixedDate, deposit: num(t.deposit), claimed: t.claimed ?? null,
        })),
        claimDeadline: review?.claim_deadline || null,
        seniorClaims: num(review?.senior_claims),
      },
    } : {}),
    specStatus: spec, specComment: review?.spec_comment || '',
    missing, reviewVersion: review?.version ?? 0,
  };
}

export function toComp(r: SaleResultRow): Comp {
  return {
    cat: r.cat as Cat, gu: r.gu, stage: Number(r.stage), date: r.sale_date,
    am: num(r.appraisal_to_market), rate: Number(r.sale_price) / Number(r.appraisal),
    dong: r.dong || '', complex: r.complex || '',
    caseNo: r.item_no > 1 ? `${r.case_no}(${r.item_no})` : r.case_no,
  };
}

export function toClient(r: ClientRow, phone: string, email: string): Client {
  return {
    id: r.id, name: r.name, houseStatus: r.house_status as HouseStatus,
    income: Number(r.income), coupleIncome: Number(r.couple_income), cash: Number(r.cash),
    annualDebtPay: Number(r.annual_debt_pay), nonHousingLoan: Number(r.non_housing_loan),
    prefSido: r.pref_sido || [], prefCats: (r.pref_cats || []) as Cat[], residence: !!r.residence,
    note: r.note || '', phone, email, consentAt: r.consent_at, version: r.version,
  };
}
