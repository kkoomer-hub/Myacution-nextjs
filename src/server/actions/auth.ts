'use server';
/* =========================================================
   actions/auth.ts — 로그인·로그아웃 (로그인 전에도 부를 수 있는 유일한 동작)
   ========================================================= */
import { redirect } from 'next/navigation';
import * as auth from '../services/auth';

/** email: 틀렸을 때 이메일 칸을 다시 채워 주기 위한 값 (폼은 제출 뒤 비워진다) */
export interface LoginState { error: string; email: string }

export async function loginAction(_prev: LoginState, form: FormData): Promise<LoginState> {
  const email = String(form.get('email') ?? '').slice(0, 200);
  const password = String(form.get('password') ?? '').slice(0, 200);
  let res: Awaited<ReturnType<typeof auth.login>>;
  try {
    res = await auth.login(email, password);
  } catch (e) {
    console.error(e);
    return { error: '로그인을 처리하지 못했습니다. 서버 설정(DB 연결)을 확인하세요.', email };
  }
  if (!res.ok) return { error: res.error, email };
  redirect('/');
}

export async function logoutAction(): Promise<void> {
  await auth.logout();
  redirect('/login');
}
