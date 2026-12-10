import type { Metadata, Viewport } from 'next';
import { Noto_Sans_KR } from 'next/font/google';
import type { ReactNode } from 'react';
import AppShell from '@/components/AppShell';
import { CONFIG } from '@/lib/config';
import { AppStateProvider } from '@/lib/state/AppStateProvider';
import './globals.css';

const notoSansKr = Noto_Sans_KR({
  weight: ['400', '500', '700'],
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-noto-sans-kr',
});

export const metadata: Metadata = {
  title: { template: `%s · ${CONFIG.appName}`, default: CONFIG.appName },
  description: '경매 컨설턴트 업무용 — 3단 게이트 판정, 예상 낙찰가 3안, 고객 예산 매칭',
};

export const viewport: Viewport = { width: 'device-width', initialScale: 1 };

/* 저장된 테마를 첫 화면을 그리기 전에 적용해 깜빡임을 막는다 (store.ts와 같은 키·JSON 형식) */
const THEME_SCRIPT = `(function(){try{var t=JSON.parse(localStorage.getItem('aw.v1.theme'));if(t==='light'||t==='dark')document.documentElement.setAttribute('data-theme',t);}catch(e){}})();`;

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="ko" className={notoSansKr.variable} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body>
        <AppStateProvider>
          <AppShell>{children}</AppShell>
        </AppStateProvider>
      </body>
    </html>
  );
}
