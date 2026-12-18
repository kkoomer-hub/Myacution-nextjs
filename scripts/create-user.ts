/* =========================================================
   create-user.ts — 로그인 계정 만들기 / 비밀번호 바꾸기
   회원가입 화면이 없으므로 계정은 이 명령으로만 만든다.

   사용법:  npm run user:create -- <이메일> <이름>
            (비밀번호는 실행하면 물어본다. 화면에 보이지 않는다)
   필요:    .env.local 의 SUPABASE_URL, SUPABASE_SECRET_KEY
   이미 있는 이메일이면 비밀번호만 새로 바꾸고, 잠금을 풀고, 기존 로그인을 모두 끊는다.
   ========================================================= */
import { randomUUID } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import { hashPassword, passwordProblem } from '../src/server/auth/password';

function ask(question: string): Promise<string> {
  return new Promise((resolve) => {
    const stdin = process.stdin;
    process.stdout.write(question);
    if (!stdin.isTTY) { // 파이프로 넘긴 경우
      let buf = '';
      stdin.setEncoding('utf8');
      stdin.on('data', (c) => { buf += c; });
      stdin.on('end', () => resolve(buf.split(/\r?\n/)[0]));
      return;
    }
    let value = '';
    stdin.setRawMode(true); stdin.resume(); stdin.setEncoding('utf8');
    const onData = (ch: string) => {
      if (ch === '\r' || ch === '\n' || ch === '\u0004') {
        stdin.setRawMode(false); stdin.pause(); stdin.off('data', onData);
        process.stdout.write('\n'); resolve(value);
      } else if (ch === '\u0003') { process.stdout.write('\n'); process.exit(1); }
      else if (ch === '\u007f' || ch === '\b') value = value.slice(0, -1);
      else value += ch;
    };
    stdin.on('data', onData);
  });
}

async function main() {
  const [emailRaw, ...nameParts] = process.argv.slice(2);
  const email = (emailRaw || '').trim().toLowerCase();
  const name = nameParts.join(' ').trim();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || !name) {
    console.error('사용법: npm run user:create -- <이메일> <이름>');
    process.exit(1);
  }
  const url = process.env.SUPABASE_URL, key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) {
    console.error('.env.local 에 SUPABASE_URL 과 SUPABASE_SECRET_KEY 를 먼저 넣어 주세요.');
    process.exit(1);
  }

  const password = await ask('비밀번호 (10자 이상): ');
  const problem = passwordProblem(password);
  if (problem) { console.error(problem); process.exit(1); }
  if (process.stdin.isTTY && (await ask('비밀번호 다시 입력: ')) !== password) {
    console.error('두 번 입력한 비밀번호가 다릅니다.');
    process.exit(1);
  }

  // 주소 뒤에 /rest/v1/ 같은 경로가 붙어 있어도 프로젝트 주소만 쓴다
  const sb = createClient(new URL(url).origin, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const password_hash = await hashPassword(password);
  const found = await sb.from('users').select('id').eq('email', email).maybeSingle();
  if (found.error) throw new Error(found.error.message);

  if (found.data) {
    const id = found.data.id as string;
    const up = await sb.from('users').update({ name, password_hash, failed_count: 0, locked_until: null }).eq('id', id);
    if (up.error) throw new Error(up.error.message);
    const del = await sb.from('sessions').delete().eq('user_id', id);
    if (del.error) throw new Error(del.error.message);
    console.log(`비밀번호를 바꿨습니다: ${email} (기존 로그인은 모두 끊었습니다)`);
  } else {
    const ins = await sb.from('users').insert({
      id: randomUUID(), email, name, password_hash, failed_count: 0, locked_until: null, created_at: new Date().toISOString(),
    });
    if (ins.error) throw new Error(ins.error.message);
    console.log(`계정을 만들었습니다: ${email}`);
  }
}

main().catch((e) => {
  console.error('실패:', e instanceof Error ? e.message : e);
  console.error('테이블을 아직 만들지 않았다면 supabase/migrations/001_core.sql 을 먼저 실행하세요.');
  process.exitCode = 1; // 바로 끊으면 윈도우에서 연결 정리 중 오류 문구가 뜬다
});
