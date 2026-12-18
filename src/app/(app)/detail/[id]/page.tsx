import type { Metadata } from 'next';
import PropertyDetail from '@/components/detail/PropertyDetail';

export const metadata: Metadata = { title: '물건 상세' };

// 이 화면의 서버 작업(노션 가져오기·위치 찾기·국토부 실거래 조회)은 오래 걸릴 수 있다
export const maxDuration = 300;

type Props = { params: Promise<{ id: string }> };

export default async function Page({ params }: Props) {
  const { id } = await params;
  return <PropertyDetail id={decodeURIComponent(id)} />;
}
