/* =========================================================
   proxy.ts — 로그인하지 않은 요청을 로그인 화면으로 보낸다
   여기서는 쿠키가 있는지만 본다. 쿠키가 진짜인지는 서버 코드의 requireUser()가
   DB로 확인한다 (화면 데이터와 모든 Server Action).
   ========================================================= */
import { NextResponse, type NextRequest } from 'next/server';
import { SESSION_COOKIE } from '@/lib/session-cookie';

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const hasCookie = request.cookies.has(SESSION_COOKIE);
  if (pathname === '/login') return NextResponse.next();
  if (!hasCookie) return NextResponse.redirect(new URL('/login', request.url));
  return NextResponse.next();
}

export const config = {
  // 정적 파일과 이미지 최적화 경로는 제외한다
  matcher: ['/((?!_next/static|_next/image|icon.svg|favicon.ico).*)'],
};
