import type { Metadata } from 'next';
import PropertyList from '@/components/list/PropertyList';

export const metadata: Metadata = { title: '물건 검색' };

export default function Page() {
  return <PropertyList />;
}
