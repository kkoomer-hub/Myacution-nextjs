/* =========================================================
   db/types.ts — 저장소가 할 수 있는 일 (조회·추가·수정·삭제뿐이다)
   ========================================================= */

export type Row = Record<string, unknown>;

export interface Where {
  /** 모든 칸이 같은 줄 */
  eq?: Row;
  /** 칸 값이 목록 안에 있는 줄 */
  in?: { col: string; values: unknown[] };
  /** 칸 값이 min 이상 max 이하인 줄 (숫자) */
  between?: { col: string; min: number; max: number };
  /** 이 중 하나라도 맞는 줄. eq: 같은 값, like: 대소문자 무시 패턴 (*는 아무 글자 0개 이상) */
  or?: ({ col: string; eq: string } | { col: string; like: string })[];
  /** 이 조건 묶음 중 하나라도 맞는 줄 (묶음 안의 eq·between·or는 모두 맞아야 한다). 여러 번 읽을 것을 한 번에 읽을 때 */
  anyOf?: Pick<Where, 'eq' | 'between' | 'or'>[];
}

export interface Driver {
  /** 조건에 맞는 줄을 끝까지 읽는다. order: 순서를 정할 칸 (나눠 읽을 때 빠지는 줄이 없게) */
  select(table: string, order: string, where?: Where): Promise<Row[]>;
  insert(table: string, rows: Row[]): Promise<void>;
  /** 같은 키가 있으면 덮어쓰고 없으면 추가한다. onConflict: 키 칸 (쉼표로 구분) */
  upsert(table: string, rows: Row[], onConflict: string): Promise<void>;
  /** 조건에 맞는 줄을 고치고, 고친 줄 수를 돌려준다 */
  update(table: string, patch: Row, eq: Row): Promise<number>;
  remove(table: string, where: Where): Promise<number>;
}
