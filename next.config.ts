import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // 정적 내보내기: `next build` 결과가 out/ 폴더에 생긴다. 서버 기능(Server Actions·Proxy 등)은 쓰지 않는다.
  output: 'export',
};

export default nextConfig;
