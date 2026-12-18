import type { Metadata } from 'next';
import NotFoundBody from '@/components/NotFoundBody';

export const metadata: Metadata = { title: '페이지를 찾을 수 없음' };

export default function NotFound() {
  return <main className="view"><NotFoundBody /></main>;
}
