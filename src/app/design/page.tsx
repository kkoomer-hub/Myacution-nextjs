import type { Metadata } from 'next';
import DesignSystem from '@/components/design/DesignSystem';

export const metadata: Metadata = { title: '디자인 시스템' };

export default function Page() {
  return <DesignSystem />;
}
