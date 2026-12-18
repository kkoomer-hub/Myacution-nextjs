import 'server-only';
/* =========================================================
   services/workspace.ts — 화면에 필요한 자료를 읽고 판정까지 끝낸다
   판정 엔진은 여기(서버)에서만 돈다. 브라우저는 결과를 받아 그리기만 한다.
   ========================================================= */
import { costs, prob } from '@/lib/engine/estimate';
import { cashNeed, limit } from '@/lib/engine/loan';
import { analyze, verdictForClient } from '@/lib/engine/screen';
import { tenantCheck } from '@/lib/engine/tenant';
import { mergeConfig } from '@/lib/state/config-merge';
import type { AnalysisLite, BidQuote, Client, Comp, Config, Memo, Property, Trade, Workspace } from '@/lib/types';
import { decryptOrEmpty } from '../crypto';
import * as clientsRepo from '../repositories/clients';
import * as marketRepo from '../repositories/market';
import * as propsRepo from '../repositories/properties';
import type { PropertyRow } from '../repositories/properties';
import * as settingsRepo from '../repositories/settings';
import { todayKst } from '../time';
import { UserError } from './errors';
import { indexTrades, normComplex, toClient, toComp, toProperty, tradesFor } from './mappers';

/** 고객 미선택일 때의 판정 묶음 키 */
export const NO_CLIENT = '';

export type Domain = Omit<Workspace, 'analyses' | 'userName'>;

/**
 * 물건마다 실거래를 찾을 범위. tradesFor가 고르는 거래(같은 동·종류, 면적 차이 1㎡ 이내, 지번이 같거나
 * 공백·끝의 '아파트'를 뺀 단지명이 같은 것)를 빠짐없이 담되, 그보다 크게 넓지 않게 DB에서 먼저 거른다.
 * 단지명 패턴은 글자 사이마다 *를 넣는다: 공백이 끼어 있거나 '아파트'가 붙은 이름도 걸린다.
 */
function tradeScopes(rows: PropertyRow[]): marketRepo.TradeScope[] {
  const m = new Map<string, marketRepo.TradeScope>();
  rows.forEach((r) => {
    const area = Number(r.area_m2);
    if (!r.dong || r.area_m2 == null || !Number.isFinite(area)) return;
    const name = normComplex(r.complex);
    const s: marketRepo.TradeScope = {
      sido: r.sido, gu: r.gu, dong: r.dong, cat: r.cat, minArea: area - 1, maxArea: area + 1,
      jibun: r.jibun || null, complexLike: name ? [...name].join('*') + '*' : null,
    };
    m.set(JSON.stringify(s), s);
  });
  return [...m.values()];
}

export async function loadDomain(): Promise<Domain> {
  const todayStr = todayKst();
  const [propRows, reviewRows, saleRows, clientRows, settings] = await Promise.all([
    propsRepo.listProperties('active'), propsRepo.listReviews(),
    marketRepo.listSaleResults(), clientsRepo.listClients(), settingsRepo.listSettings(),
  ]);
  // 실거래는 물건과 같은 동·같은 면적대 것만 읽는다 (국토부에서 지역 전체를 받아 두므로 전부 읽으면 느리다)
  const tradeRows = await marketRepo.listTradesIn(tradeScopes(propRows));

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

const matched = (v: string) => v === 'pass' || v === 'caution';

/**
 * 모든 화면이 함께 쓰는 자료. 물건이 많아지면 크기가 커지므로 꼭 필요한 것만 보낸다.
 * - 판정 결과는 지금 선택한 고객 것만 (다른 고객은 clientAnalyses, 고객별 매칭 수는 matchCounts로 따로 받는다)
 * - 실거래 목록은 빼고 보낸다 (시세 계산은 판정 결과에 이미 들어 있다. 목록은 상세 화면이 propertyTrades로 받는다)
 */
export async function loadWorkspace(userName: string): Promise<Workspace> {
  const d = await loadDomain();
  const active = d.clients.find((c) => c.id === d.activeClientId) ?? null;
  const list = d.properties.map((p) => lite(p, active, d.cfg, d.comps));
  const properties = d.properties.map((p) => (p.trades.length ? { ...p, trades: [] } : p));
  return { ...d, properties, analyses: { [active ? active.id : NO_CLIENT]: list }, userName };
}

/**
 * 대시보드 「고객별 매칭」: 고객마다 통과·주의 물건 수.
 * 고객 수 × 물건 수만큼 판정해야 해서 화면 공통 자료에 넣지 않고 카드가 따로 부른다.
 */
export async function matchCounts(): Promise<Record<string, number>> {
  const d = await loadDomain();
  const base = d.properties.map((p) => analyze(p, null, d.cfg, d.comps));
  const out: Record<string, number> = {};
  d.clients.forEach((c) => {
    out[c.id] = d.properties.filter((p, i) => matched(verdictForClient(p, base[i], c, d.cfg))).length;
  });
  return out;
}

/** 고객 화면에서 선택 고객이 아닌 고객의 판정 결과 */
export async function clientAnalyses(clientId: string): Promise<AnalysisLite[]> {
  const d = await loadDomain();
  const client = d.clients.find((c) => c.id === clientId);
  if (!client) throw new UserError('고객을 찾을 수 없습니다. 새로고침 후 다시 시도하세요.');
  return d.properties.map((p) => lite(p, client, d.cfg, d.comps));
}

/** 상세 화면에 그릴 이 물건의 실거래 목록 */
export async function propertyTrades(propertyId: string): Promise<Trade[]> {
  const row = await propsRepo.findProperty(propertyId);
  if (!row) return [];
  return tradesFor(row, indexTrades(await marketRepo.listTradesIn(tradeScopes([row]))));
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
