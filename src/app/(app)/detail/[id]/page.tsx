import type { Metadata } from 'next';
import PropertyDetail from '@/components/detail/PropertyDetail';

export const metadata: Metadata = { title: '물건 상세' };

type Props = { params: Promise<{ id: string }> };

export default async function Page({ params }: Props) {
  const { id } = await params;
  return <PropertyDetail id={decodeURIComponent(id)} />;
}
