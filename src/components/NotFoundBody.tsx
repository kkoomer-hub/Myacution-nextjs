'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

/** 없는 주소 안내 — 없는 물건 ID면 목록으로, 그 밖에는 대시보드로 안내한다 */
export default function NotFoundBody() {
  const pathname = usePathname();
  if (pathname?.startsWith('/detail/')) {
    return <div className="empty">물건을 찾을 수 없습니다. <Link href="/list">목록으로</Link></div>;
  }
  return <div className="empty">페이지를 찾을 수 없습니다. <Link href="/">대시보드로</Link></div>;
}
