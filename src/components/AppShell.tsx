'use client';
/* =========================================================
   AppShell — 사이드바 · 상단바(화면 제목·판정 고객 선택기·오늘 날짜) · 모바일 메뉴 · 로그아웃
   ========================================================= */
import { LayoutDashboard, MapPinned, Menu, Search, Settings, Upload, Users, type LucideIcon } from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import { CONFIG } from '@/lib/config';
import { actions, useAppOrNull } from '@/lib/state/AppStateProvider';
import type { Property } from '@/lib/types';
import { logoutAction } from '@/server/actions/auth';
import { Select } from './ui/Select';

const NAV: { href: string; label: string; icon: LucideIcon }[] = [
  { href: '/', label: '대시보드', icon: LayoutDashboard },
  { href: '/list', label: '물건 검색', icon: Search },
  { href: '/map', label: '지도 검색', icon: MapPinned },
  { href: '/clients', label: '고객 관리', icon: Users },
  { href: '/imports', label: '자료 올리기', icon: Upload },
  { href: '/settings', label: '설정', icon: Settings },
];

/** 경로 → 화면 제목 */
export function titleFor(pathname: string, properties: Property[] = []): string {
  if (pathname === '/') return '대시보드';
  if (pathname === '/list') return '물건 검색';
  if (pathname === '/map') return '지도 검색';
  if (pathname === '/clients') return '고객 관리';
  if (pathname === '/settings') return '설정';
  if (pathname === '/design') return '디자인 시스템';
  if (pathname === '/imports') return '자료 올리기';
  if (pathname === '/properties/new') return '물건 등록';
  if (/^\/properties\/[^/]+\/edit$/.test(pathname)) return '물건 수정';
  const m = pathname.match(/^\/detail\/([^/]+)$/);
  if (m) {
    const id = decodeURIComponent(m[1]);
    const hit = properties.find((x) => x.id === id);
    return hit ? hit.complex : '물건 상세';
  }
  return '페이지를 찾을 수 없음';
}

/** 사이드바 하이라이트: 상세 화면에서는 '물건 검색'이 켜진다 */
function isActive(href: string, pathname: string): boolean {
  if (href === '/') return pathname === '/';
  if (href === '/list') return pathname === '/list' || pathname.startsWith('/detail/') || pathname.startsWith('/properties/');
  if (href === '/settings') return pathname === '/settings' || pathname === '/design';
  return pathname === href;
}

/** 예전 해시 주소(#/detail/…)를 새 경로로 바꾼다 */
export function legacyHashToPath(hash: string): string | null {
  if (!hash.startsWith('#/')) return null;
  const [name, ...rest] = hash.replace(/^#\/?/, '').split('/');
  const param = rest[0] ? decodeURIComponent(rest[0]) : '';
  switch (name) {
    case '': case 'dashboard': return '/';
    case 'list': return '/list';
    case 'detail': return param ? `/detail/${encodeURIComponent(param)}` : '/list';
    case 'clients': return param ? `/clients?id=${encodeURIComponent(param)}` : '/clients';
    case 'settings': return '/settings';
    default: return '/';
  }
}

export default function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const data = useAppOrNull();
  const [navOpen, setNavOpen] = useState(false);

  // 화면을 옮기면 모바일 메뉴를 닫는다 (렌더 중 상태 보정)
  const [prevPath, setPrevPath] = useState(pathname);
  if (pathname !== prevPath) {
    setPrevPath(pathname);
    setNavOpen(false);
  }

  // 화면을 옮기면 맨 위로
  useEffect(() => { window.scrollTo(0, 0); }, [pathname]);

  // 예전 북마크(#/…) → 새 경로
  useEffect(() => {
    const to = legacyHashToPath(window.location.hash);
    if (to) router.replace(to);
  }, [router]);

  // 테마 적용 (첫 화면은 layout의 인라인 스크립트가 이미 적용)
  const theme = data?.theme;
  useEffect(() => {
    if (!theme) return;
    if (theme === 'system') document.documentElement.removeAttribute('data-theme');
    else document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  const today = data?.today;
  const todayLabel = today
    ? `오늘 ${today.getFullYear()}.${String(today.getMonth() + 1).padStart(2, '0')}.${String(today.getDate()).padStart(2, '0')}`
    : '';
  const activeId = data && data.clients.some((c) => c.id === data.activeClientId) ? data.activeClientId! : '';

  return (
    <div
      className={`app${navOpen ? ' nav-open' : ''}`}
      onClick={(e) => { if ((e.target as HTMLElement).classList.contains('app')) setNavOpen(false); }}
    >
      <aside className="sidebar" aria-label="메뉴">
        <div className="brand"><span className="brand-mark">경</span><span>{CONFIG.appName}</span></div>
        <nav className="nav">
          {NAV.map(({ href, label, icon: Icon }) => {
            const active = isActive(href, pathname);
            return (
              <Link key={href} href={href} className={active ? 'active' : undefined} aria-current={active ? 'page' : undefined}>
                <Icon aria-hidden="true" />{label}
              </Link>
            );
          })}
        </nav>
        <div className="sidebar-foot">
          {data && <div className="who">{data.userName}</div>}
          <form action={logoutAction}><button type="submit" className="btn btn-sm btn-ghost">로그아웃</button></form>
        </div>
      </aside>

      <div className="main">
        <header className="topbar">
          <button className="icon-btn menu-btn" aria-label="메뉴 열기" aria-expanded={navOpen} onClick={() => setNavOpen((v) => !v)}>
            <Menu size={20} aria-hidden="true" />
          </button>
          <h1 id="page-title">{titleFor(pathname, data?.sample.properties)}</h1>
          <span className="spacer" />
          {data?.saving && <span className="small muted" role="status">저장 중</span>}
          <label htmlFor="client-picker" className="small muted" style={{ whiteSpace: 'nowrap' }}>판정 고객</label>
          <Select
            id="client-picker"
            value={activeId}
            disabled={!data}
            onChange={(v) => actions.setActiveClient(v)}
            options={[{ value: '', label: '고객 미선택 (자금 게이트 생략)' }, ...(data?.clients ?? []).map((c) => ({ value: c.id, label: c.name }))]}
          />
          <span className="today">{todayLabel}</span>
        </header>
        <main className="view">
          {data?.error && (
            <div className="notice warn save-error" role="alert">
              {data.error} <button className="btn btn-sm btn-outline" onClick={() => actions.clearError()}>닫기</button>
            </div>
          )}
          {data ? children : <Skeleton />}
        </main>
      </div>
    </div>
  );
}

function Skeleton() {
  return (
    <div className="skeleton" aria-busy="true" aria-label="불러오는 중">
      <div className="sk short" />
      <div className="sk" />
      <div className="sk" />
    </div>
  );
}
