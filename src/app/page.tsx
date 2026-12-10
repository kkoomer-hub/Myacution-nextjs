import type { Metadata } from 'next';
import Dashboard from '@/components/dashboard/Dashboard';
import { CONFIG } from '@/lib/config';

// 같은 세그먼트의 layout title.template은 적용되지 않으므로 전체 제목을 적는다
export const metadata: Metadata = { title: { absolute: `대시보드 · ${CONFIG.appName}` } };

export default function Page() {
  return <Dashboard />;
}
