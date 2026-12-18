import 'server-only';
/* =========================================================
   repositories/properties.ts — 물건과 내 검토 기록의 조회·저장 (업무 판단 없음)
   ========================================================= */
import { db } from '../db';

export interface PropertyRow {
  id: string; court: string; case_no: string; item_no: number;
  source: string; source_item_id: string | null; source_url: string | null;
  cat: string; kind: string; sido: string; gu: string; dong: string | null; jibun: string | null;
  complex: string | null; address: string; area_m2: number | null; floor: number | null;
  lat: number | null; lng: number | null;
  appraisal: number; min_price: number; stage: number | null; drop_rate: number | null; sale_date: string | null;
  status: string; rights: string[]; malso: string | null; resale: boolean | null; parse_notes: string[];
  first_seen_at: string; last_seen_at: string; updated_at: string;
}

export interface TenantJson {
  name: string; moveIn: string | null; fixedDate: string | null; noFixedDate: boolean;
  deposit: number | null; claimed: boolean | null;
}

export interface ReviewRow {
  property_id: string; review_status: string; overrides: Record<string, unknown>;
  market_manual: number | null; households: number | null; unpaid_fee: number | null; eviction: string | null;
  spec_status: string; spec_comment: string | null; court_checked_at: string | null;
  tenants: TenantJson[]; claim_deadline: string | null; senior_claims: number | null;
  favorite: boolean; memo: string; checklist: Record<string, boolean>;
  version: number; updated_at: string;
}

export async function listProperties(status?: string): Promise<PropertyRow[]> {
  return (await db().select('properties', 'id', status ? { eq: { status } } : undefined)) as unknown as PropertyRow[];
}
export async function findProperty(id: string): Promise<PropertyRow | null> {
  return ((await db().select('properties', 'id', { eq: { id } }))[0] as unknown as PropertyRow) ?? null;
}
export async function insertProperties(rows: PropertyRow[]): Promise<void> {
  await db().insert('properties', rows as unknown as Record<string, unknown>[]);
}
export async function updateProperty(id: string, patch: Partial<PropertyRow>): Promise<number> {
  return db().update('properties', patch, { id });
}
export async function deleteProperty(id: string): Promise<void> {
  await db().remove('properties', { eq: { id } });
}

export async function listReviews(): Promise<ReviewRow[]> {
  return (await db().select('property_reviews', 'property_id')) as unknown as ReviewRow[];
}
export async function findReview(propertyId: string): Promise<ReviewRow | null> {
  return ((await db().select('property_reviews', 'property_id', { eq: { property_id: propertyId } }))[0] as unknown as ReviewRow) ?? null;
}
export async function insertReviews(rows: ReviewRow[]): Promise<void> {
  await db().insert('property_reviews', rows as unknown as Record<string, unknown>[]);
}
/** version을 주면 그 버전일 때만 고친다. 고친 줄 수를 돌려준다. */
export async function updateReview(propertyId: string, patch: Partial<ReviewRow>, version?: number): Promise<number> {
  return db().update('property_reviews', patch, version == null ? { property_id: propertyId } : { property_id: propertyId, version });
}
export async function deleteReview(propertyId: string): Promise<void> {
  await db().remove('property_reviews', { eq: { property_id: propertyId } });
}
