import type { Metadata } from 'next';
import { Suspense } from 'react';
import Clients from '@/components/clients/Clients';

export const metadata: Metadata = { title: '고객 관리' };

export default function Page() {
  // useSearchParams(?id=)를 쓰므로 Suspense로 감싼다 (정적 내보내기 빌드 요건)
  return (
    <Suspense fallback={<div className="skeleton" aria-busy="true"><div className="sk" /></div>}>
      <Clients />
    </Suspense>
  );
}
