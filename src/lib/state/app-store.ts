/* =========================================================
   app-store.ts — 브라우저 쪽 상태

   물건·고객·판정 결과는 서버가 계산해 보낸다 (Workspace).
   여기에는 두 가지만 둔다.
   1) 이 기기에만 저장하는 것: 테마, 화면 켜기·끄기, 목록 필터, 내 입찰가
   2) 저장 요청을 보낸 뒤 서버 응답이 오기 전까지 화면에 먼저 보여 줄 값 (overlay)

   저장 요청은 한 줄로 세워 차례로 보낸다. 고객 정보는 서버가 준 version을 함께 보내
   다른 곳에서 먼저 고친 경우를 알아낸다.
   ========================================================= */
import {
  createClientAction, deleteClientAction, patchConfigAction, resetConfigAction, saveMemoAction,
  setActiveClientAction, setFavoriteAction, updateClientAction,
} from '@/server/actions/workspace';
import * as store from '../store';
import type { Client, ConfigOverride, Memo, Theme, Verdict, Workspace } from '../types';
import { patchOverride, type ConfigSection } from './config-merge';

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

/** 서버 응답 전에 화면에 먼저 보여 줄 값 */
export interface Overlay {
  clients?: Client[];
  activeClientId?: string | null;
  favs?: string[];
  memo?: Record<string, Memo>;
  configOverride?: ConfigOverride;
}

export interface LocalState {
  modules: Record<string, boolean>;
  theme: Theme;
  /** 목록 필터·정렬 — 저장하지 않음 (새로고침하면 초기화) */
  list: ListState;
  /** 상세 화면 '내 입찰가' — 같은 물건에 다시 들어오면 유지 */
  bid: { id: string | null; value: number | null };
  overlay: Overlay;
  /** 저장 요청이 진행 중인지 */
  saving: boolean;
  /** 마지막 저장 오류 (화면 위에 한 번 보여 준다) */
  error: string | null;
}

let snap: LocalState | null = null;
const listeners = new Set<() => void>();

function init(): LocalState {
  return {
    modules: store.get<Record<string, boolean>>('modules', {}),
    theme: store.get<Theme>('theme', 'system'),
    list: { ...DEFAULT_LIST },
    bid: { id: null, value: null },
    overlay: {},
    saving: false,
    error: null,
  };
}

export function getSnapshot(): LocalState {
  if (!snap) snap = init();
  return snap;
}
export function getServerSnapshot(): LocalState | null {
  return null;
}
export function subscribe(l: () => void): () => void {
  listeners.add(l);
  return () => { listeners.delete(l); };
}
function update(patch: Partial<LocalState>) {
  snap = { ...getSnapshot(), ...patch };
  listeners.forEach((l) => l());
}

/* ---------- 서버 자료 (판정 고객·고객 목록의 최신 값) ---------- */

let server: Workspace | null = null;
const versions = new Map<string, number>();
let pending = 0;

/** 서버가 새 자료를 보낼 때마다 Provider가 부른다 */
export function setServer(w: Workspace) {
  server = w;
  if (pending === 0) w.clients.forEach((c) => versions.set(c.id, c.version ?? 1));
}

const cur = {
  clients: (): Client[] => getSnapshot().overlay.clients ?? server?.clients ?? [],
  favs: (): string[] => getSnapshot().overlay.favs ?? server?.favs ?? [],
  memo: (): Record<string, Memo> => getSnapshot().overlay.memo ?? server?.memo ?? {},
  configOverride: (): ConfigOverride => getSnapshot().overlay.configOverride ?? server?.configOverride ?? {},
};

function overlay(patch: Overlay) {
  update({ overlay: { ...getSnapshot().overlay, ...patch } });
}

/* ---------- 저장 요청 줄 세우기 ---------- */

type Res = { ok: true } | { ok: false; error: string };
let chain: Promise<unknown> = Promise.resolve();

function begin() {
  pending++;
  if (!getSnapshot().saving) update({ saving: true });
}
function end() {
  pending--;
  // 모든 요청이 끝나면 서버가 보낸 새 자료가 와 있으므로 먼저 보여 주던 값을 지운다
  if (pending === 0) update({ overlay: {}, saving: false });
}
function fail(message: string) {
  update({ error: message });
}

function send<T extends Res>(fn: () => Promise<T>): Promise<T | null> {
  begin();
  const job = chain.then(async () => {
    try {
      const r = await fn();
      if (!r.ok) fail(r.error);
      return r;
    } catch {
      fail('서버에 연결하지 못했습니다. 인터넷 연결을 확인하고 다시 시도하세요.');
      return null;
    } finally {
      end();
    }
  });
  chain = job;
  return job;
}

/* ---------- 메모는 입력이 잠시 멈추면 보낸다 ---------- */

const memoTimers = new Map<string, number>();
function sendMemoLater(id: string) {
  const old = memoTimers.get(id);
  if (old != null) window.clearTimeout(old); else begin();
  memoTimers.set(id, window.setTimeout(() => {
    memoTimers.delete(id);
    const m = cur.memo()[id] || { text: '', checks: {} };
    void send(() => saveMemoAction(id, m));
    end(); // 타이머 몫. send가 자기 몫을 새로 잡았다
  }, 700));
}

/* ---------- 동작 ---------- */

export const actions = {
  setCfg(section: ConfigSection, patch: Record<string, unknown>) {
    overlay({ configOverride: patchOverride(cur.configOverride(), section, patch) });
    void send(() => patchConfigAction(section, patch));
  },
  /** 판정 기준·모듈 초기화 (고객·메모·관심은 유지) */
  resetConfigAndModules() {
    store.remove('modules');
    update({ modules: {} });
    overlay({ configOverride: {} });
    void send(() => resetConfigAction());
  },

  /** 새 고객을 만들고 ID를 돌려준다 (실패하면 null) */
  async createClient(): Promise<string | null> {
    const r = await send(() => createClientAction());
    return r && r.ok ? r.id : null;
  },
  /** patch: 서버에 보낼 값. shown: 응답 전에 화면에만 먼저 보여 줄 값 (없으면 patch) */
  updateClient(id: string, patch: Partial<Client> & { consent?: boolean }, shown: Partial<Client> = patch) {
    overlay({ clients: cur.clients().map((c) => (c.id === id ? { ...c, ...shown } : c)) });
    void send(async () => {
      const r = await updateClientAction(id, versions.get(id) ?? 1, patch);
      if (r.ok) versions.set(id, r.version);
      return r;
    });
  },
  deleteClient(id: string) {
    overlay({ clients: cur.clients().filter((c) => c.id !== id) });
    return send(() => deleteClientAction(id));
  },
  setActiveClient(id: string | null) {
    overlay({ activeClientId: id || null });
    void send(() => setActiveClientAction(id || null));
  },

  toggleFav(id: string) {
    const f = [...cur.favs()];
    const i = f.indexOf(id);
    if (i >= 0) f.splice(i, 1); else f.push(id);
    overlay({ favs: f });
    void send(() => setFavoriteAction(id, i < 0));
  },

  saveMemo(id: string, m: Memo) {
    overlay({ memo: { ...cur.memo(), [id]: m } });
    sendMemoLater(id);
  },

  clearError() {
    update({ error: null });
  },

  /* ---- 이 기기에만 저장 ---- */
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
