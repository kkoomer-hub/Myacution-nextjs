/* =========================================================
   crypto.ts — 전화번호·이메일 암호화 (AES-256-GCM)
   저장 형식: v1.<iv>.<tag>.<암호문>  (각각 base64url)
   키: PII_ENCRYPTION_KEY = 32바이트를 base64로 적은 값. 잃어버리면 복구할 수 없다.
   ========================================================= */
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

function key(): Buffer {
  const raw = process.env.PII_ENCRYPTION_KEY;
  if (!raw) throw new Error('환경변수 PII_ENCRYPTION_KEY 가 없습니다. 연락처를 저장하려면 필요합니다.');
  const k = Buffer.from(raw, 'base64');
  if (k.length !== 32) throw new Error('PII_ENCRYPTION_KEY 는 32바이트를 base64로 적은 값이어야 합니다.');
  return k;
}

export function encrypt(plain: string): string {
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', key(), iv);
  const body = Buffer.concat([c.update(plain, 'utf8'), c.final()]);
  return ['v1', iv.toString('base64url'), c.getAuthTag().toString('base64url'), body.toString('base64url')].join('.');
}

export function decrypt(stored: string): string {
  const [v, iv, tag, body] = stored.split('.');
  if (v !== 'v1' || !iv || !tag || body == null) throw new Error('암호화 형식이 올바르지 않습니다.');
  const d = createDecipheriv('aes-256-gcm', key(), Buffer.from(iv, 'base64url'));
  d.setAuthTag(Buffer.from(tag, 'base64url'));
  return Buffer.concat([d.update(Buffer.from(body, 'base64url')), d.final()]).toString('utf8');
}

/** 빈 값은 저장하지 않는다 */
export const encryptOrNull = (plain: string | null | undefined): string | null =>
  plain && plain.trim() ? encrypt(plain.trim()) : null;

export const decryptOrEmpty = (stored: string | null | undefined): string => (stored ? decrypt(stored) : '');
