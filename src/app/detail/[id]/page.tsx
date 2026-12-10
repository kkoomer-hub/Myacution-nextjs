import type { Metadata } from 'next';
import PropertyDetail from '@/components/detail/PropertyDetail';
import { PROPERTY_INDEX } from '@/lib/data/properties';

/* 정적 내보내기: 물건 ID는 빌드 때 정해지므로 상세 화면 15개를 미리 만든다.
   목록에 없는 ID는 404(not-found)로 간다. */
export const dynamicParams = false;

export function generateStaticParams() {
  return PROPERTY_INDEX.map(({ id }) => ({ id }));
}

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  return { title: PROPERTY_INDEX.find((x) => x.id === decodeURIComponent(id))?.complex || '물건 상세' };
}

export default async function Page({ params }: Props) {
  const { id } = await params;
  return <PropertyDetail id={decodeURIComponent(id)} />;
}
