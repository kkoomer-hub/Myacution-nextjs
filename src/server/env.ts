import 'server-only';
/* =========================================================
   env.ts — 서버 환경변수를 읽는 곳. 값이 없으면 무엇이 빠졌는지 알려 준다.
   ========================================================= */

export function env(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`환경변수 ${name} 이(가) 없습니다. .env.local 또는 배포 환경에 넣어 주세요.`);
  return v;
}

export const optionalEnv = (name: string): string | null => process.env[name] || null;

export const isProduction = process.env.NODE_ENV === 'production';

/** 개발용 메모리 DB를 쓰는지 (DB_DRIVER=memory). 운영에서는 쓸 수 없다. */
export function memoryDbEnabled(): boolean {
  if (process.env.DB_DRIVER !== 'memory') return false;
  if (isProduction && process.env.ALLOW_MEMORY_DB !== '1') {
    throw new Error('DB_DRIVER=memory 는 운영에서 쓸 수 없습니다.');
  }
  return true;
}
