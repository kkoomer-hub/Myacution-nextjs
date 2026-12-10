'use client';
/* =========================================================
   AppStateProvider — 앱 상태를 React Context로 나눠 준다
   ========================================================= */
import { createContext, useContext, useMemo, useSyncExternalStore, type ReactNode } from 'react';
import { analyze } from '../engine/screen';
import { isOn } from '../modules';
import type { Analysis, Client } from '../types';
import { actions, getServerSnapshot, getSnapshot, subscribe, type AppData } from './app-store';

const Ctx = createContext<AppData | null>(null);

export function AppStateProvider({ children }: { children: ReactNode }) {
  const data = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  return <Ctx.Provider value={data}>{children}</Ctx.Provider>;
}

/** 마운트 전(빌드 HTML·하이드레이션 중)에는 null */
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

/** 전체 분석 — client를 넘기지 않으면 현재 선택 고객 기준 */
export function useAnalyses(client?: Client | null): Analysis[] {
  const d = useApp();
  const active = useActiveClient();
  const c = client === undefined ? active : client;
  return useMemo(
    () => d.sample.properties.map((p) => analyze(p, c, d.cfg, d.sample.comps)),
    [d.sample, d.cfg, c],
  );
}

export { actions };
