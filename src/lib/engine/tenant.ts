/* =========================================================
   tenant.ts — 대항력 있는 임차인의 보증금 배당 계산
   못 받은 보증금은 낙찰자가 떠안는다. 그래서 이름표가 아니라 배당으로 판정한다.

   배당 가능액 = 낙찰가 − 임차인보다 먼저 배당되는 금액(집행비용 포함)
   떠안을 금액 = 보증금 − 배당받는 금액

   - 모르는 값이 하나라도 있으면 통과시키지 않는다 (확인필요)
   - 확정일자가 없거나 배당요구를 안 한 임차인은 배당을 못 받는 것으로 본다 (전액 인수)
   - 임차인이 여러 명이면 확정일자가 빠른 순서로 배당한다
   ========================================================= */
import type { TenantInfo, TenantResult } from '../types';

export const TENANT_RIGHT = '대항력임차인';

export function tenantCheck(info: TenantInfo, bid: number): TenantResult {
  const missing: string[] = [];
  if (!info.tenants.length) missing.push('임차인 정보');
  if (info.seniorClaims == null) missing.push('먼저 배당되는 금액');
  info.tenants.forEach((t, i) => {
    const who = info.tenants.length > 1 ? `임차인${i + 1} ` : '';
    if (!t.moveIn) missing.push(`${who}전입일`);
    if (t.deposit == null) missing.push(`${who}보증금`);
    if (!t.fixedDate && !t.noFixedDate) missing.push(`${who}확정일자`);
    if (t.claimed == null) missing.push(`${who}배당요구 여부`);
  });
  if (missing.length) return { status: 'check', missing, assumed: null, minSafeBid: null, bid };

  const senior = info.seniorClaims!;
  const eligible = (t: TenantInfo['tenants'][number]) => !!t.fixedDate && !t.noFixedDate && t.claimed === true;
  const order = [...info.tenants].sort((a, b) => (a.fixedDate || '9999').localeCompare(b.fixedDate || '9999'));

  let remaining = Math.max(0, bid - senior);
  let assumed = 0;
  order.forEach((t) => {
    const deposit = t.deposit!;
    const paid = eligible(t) ? Math.min(deposit, remaining) : 0;
    remaining -= paid;
    assumed += deposit - paid;
  });

  const allEligible = info.tenants.every(eligible);
  const minSafeBid = allEligible ? senior + info.tenants.reduce((s, t) => s + t.deposit!, 0) : null;
  return { status: assumed > 0 ? 'exclude' : 'pass', missing: [], assumed, minSafeBid, bid };
}
