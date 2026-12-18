import path from 'node:path';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, 'src'),
      // 'server-only'는 Next.js 밖에서 불러오면 오류를 낸다. 테스트에서는 빈 모듈로 바꾼다.
      'server-only': path.resolve(import.meta.dirname, 'tests/stubs/server-only.ts'),
    },
  },
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
    // 서버 테스트는 메모리 저장소를 빈 상태로 쓴다 (Supabase에 접속하지 않는다)
    env: { DB_DRIVER: 'memory', DEV_SEED: '0', PII_ENCRYPTION_KEY: 'MDEyMzQ1Njc4OWFiY2RlZjAxMjM0NTY3ODlhYmNkZWY=' },
  },
});
