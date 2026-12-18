import 'server-only';
/* =========================================================
   services/workspace.ts — 화면에 필요한 자료를 읽고 판정까지 끝낸다
   판정 엔진은 여기(서버)에서만 돈다. 브라우저는 결과를 받아 그리기만 한다.
   ========================================================= */
import { costs, prob } from '@/lib/engine/estimate';
import { cashNeed, limit } from '@/lib/engine/loan';
import { analyze } from '@/lib/engine/screen';
import { tenantCheck } from '@/lib/engine/tenant';
import { mergeConfig } from '@/lib/state/config-merge';
import type { AnalysisLite, BidQuote, Client, Comp, Config, Memo, Property, Workspace } from '@/lib/types';
import { decryptOrEmpty } from '../crypto';
import * as clientsRepo from '../repositories/clients';
import * as marketRepo from '../repositories/market';
import * as propsRepo from '../repositories/properties';
import * as settingsRepo from '../repositories/settings';
import { todayKst } from '../time';
import { UserError } from './errors';
import { indexTrades, toClient, toComp, toProperty, tradesFor } from './mappers';

/** 고객 미선택일 때의 판정 묶음 키 */
export const NO_CLIENT = '';

export type Domain = Omit<Workspace, 'analyses' | 'userName'>;

export async function loadDomain(): Promise<Domain> {
  const todayStr = todayKst();
  const [propRows, reviewRows, saleRows, clientRows, settings] = await Promise.all([
    propsRepo.listProperties('active'), propsRepo.listReviews(),
    marketRepo.listSaleResults(), clientsRepo.listClients(), settingsRepo.listSettings(),
  ]);
  // 실거래는 물건이 있는 법정동 것만 읽는다 (국토부에서 지역 전체를 받아 두므로 전부 읽으면 느리다)
  const tradeRows = await marketRepo.listTradesInDongs([...new Set(propRows.map((p) => p.dong).filter((d): d is string => !!d))]);

  const reviews = new Map(reviewRows.map((r) => [r.property_id, r]));
  const tradeIndex = indexTrades(tradeRows);
  const properties = propRows
    .map((row) => toProperty(row, reviews.get(row.id), tradesFor(row, tradeIndex), todayStr))
    .sort((a, b) => a.saleDate.localeCompare(b.saleDate));

  const ids = new Set(properties.map((p) => p.id));
  const favs: string[] = [];
  const memo: Record<string, Memo> = {};
  reviewRows.forEach((r) => {
    if (!ids.has(r.property_id)) return;
    if (r.favorite) favs.push(r.property_id);
    if (r.memo || Object.keys(r.checklist || {}).length) memo[r.property_id] = { text: r.memo || '', checks: r.checklist || {} };
  });

  const setting = (key: string) => settings.find((s) => s.key === key)?.value;
  const configOverride = (setting('config') as Workspace['configOverride']) || {};
  const clients = clientRows
    .filter((c) => c.status !== 'closed')
    .map((c) => toClient(c, decryptOrEmpty(c.phone_enc), decryptOrEmpty(c.email_enc)));
  const activeRaw = setting('activeClient');
  const activeClientId = typeof activeRaw === 'string' && clients.some((c) => c.id === activeRaw) ? activeRaw : null;

  return {
    todayStr, properties, comps: saleRows.map(toComp),
    configOverride, cfg: mergeConfig(configOverride), clients, activeClientId, favs, memo,
  };
}

function lite(p: Property, client: Client | null, cfg: Config, comps: Comp[]): AnalysisLite {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { p: _p, ...rest } = analyze(p, client, cfg, comps);
  return { ...rest, pid: p.id };
}

export async function loadWorkspace(userName: string): Promise<Workspace> {
  const d = await loadDomain();
  const analyses: Record<string, AnalysisLite[]> = {
    [NO_CLIENT]: d.properties.map((p) => lite(p, null, d.cfg, d.comps)),
  };
  d.clients.forEach((c) => { analyses[c.id] = d.properties.map((p) => lite(p, c, d.cfg, d.comps)); });
  return { ...d, analyses, userName };
}

/** 상세 화면 '내 입찰가': 그 금액으로 부대비용·낙찰확률·대출·필요 현금·임차인 배당을 다시 계산한다 */
export async function quoteBid(propertyId: string, clientId: string | null, bidRaw: number): Promise<BidQuote> {
  const d = await loadDomain();
  const p = d.properties.find((x) => x.id === propertyId);
  if (!p) throw new UserError('물건을 찾을 수 없습니다.');
  const client = clientId ? d.clients.find((c) => c.id === clientId) || null : null;
  const bid = Math.max(p.minPrice, Math.round(bidRaw));
  const a = analyze(p, client, d.cfg, d.comps);
  return {
    bid,
    cost: costs(p, bid, d.cfg),
    prob: a.est.ok ? prob(bid, a.est.pred, d.cfg) : null,
    loan: client ? limit(p, client, bid, a.mkt.value, d.cfg) : null,
    need: client ? cashNeed(p, client, bid, a.mkt.value, d.cfg) : null,
    tenant: p.tenantInfo && d.cfg.rights['대항력임차인'] === 'caution' ? tenantCheck(p.tenantInfo, bid) : null,
  };
}
