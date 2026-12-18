/* =========================================================
   errors.ts — 사용자에게 그대로 보여 줘도 되는 오류
   ========================================================= */
export class UserError extends Error {}
export const CONFLICT = '다른 곳에서 먼저 수정했습니다. 화면을 새로 고친 뒤 다시 시도하세요.';

export type Result<T = object> = ({ ok: true } & T) | { ok: false; error: string };

/** Server Action 공통 처리: 예상한 오류는 문구로 돌려주고, 나머지는 기록만 하고 일반 문구를 낸다 */
export async function run<T extends object>(fn: () => Promise<T>): Promise<Result<T>> {
  try {
    return { ok: true, ...(await fn()) };
  } catch (e) {
    if (e instanceof UserError) return { ok: false, error: e.message };
    // redirect() 등 Next.js가 쓰는 신호는 그대로 올려 보낸다
    if (e && typeof e === 'object' && 'digest' in e && String((e as { digest: unknown }).digest).startsWith('NEXT_')) throw e;
    console.error(e);
    return { ok: false, error: '저장하지 못했습니다. 잠시 뒤 다시 시도하세요.' };
  }
}
