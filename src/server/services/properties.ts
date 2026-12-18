import 'server-only';
/* =========================================================
   services/properties.ts — 물건 등록·수정·삭제, 관심·메모
   직접 등록과 파일 올리기가 같은 검증(propertyInput)을 거친다.
   ========================================================= */
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import * as propsRepo from '../repositories/properties';
import type { PropertyRow, ReviewRow } from '../repositories/properties';
import { nowIso } from '../time';
import { CONFLICT, UserError } from './errors';

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, '날짜는 YYYY-MM-DD 형식이어야 합니다.');
const won = z.number().int().min(0).max(1e13);

const tenantSchema = z.object({
  name: z.string().trim().max(30),
  moveIn: date.nullable(),
  fixedDate: date.nullable(),
  noFixedDate: z.boolean(),
  deposit: won.nullable(),
  claimed: z.boolean().nullable(),
});

export const propertyInput = z.object({
  court: z.string().trim().min(1, '법원을 입력하세요.').max(50),
  caseNo: z.string().trim().min(1, '사건번호를 입력하세요.').max(30),
  itemNo: z.number().int().min(1).max(999),
  cat: z.enum(['apt', 'villa', 'shop', 'etc']),
  kind: z.string().trim().min(1, '종류를 입력하세요.').max(30),
  sido: z.string().trim().min(1, '시도를 입력하세요.').max(10),
  gu: z.string().trim().min(1, '시군구를 입력하세요.').max(30),
  dong: z.string().trim().max(30),
  jibun: z.string().trim().max(30),
  complex: z.string().trim().max(80),
  address: z.string().trim().min(1, '주소를 입력하세요.').max(200),
  areaM2: z.number().min(0).max(1e7).nullable(),
  floor: z.number().int().min(-10).max(200).nullable(),
  lat: z.number().min(32).max(39.5).nullable(),
  lng: z.number().min(124).max(132).nullable(),
  appraisal: won.positive('감정가를 입력하세요.'),
  minPrice: won.positive('최저가를 입력하세요.'),
  stage: z.number().int().min(0).max(30),
  dropRate: z.number().gt(0).max(1),
  saleDate: date,
  status: z.enum(['active', 'sold', 'closed', 'unknown']),
  rights: z.array(z.string().trim().min(1).max(30)).max(30),
  malso: z.string().trim().max(100),
  resale: z.boolean(),
  // 내가 입력하는 값
  marketManual: won.positive().nullable(),
  households: z.number().int().min(0).max(100000).nullable(),
  unpaidFee: won.nullable(),
  eviction: z.enum(['쉬움', '보통', '어려움']).nullable(),
  specStatus: z.enum(['unchecked', 'clean', 'issue', 'not_open']),
  specComment: z.string().trim().max(500),
  tenants: z.array(tenantSchema).max(20),
  claimDeadline: date.nullable(),
  seniorClaims: won.nullable(),
}).refine((v) => v.minPrice <= v.appraisal * 1.5, { message: '최저가가 감정가보다 지나치게 큽니다. 금액을 확인하세요.', path: ['minPrice'] });

export type PropertyInput = z.infer<typeof propertyInput>;

export function parseInput(raw: unknown): PropertyInput {
  const r = propertyInput.safeParse(raw);
  if (!r.success) {
    const i = r.error.issues[0];
    throw new UserError(`${i.message}${i.path.length ? ` (${i.path.join('.')})` : ''}`);
  }
  return r.data;
}

const nn = (s: string): string | null => (s ? s : null);

function propertyCols(v: PropertyInput) {
  return {
    court: v.court, case_no: v.caseNo, item_no: v.itemNo, cat: v.cat, kind: v.kind,
    sido: v.sido, gu: v.gu, dong: nn(v.dong), jibun: nn(v.jibun), complex: nn(v.complex), address: v.address,
    area_m2: v.areaM2, floor: v.floor, lat: v.lat, lng: v.lng,
    appraisal: v.appraisal, min_price: v.minPrice, stage: v.stage, drop_rate: v.dropRate, sale_date: v.saleDate,
    status: v.status, rights: v.rights, malso: nn(v.malso), resale: v.resale,
  };
}

function reviewCols(v: PropertyInput) {
  return {
    market_manual: v.marketManual, households: v.households, unpaid_fee: v.unpaidFee, eviction: v.eviction,
    spec_status: v.specStatus, spec_comment: nn(v.specComment),
    tenants: v.tenants, claim_deadline: v.claimDeadline, senior_claims: v.seniorClaims,
  };
}

function newReview(propertyId: string, v: PropertyInput, now: string): ReviewRow {
  return {
    property_id: propertyId, review_status: 'new', overrides: {}, court_checked_at: null,
    favorite: false, memo: '', checklist: {}, version: 1, updated_at: now, ...reviewCols(v),
  };
}

