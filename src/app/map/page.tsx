import type { Metadata } from 'next';
import MapSearch from '@/components/map/MapSearch';

export const metadata: Metadata = { title: '지도 검색' };

export default function Page() {
  return <MapSearch />;
}
