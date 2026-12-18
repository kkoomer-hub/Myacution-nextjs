import { describe, expect, it } from 'vitest';
import { CONFIG } from '@/lib/config';
import { analyze } from '@/lib/engine/screen';
import { tenantCheck } from '@/lib/engine/tenant';
import { generateSample } from '@/lib/data/properties';
import type { Tenant, TenantInfo } from '@/lib/types';

const tenant = (over: Partial<Tenant> = {}): Tenant => ({
  name: '', moveIn: '2020-01-10', fixedDate: '2020-01-10', noFixedDate: false, deposit: 300_000_000, claimed: true, ...over,
});
const info = (over: Partial<TenantInfo> = {}): TenantInfo => ({
  tenants: [tenant()], claimDeadline: '2026-11-01', seniorClaims: 10_000_000, ...over,
});

describe('대항력 임차인 배당 계산', () => {
  it('낙찰가가 충분하면 전액 배당: 통과', () => {
    const r = tenantCheck(info(), 500_000_000);
    expect(r.status).toBe('pass');
    expect(r.assumed).toBe(0);
    expect(r.minSafeBid).toBe(310_000_000);
  });

  it('딱 최소 금액이면 통과, 1원 모자라면 배제', () => {
    expect(tenantCheck(info(), 310_000_000).status).toBe('pass');
    const r = tenantCheck(info(), 309_999_999);
    expect(r.status).toBe('exclude');
    expect(r.assumed).toBe(1);
  });

  it('낙찰가가 낮으면 모자란 만큼 떠안는다: 배제', () => {
    const r = tenantCheck(info(), 200_000_000);
    expect(r.status).toBe('exclude');
    expect(r.assumed).toBe(110_000_000);
  });

  it('배당요구를 안 했으면 보증금 전액을 떠안는다', () => {
    const r = tenantCheck(info({ tenants: [tenant({ claimed: false })] }), 900_000_000);
    expect(r.status).toBe('exclude');
    expect(r.assumed).toBe(300_000_000);
    expect(r.minSafeBid).toBeNull();
  });

  it('확정일자가 없으면 보증금 전액을 떠안는다', () => {
    const r = tenantCheck(info({ tenants: [tenant({ fixedDate: null, noFixedDate: true })] }), 900_000_000);
    expect(r.status).toBe('exclude');
    expect(r.assumed).toBe(300_000_000);
  });

  it('모르는 값이 있으면 통과시키지 않는다: 확인필요', () => {
    expect(tenantCheck(info({ seniorClaims: null }), 900_000_000).status).toBe('check');
    expect(tenantCheck(info({ tenants: [] }), 900_000_000).status).toBe('check');
    expect(tenantCheck(info({ tenants: [tenant({ deposit: null })] }), 900_000_000).missing).toContain('보증금');
    expect(tenantCheck(info({ tenants: [tenant({ claimed: null })] }), 900_000_000).missing).toContain('배당요구 여부');
    expect(tenantCheck(info({ tenants: [tenant({ fixedDate: null })] }), 900_000_000).missing).toContain('확정일자');
  });

  it('임차인이 둘이면 확정일자가 빠른 사람부터 배당한다', () => {
    const two = info({
      seniorClaims: 0,
      tenants: [tenant({ fixedDate: '2021-05-01', deposit: 200_000_000 }), tenant({ fixedDate: '2020-01-10', deposit: 300_000_000 })],
    });
    const r = tenantCheck(two, 400_000_000);
    expect(r.assumed).toBe(100_000_000); // 먼저 3억, 남은 1억 → 2억 중 1억 부족
    expect(r.minSafeBid).toBe(500_000_000);
  });
});

describe('판정에 반영', () => {
  const today = new Date('2026-12-18T00:00:00');
  const sample = generateSample(today);
  const base = sample.properties.find((p) => p.rights.includes('대항력임차인') && p.rights.length === 1)!;

  it('임차인 정보가 없는 샘플은 예전처럼 주의', () => {
    const a = analyze(base, null, CONFIG, sample.comps);
    expect(a.gates[0].verdict).toBe('caution');
    expect(a.tenant).toBeUndefined();
  });

  it('정보를 모르면 확인필요, 전액 배당이면 권리 단계 통과, 떠안으면 배제', () => {
    const unknown = analyze({ ...base, tenantInfo: info({ seniorClaims: null }) }, null, CONFIG, sample.comps);
    expect(unknown.gates[0].verdict).toBe('check');

    const safe = analyze({ ...base, tenantInfo: info({ seniorClaims: 0, tenants: [tenant({ deposit: 1_000_000 })] }) }, null, CONFIG, sample.comps);
    expect(safe.gates[0].verdict).toBe('pass');
    expect(safe.gates[0].cautions).toEqual([]);

    const bad = analyze({ ...base, tenantInfo: info({ tenants: [tenant({ deposit: 90_000_000_000 })] }) }, null, CONFIG, sample.comps);
    expect(bad.gates[0].verdict).toBe('exclude');
    expect(bad.verdict).toBe('exclude');
  });

  it('실거래를 연결하지 못한 실제 물건은 배제가 아니라 확인필요', () => {
    const p = { ...sample.properties[0], trades: [], marketManual: null };
    expect(analyze(p, null, CONFIG, sample.comps).gates[1].verdict).toBe('exclude'); // 예전 동작 유지
    expect(analyze({ ...p, tradesUnknown: true }, null, CONFIG, sample.comps).gates[1].verdict).toBe('check');
  });
});
