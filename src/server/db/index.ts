import 'server-only';
/* =========================================================
   db/index.ts — 저장소 고르기. repositories 폴더에서만 쓴다.
   기본은 Supabase. DB_DRIVER=memory 이면 메모리 저장소(로컬 미리보기, 샘플 데이터).
   ========================================================= */
import { memoryDbEnabled } from '../env';
import { seedMemory } from './dev-seed';
import { createMemoryDriver } from './memory';
import { supabaseDriver } from './supabase';
import type { Driver } from './types';

const g = globalThis as { __awMemoryDb?: Driver };

/** 샘플을 다 넣은 뒤에 요청을 처리하도록 감싼다 */
function seeded(): Driver {
  const raw = createMemoryDriver();
  // DEV_SEED=0 이면 빈 상태로 시작한다 (테스트)
  const ready = process.env.DEV_SEED === '0' ? Promise.resolve() : seedMemory(raw);
  return {
    select: async (...a) => { await ready; return raw.select(...a); },
    insert: async (...a) => { await ready; return raw.insert(...a); },
    upsert: async (...a) => { await ready; return raw.upsert(...a); },
    update: async (...a) => { await ready; return raw.update(...a); },
    remove: async (...a) => { await ready; return raw.remove(...a); },
  };
}

export function db(): Driver {
  if (!memoryDbEnabled()) return supabaseDriver;
  if (!g.__awMemoryDb) g.__awMemoryDb = seeded(); // 개발 서버가 코드를 다시 읽어도 유지
  return g.__awMemoryDb;
}
