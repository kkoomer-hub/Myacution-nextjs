/* =========================================================
   csv.ts — CSV 읽기 (따옴표, 줄바꿈이 든 칸, 엑셀이 붙이는 BOM 처리)
   ========================================================= */

export function parseCsv(text: string): string[][] {
  const s = text.replace(/^﻿/, '');
  const rows: string[][] = [];
  let row: string[] = [], cell = '', quoted = false;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (quoted) {
      if (ch === '"' && s[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') { row.push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && s[i + 1] === '\n') i++;
      row.push(cell); cell = '';
      rows.push(row); row = [];
    } else cell += ch;
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((c) => c.trim() !== ''));
}

/** 첫 줄을 열 이름으로 보고, 줄마다 {열 이름: 값} 으로 바꾼다. line은 파일의 줄 번호(1부터) */
export function toRecords(text: string): { headers: string[]; records: { line: number; data: Record<string, string> }[] } {
  const rows = parseCsv(text);
  if (!rows.length) return { headers: [], records: [] };
  const headers = rows[0].map((h) => h.trim());
  const records = rows.slice(1).map((r, i) => {
    const data: Record<string, string> = {};
    headers.forEach((h, j) => { data[h] = (r[j] ?? '').trim(); });
    return { line: i + 2, data };
  });
  return { headers, records };
}
