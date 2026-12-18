import type { Metadata } from 'next';
import PropertyForm from '@/components/properties/PropertyForm';
import { requireUser } from '@/server/auth/session';

export const metadata: Metadata = { title: '물건 등록' };

export default async function Page() {
  await requireUser();
  return <PropertyForm />;
}
