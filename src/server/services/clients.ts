import 'server-only';
/* =========================================================
   services/clients.ts — 고객 등록·수정·삭제
   연락처는 암호화해서 저장한다. 주민등록번호·계좌번호는 받지 않는다.
   ========================================================= */
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { newClient } from '@/lib/data/clients';
import { encryptOrNull } from '../crypto';
import * as clientsRepo from '../repositories/clients';
import type { ClientRow } from '../repositories/clients';
import * as settingsRepo from '../repositories/settings';
import { nowIso } from '../time';
import { CONFLICT, UserError } from './errors';

const money = z.number().int().min(0).max(1e13);
const patchSchema = z.object({
  name: z.string().trim().min(1, '이름을 입력하세요.').max(50),
  phone: z.string().trim().max(30),
  email: z.union([z.literal(''), z.string().trim().email('이메일 형식이 올바르지 않습니다.').max(100)]),
  houseStatus: z.enum(['first', 'lowIncome', 'general', 'oneHouse']),
  income: money, coupleIncome: money, cash: money, annualDebtPay: money, nonHousingLoan: money,
  residence: z.boolean(),
  prefSido: z.array(z.string().max(10)).max(20),
  prefCats: z.array(z.enum(['apt', 'villa', 'shop', 'etc'])).max(4),
  note: z.string().max(2000),
  consent: z.boolean(), // 개인정보 수집·이용 동의를 받았는지
}).partial().strict();

export type ClientPatch = z.infer<typeof patchSchema>;

export async function createClient(): Promise<{ id: string }> {
  const id = randomUUID();
  const c = newClient(id);
  const now = nowIso();
  await clientsRepo.insertClient({
    id, name: c.name, phone_enc: null, email_enc: null,
    house_status: c.houseStatus, income: c.income, couple_income: c.coupleIncome, cash: c.cash,
    annual_debt_pay: c.annualDebtPay, non_housing_loan: c.nonHousingLoan, residence: c.residence,
    pref_sido: c.prefSido, pref_gu: [], pref_cats: c.prefCats, area_min: null, area_max: null, price_max: null,
    status: 'active', consent_at: null, note: '', version: 1, created_at: now, updated_at: now,
  });
  return { id };
}

export async function updateClient(id: string, version: number, patchRaw: unknown): Promise<{ version: number }> {
  const parsed = patchSchema.safeParse(patchRaw);
  if (!parsed.success) throw new UserError(parsed.error.issues[0]?.message || '입력 값이 올바르지 않습니다.');
  const p = parsed.data;
  const row: Partial<ClientRow> = { version: version + 1, updated_at: nowIso() };
  if (p.name !== undefined) row.name = p.name;
  if (p.phone !== undefined) row.phone_enc = encryptOrNull(p.phone);
  if (p.email !== undefined) row.email_enc = encryptOrNull(p.email);
  if (p.houseStatus !== undefined) row.house_status = p.houseStatus;
  if (p.income !== undefined) row.income = p.income;
  if (p.coupleIncome !== undefined) row.couple_income = p.coupleIncome;
  if (p.cash !== undefined) row.cash = p.cash;
  if (p.annualDebtPay !== undefined) row.annual_debt_pay = p.annualDebtPay;
  if (p.nonHousingLoan !== undefined) row.non_housing_loan = p.nonHousingLoan;
  if (p.residence !== undefined) row.residence = p.residence;
  if (p.prefSido !== undefined) row.pref_sido = p.prefSido;
  if (p.prefCats !== undefined) row.pref_cats = p.prefCats;
  if (p.note !== undefined) row.note = p.note;
  if (p.consent !== undefined) row.consent_at = p.consent ? nowIso() : null;

  const n = await clientsRepo.updateClient(id, version, row);
  if (n === 0) throw new UserError(CONFLICT);
  return { version: version + 1 };
}

export async function deleteClient(id: string): Promise<void> {
  const active = (await settingsRepo.listSettings()).find((s) => s.key === 'activeClient');
  if (active?.value === id) await settingsRepo.deleteSetting('activeClient');
  await clientsRepo.deleteClient(id);
}
