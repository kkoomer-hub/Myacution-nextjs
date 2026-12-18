import type { ReactNode } from 'react';
import AppShell from '@/components/AppShell';
import { AppStateProvider } from '@/lib/state/AppStateProvider';
import { requireUser } from '@/server/auth/session';
import { loadWorkspace } from '@/server/services/workspace';

/** 업무 화면 공통 틀. 로그인을 확인하고, 물건·고객을 읽어 판정까지 끝낸 자료를 화면에 넘긴다. */
export default async function AppLayout({ children }: { children: ReactNode }) {
  const user = await requireUser();
  const workspace = await loadWorkspace(user.name);
  return (
    <AppStateProvider server={workspace}>
      <AppShell>{children}</AppShell>
    </AppStateProvider>
  );
}
