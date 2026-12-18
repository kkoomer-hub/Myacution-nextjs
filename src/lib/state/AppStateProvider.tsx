'use client';
/* =========================================================
   AppStateProvider — 서버가 보낸 자료와 브라우저 상태를 합쳐 화면에 나눠 준다
   판정은 서버가 끝내서 보낸다. 여기서는 물건과 판정 결과를 ID로 이어 붙이기만 한다.
   ========================================================= */
import { createContext, useContext, useEffect, useMemo, useSyncExternalStore, type ReactNode } from 'react';
import { toDate } from '../format';
import { isOn } from '../modules';
import type { Analysis, Client, Config, ConfigOverride, Memo, Property, Sample, Workspace } from '../types';
import { actions, getServerSnapshot, getSnapshot, setServer, subscribe, type LocalState } from './app-store';
import { mergeConfig } from './config-merge';

export interface AppData extends Omit<LocalState, 'overlay'> {
  today: Date;
  /** 물건과 낙찰사례 (이름은 예전 그대로 두었다. 이제는 DB에서 온 실제 자료다) */
  sample: Sample;
  configOverride: ConfigOverride;
  cfg: Config;
  clients: Client[];
  activeClientId: string | null;
  favs: string[];
  memo: Record<string, Memo>;
  /** 고객별 판정 결과. 키: 고객 ID, 고객 미선택은 '' */
  analysesBy: Record<string, Analysis[]>;
  userName: string;
}

const Ctx = createContext<AppData | null>(null);

/* 서버가 새 자료를 보낼 때마다 객체가 전부 새로 만들어진다. 내용이 같으면 이전 객체를 다시 써서
   지도·차트처럼 물건 객체가 바뀔 때 다시 만들어지는 부품이 그대로 있게 한다. */
const propCache = new Map<string, { json: string; p: Property }>();
let lastSample: { json: string; sample: Sample } | null = null;

function stableSample(server: Workspace): Sample {
  const properties = server.properties.map((p) => {
    const json = JSON.stringify(p);
    const hit = propCache.get(p.id);
    if (hit && hit.json === json) return hit.p;
    propCache.set(p.id, { json, p });
    return p;
  });
  const json = JSON.stringify([server.todayStr, server.comps, properties.map((p) => p.id)]);
  const same = lastSample && lastSample.json === json && lastSample.sample.properties.every((p, i) => p === properties[i]);
  if (same) return lastSample!.sample;
  lastSample = { json, sample: { properties, comps: server.comps, todayStr: server.todayStr } };
  return lastSample.sample;
}

export function AppStateProvider({ server, children }: { server: Workspace; children: ReactNode }) {
  const local = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  useEffect(() => { setServer(server); }, [server]);

  // 물건 본문은 한 번만 받고, 고객별 판정 결과에 ID로 이어 붙인다
  const joined = useMemo(() => {
    const sample = stableSample(server);
    const byId = new Map(sample.properties.map((p) => [p.id, p]));
    const analysesBy: Record<string, Analysis[]> = {};
    Object.entries(server.analyses).forEach(([key, list]) => {
      analysesBy[key] = list.flatMap(({ pid, ...rest }) => {
        const p = byId.get(pid);
        return p ? [{ ...rest, p }] : [];
      });
    });
    return {
      today: toDate(server.todayStr),
      sample,
      analysesBy,
    };
  }, [server]);

  const data = useMemo<AppData | null>(() => {
    if (!local) return null;
    const { overlay, ...rest } = local;
    const configOverride = overlay.configOverride ?? server.configOverride;
    return {
      ...rest, ...joined,
      configOverride,
      cfg: overlay.configOverride ? mergeConfig(overlay.configOverride) : server.cfg,
      clients: overlay.clients ?? server.clients,
      activeClientId: overlay.activeClientId !== undefined ? overlay.activeClientId : server.activeClientId,
      favs: overlay.favs ?? server.favs,
      memo: overlay.memo ?? server.memo,
      userName: server.userName,
    };
  }, [local, server, joined]);

  return <Ctx.Provider value={data}>{children}</Ctx.Provider>;
}

/** 마운트 전(서버 HTML·하이드레이션 중)에는 null */
export function useAppOrNull(): AppData | null {
  return useContext(Ctx);
}

/** 마운트 뒤에만 그려지는 화면에서 쓴다 (AppShell이 준비 전에는 화면을 그리지 않는다) */
export function useApp(): AppData {
  const d = useContext(Ctx);
  if (!d) throw new Error('앱 상태가 아직 준비되지 않았습니다');
  return d;
}

export function useActiveClient(): Client | null {
  const d = useApp();
  return d.clients.find((c) => c.id === d.activeClientId) || null;
}

export function useModule(): (id: string) => boolean {
  const { modules } = useApp();
  return (id: string) => isOn(modules, id);
}

const NONE: Analysis[] = [];

/** 서버가 계산한 판정 결과 — client를 넘기지 않으면 현재 선택 고객 기준 */
export function useAnalyses(client?: Client | null): Analysis[] {
  const d = useApp();
  const active = useActiveClient();
  const c = client === undefined ? active : client;
  return d.analysesBy[c ? c.id : ''] ?? NONE;
}

export { actions };