async function findSame(v: PropertyInput): Promise<PropertyRow | undefined> {
  return (await propsRepo.listProperties()).find((p) => p.court === v.court && p.case_no === v.caseNo && p.item_no === v.itemNo);
}

export async function createProperty(raw: unknown, source = 'manual'): Promise<{ id: string }> {
  const v = parseInput(raw);
  if (await findSame(v)) throw new UserError(`이미 등록된 물건입니다: ${v.court} ${v.caseNo} (물건번호 ${v.itemNo})`);
  const id = randomUUID();
  const now = nowIso();
  // 물건을 먼저, 검토 기록을 나중에 저장한다. 중간에 실패해도 검토 기록은 조회할 때 기본값으로 채워진다.
  await propsRepo.insertProperties([{
    id, source, source_item_id: null, source_url: null, parse_notes: [],
    first_seen_at: now, last_seen_at: now, updated_at: now, ...propertyCols(v),
  }]);
  await propsRepo.insertReviews([newReview(id, v, now)]);
  return { id };
}

export async function updateProperty(id: string, reviewVersion: number, raw: unknown): Promise<void> {
  const v = parseInput(raw);
  const same = await findSame(v);
  if (same && same.id !== id) throw new UserError(`같은 사건번호의 물건이 이미 있습니다: ${v.court} ${v.caseNo} (물건번호 ${v.itemNo})`);
  const now = nowIso();
  const review = await propsRepo.findReview(id);
  if (!review) {
    await propsRepo.insertReviews([newReview(id, v, now)]);
  } else {
    const n = await propsRepo.updateReview(id, { ...reviewCols(v), version: review.version + 1, updated_at: now }, reviewVersion);
    if (n === 0) throw new UserError(CONFLICT);
  }
  const n = await propsRepo.updateProperty(id, { ...propertyCols(v), updated_at: now });
  if (n === 0) throw new UserError('물건을 찾을 수 없습니다.');
}

export async function deleteProperty(id: string): Promise<void> {
  await propsRepo.deleteReview(id);
  await propsRepo.deleteProperty(id);
}

/** 수정 화면에 채울 값 */
export async function getPropertyInput(id: string): Promise<{ input: PropertyInput; reviewVersion: number } | null> {
  const [p, r] = await Promise.all([propsRepo.findProperty(id), propsRepo.findReview(id)]);
  if (!p) return null;
  const n = (x: unknown) => (x == null ? null : Number(x));
  return {
    reviewVersion: r?.version ?? 0,
    input: {
      court: p.court, caseNo: p.case_no, itemNo: p.item_no, cat: p.cat as PropertyInput['cat'], kind: p.kind,
      sido: p.sido, gu: p.gu, dong: p.dong || '', jibun: p.jibun || '', complex: p.complex || '', address: p.address,
      areaM2: n(p.area_m2), floor: n(p.floor), lat: n(p.lat), lng: n(p.lng),
      appraisal: Number(p.appraisal), minPrice: Number(p.min_price), stage: n(p.stage) ?? 0, dropRate: n(p.drop_rate) ?? 0.8,
      saleDate: p.sale_date || '', status: p.status as PropertyInput['status'],
      rights: p.rights || [], malso: p.malso || '', resale: !!p.resale,
      marketManual: n(r?.market_manual), households: n(r?.households), unpaidFee: n(r?.unpaid_fee),
      eviction: (r?.eviction as PropertyInput['eviction']) || null,
      specStatus: (r?.spec_status as PropertyInput['specStatus']) || 'unchecked', specComment: r?.spec_comment || '',
      tenants: (r?.tenants || []).map((t) => ({
        name: t.name || '', moveIn: t.moveIn || null, fixedDate: t.fixedDate || null, noFixedDate: !!t.noFixedDate,
        deposit: n(t.deposit), claimed: t.claimed ?? null,
      })),
      claimDeadline: r?.claim_deadline || null, seniorClaims: n(r?.senior_claims),
    },
  };
}

/* ---------- 관심·메모 (검토 기록만 바꾼다) ---------- */

async function patchReview(propertyId: string, patch: Partial<ReviewRow>): Promise<void> {
  const r = await propsRepo.findReview(propertyId);
  if (!r) throw new UserError('물건을 찾을 수 없습니다.');
  await propsRepo.updateReview(propertyId, { ...patch, version: r.version + 1, updated_at: nowIso() });
}

export async function setFavorite(propertyId: string, on: boolean): Promise<void> {
  await patchReview(propertyId, { favorite: !!on });
}

const memoSchema = z.object({ text: z.string().max(10000), checks: z.record(z.string().max(100), z.boolean()) });

export async function saveMemo(propertyId: string, raw: unknown): Promise<void> {
  const m = memoSchema.safeParse(raw);
  if (!m.success) throw new UserError('메모가 너무 깁니다.');
  await patchReview(propertyId, { memo: m.data.text, checklist: m.data.checks });
}
