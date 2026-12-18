/* =========================================================
   db/memory.ts — 메모리 저장소 (테스트와 로컬 미리보기용)
   서버를 끄면 사라진다. 운영에서는 쓰지 않는다.
   ========================================================= */
import type { Driver, Row, Where } from './types';

const copy = <T>(v: T): T => structuredClone(v);

function matches(row: Row, where?: Where): boolean {
  if (where?.eq && !Object.entries(where.eq).every(([k, v]) => row[k] === v)) return false;
  if (where?.in && !where.in.values.includes(row[where.in.col])) return false;
  if (where?.or && !where.or.some((c) => {
    const v = row[c.col];
    if ('eq' in c) return v === c.eq;
    const re = new RegExp('^' + c.like.split('*').map((x) => x.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/_/g, '.')).join('.*') + '$', 'is');
    return typeof v === 'string' && re.test(v);
  })) return false;
  if (where?.between) {
    const v = Number(row[where.between.col]);
    if (!(v >= where.between.min && v <= where.between.max)) return false;
  }
  if (where?.anyOf && !where.anyOf.some((w) => matches(row, w))) return false;
  return true;
}

export function createMemoryDriver(): Driver & { tables: Map<string, Row[]> } {
  const tables = new Map<string, Row[]>();
  const t = (name: string) => {
    if (!tables.has(name)) tables.set(name, []);
    return tables.get(name)!;
  };
  return {
    tables,
    async select(table, order, where) {
      return t(table).filter((r) => matches(r, where))
        .sort((a, b) => String(a[order] ?? '').localeCompare(String(b[order] ?? '')))
        .map(copy);
    },
    async insert(table, rows) {
      t(table).push(...rows.map(copy));
    },
    async upsert(table, rows, onConflict) {
      const keys = onConflict.split(',').map((s) => s.trim());
      const list = t(table);
      rows.forEach((row) => {
        const i = list.findIndex((r) => keys.every((k) => r[k] === row[k]));
        if (i >= 0) list[i] = { ...list[i], ...copy(row) }; else list.push(copy(row));
      });
    },
    async update(table, patch, eq) {
      let n = 0;
      t(table).forEach((r) => { if (matches(r, { eq })) { Object.assign(r, copy(patch)); n++; } });
      return n;
    },
    async remove(table, where) {
      const list = t(table);
      const keep = list.filter((r) => !matches(r, where));
      const n = list.length - keep.length;
      tables.set(table, keep);
      return n;
    },
  };
}
