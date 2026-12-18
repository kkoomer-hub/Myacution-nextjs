// 임시: 운영 서버에서 화면 자료 읽기 단계별 시간을 잰다 (측정 뒤 지운다)
import { requireUser } from '@/server/auth/session';
import * as clientsRepo from '@/server/repositories/clients';
import * as marketRepo from '@/server/repositories/market';
import * as propsRepo from '@/server/repositories/properties';
import * as settingsRepo from '@/server/repositories/settings';
import { loadDomain, loadWorkspace } from '@/server/services/workspace';

export const dynamic = 'force-dynamic';

export async function GET() {
  const out: Record<string, number> = {};
  const T = async <R,>(k: string, f: () => Promise<R>): Promise<R> => { const t = Date.now(); const r = await f(); out[k] = Date.now() - t; return r; };
  await T('requireUser', () => requireUser());
  await T('properties', () => propsRepo.listProperties('active'));
  await T('reviews', () => propsRepo.listReviews());
  await T('clients', () => clientsRepo.listClients());
  await T('settings', () => settingsRepo.listSettings());
  await T('sales', () => marketRepo.listSaleResults());
  await T('loadDomain', () => loadDomain());
  const w = await T('loadWorkspace', () => loadWorkspace('x'));
  await T('stringify', async () => JSON.stringify(w).length);
  return Response.json(out);
}
