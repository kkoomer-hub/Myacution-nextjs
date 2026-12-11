/* =========================================================
   app-store.ts — 앱 상태 (설정·고객·선택 고객·관심·메모·모듈·테마·목록 필터·입찰가)

   정적 내보내기는 빌드 때 HTML을 미리 그리는데, 그때는 localStorage와 '오늘 날짜'를
   알 수 없다. 그래서 서버 스냅샷은 null이고, 브라우저에서 처음 읽을 때 저장소를 읽고
   오늘 기준 샘플을 만든다. (useSyncExternalStore가 하이드레이션 뒤 클라이언트 값으로 바꿔 그린다)
   ========================================================= */
import { SAMPLE_CLIENTS } from '../data/clients';
import { generateSample } from '../data/properties';
import { startOfToday } from '../format';
import * as store from '../store';
import type { Client, Config, ConfigOverride, Memo, Sample, Theme, Verdict } from '../types';
import { clone, mergeConfig, patchOverride, type ConfigSection } from './config-merge';

export interface ListState {
  cat: string; // 'apt' | 'villa' | 'shop' | 'etc' | 'all'
  sido: string;
  minA: string;
  maxA: string;
  minStage: string;
  from: string;
  to: string;
  verdicts: Verdict[];
  excludeRights: string[];
  budgetOnly: boolean;
  hideExcluded: boolean;
  sort: string; // 컬럼 id에서 'col.'을 뺀 값
  dir: 1 | -1;
  view: 'table' | 'map'; // 표 / 지도
}

export const DEFAULT_LIST: ListState = {
  cat: 'apt', sido: '', minA: '', maxA: '', minStage: '', from: '', to: '',
  verdicts: [], excludeRights: [], budgetOnly: false, hideExcluded: false, sort: 'dday', dir: 1, view: 'table',
};

export const LIST_FILTER_RESET: Partial<ListState> = {
  sido: '', minA: '', maxA: '', minStage: '', from: '', to: '',
  verdicts: [], excludeRights: [], budgetOnly: false, hideExcluded: false,
};

export interface AppData {
  today: Date;
  sample: Sample;
  configOverride: ConfigOverride;
  cfg: Config;
  clients: Client[];
  activeClientId: string | null;
  favs: string[];
  memo: Record<string, Memo>;
  modules: Record<string, boolean>;
  theme: Theme;
  /** 목록 필터·정렬 — 저장하지 않음 (새로고침하면 초기화) */
  list: ListState;
  /** 상세 화면 '내 입찰가' — 같은 물건에 다시 들어오면 유지 */
  bid: { id: string | null; value: number | null };
}

let snap: AppData | null = null;
const listeners = new Set<() => void>();

function init(): AppData {
  const today = startOfToday();
  const configOverride = store.get<ConfigOverride>('config', {});
  return {
    today,
    sample: generateSample(today),
    configOverride,
    cfg: mergeConfig(configOverride),
    clients: store.get<Client[] | null>('clients', null) || clone(SAMPLE_CLIENTS),
    activeClientId: store.get<string | null>('activeClient', null),
    favs: store.get<string[]>('fav', []),
    memo: store.get<Record<string, Memo>>('memo', {}),
    modules: store.get<Record<string, boolean>>('modules', {}),
    theme: store.get<Theme>('theme', 'system'),
    list: { ...DEFAULT_LIST },
    bid: { id: null, value: null },
  };
}

export function getSnapshot(): AppData {
  if (!snap) snap = init();
  return snap;
}
export function getServerSnapshot(): AppData | null {
  return null;
}
export function subscribe(l: () => void): () => void {
  listeners.add(l);
  return () => { listeners.delete(l); };
}
function update(patch: Partial<AppData>) {
  snap = { ...getSnapshot(), ...patch };
  listeners.forEach((l) => l());
}

/* ---------- 동작 ---------- */

export const actions = {
  setCfg(section: ConfigSection, patch: Record<string, unknown>) {
    const configOverride = patchOverride(getSnapshot().configOverride, section, patch);
    store.set('config', configOverride);
    update({ configOverride, cfg: mergeConfig(configOverride) });
  },
  /** 판정 기준·모듈 초기화 (고객·메모·관심은 유지) */
  resetConfigAndModules() {
    store.remove('config');
    store.remove('modules');
    update({ configOverride: {}, cfg: mergeConfig({}), modules: {} });
  },

  saveClients(clients: Client[]) {
    store.set('clients', clients);
    update({ clients });
  },
  updateClient(id: string, patch: Partial<Client>) {
    const clients = getSnapshot().clients.map((c) => (c.id === id ? { ...c, ...patch } : c));
    actions.saveClients(clients);
  },
  setActiveClient(id: string | null) {
    store.set('activeClient', id || null);
    update({ activeClientId: id || null });
  },

  toggleFav(id: string) {
    const f = [...getSnapshot().favs];
    const i = f.indexOf(id);
    if (i >= 0) f.splice(i, 1); else f.push(id);
    store.set('fav', f);
    update({ favs: f });
  },

  saveMemo(id: string, m: Memo) {
    const memo = { ...getSnapshot().memo, [id]: m };
    store.set('memo', memo);
    update({ memo });
  },

  setModule(id: string, on: boolean) {
    const modules = { ...getSnapshot().modules, [id]: on };
    store.set('modules', modules);
    update({ modules });
  },

  setTheme(theme: Theme) {
    store.set('theme', theme);
    update({ theme });
  },

  setList(patch: Partial<ListState>) {
    update({ list: { ...getSnapshot().list, ...patch } });
  },

  setBid(id: string, value: number) {
    update({ bid: { id, value } });
  },
};
