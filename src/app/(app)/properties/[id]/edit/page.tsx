import type { Metadata } from 'next';
import Link from 'next/link';
import PropertyForm from '@/components/properties/PropertyForm';
import { requireUser } from '@/server/auth/session';
import { getPropertyInput } from '@/server/services/properties';

export const metadata: Metadata = { title: '물건 수정' };

type Props = { params: Promise<{ id: string }> };

export default async function Page({ params }: Props) {
  await requireUser();
  const { id } = await params;
  const found = await getPropertyInput(decodeURIComponent(id));
  if (!found) return <div className="empty">물건을 찾을 수 없습니다. <Link href="/list">목록으로</Link></div>;
  return <PropertyForm id={decodeURIComponent(id)} initial={found.input} reviewVersion={found.reviewVersion} />;
}
