'use client';
import { useActionState } from 'react';
import { loginAction } from '@/server/actions/auth';

export default function LoginForm() {
  const [state, action, pending] = useActionState(loginAction, { error: '', email: '' });
  return (
    <form action={action} className="stack">
      <div className="field">
        <label htmlFor="login-email">이메일</label>
        <input id="login-email" name="email" type="email" autoComplete="username" required autoFocus defaultValue={state.email} />
      </div>
      <div className="field">
        <label htmlFor="login-password">비밀번호</label>
        <input id="login-password" name="password" type="password" autoComplete="current-password" required />
      </div>
      {state.error && <div className="notice warn" role="alert">{state.error}</div>}
      <button className="btn" type="submit" disabled={pending}>{pending ? '확인 중' : '로그인'}</button>
    </form>
  );
}
