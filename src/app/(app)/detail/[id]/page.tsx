import type { Metadata } from 'next';
import PropertyDetail from '@/components/detail/PropertyDetail';
import { requireUser } from '@/server/auth/session';
import { propertyTrades } from '@/server/services/workspace';

export const metadata: Metadata = { title: '물건 상세' };

// 이 화면의 서버 작업(노션 가져오기·위치 찾기·국토부 실거래 조회)은 오래 걸릴 수 있다
export const maxDuration = 300;

type Props = { params: Promise<{ id: string }> };

export default async function Page({ params }: Props) {
  await requireUser();
  const id = decodeURIComponent((await params).id);
  // 실거래 목록은 화면 공통 자료에서 빠져 있으므로 이 물건 것만 따로 읽는다
  const trades = await propertyTrades(id);
  return <PropertyDetail id={id} trades={trades} />;
}
