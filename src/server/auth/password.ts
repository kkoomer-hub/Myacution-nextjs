/* =========================================================
   password.ts — 비밀번호 해시 (Node 내장 scrypt)
   저장 형식: scrypt$N$r$p$<salt>$<hash>  (salt·hash는 base64url)
   계정 생성 스크립트(scripts/create-user.ts)도 이 파일을 쓴다.
   ========================================================= */
import { randomBytes, scrypt as scryptCb, timingSafeEqual, type ScryptOptions } from 'node:crypto';

const N = 16384, R = 8, P = 1, KEYLEN = 64;

function scrypt(password: string, salt: Buffer, keylen: number, opts: ScryptOptions): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scryptCb(password.normalize('NFKC'), salt, keylen, opts, (err, key) => (err ? reject(err) : resolve(key)));
  });
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const hash = await scrypt(password, salt, KEYLEN, { N, r: R, p: P });
  return ['scrypt', N, R, P, salt.toString('base64url'), hash.toString('base64url')].join('$');
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [algo, n, r, p, salt, hash] = stored.split('$');
  if (algo !== 'scrypt' || !salt || !hash) return false;
  const want = Buffer.from(hash, 'base64url');
  const got = await scrypt(password, Buffer.from(salt, 'base64url'), want.length, { N: +n, r: +r, p: +p });
  return got.length === want.length && timingSafeEqual(got, want);
}

/** 비밀번호 규칙: 10자 이상 */
export function passwordProblem(password: string): string | null {
  if (password.length < 10) return '비밀번호는 10자 이상이어야 합니다.';
  if (password.length > 200) return '비밀번호가 너무 깁니다.';
  return null;
}
