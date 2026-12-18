import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import LoginForm from '@/components/login/LoginForm';
import { CONFIG } from '@/lib/config';
import { currentUser } from '@/server/auth/session';

export const metadata: Metadata = { title: '로그인' };

export default async function Page() {
  let signedIn = false;
  try {
    signedIn = !!(await currentUser());
  } catch {
    // DB에 연결하지 못해도 로그인 화면은 보여 준다 (오류는 로그인할 때 안내한다)
  }
  if (signedIn) redirect('/');
  return (
    <main className="login">
      <div className="card">
        <div className="brand"><span className="brand-mark">경</span><span>{CONFIG.appName}</span></div>
        <LoginForm />
      </div>
    </main>
  );
}
