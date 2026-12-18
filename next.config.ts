import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // 서버에서 실행한다 (로그인, DB 조회, 판정 계산). 정적 내보내기는 쓰지 않는다.
  experimental: {
    // CSV 파일 올리기: 기본 1MB → 5MB (Vercel의 요청 한도는 4.5MB)
    serverActions: { bodySizeLimit: '5mb' },
  },
};

export default nextConfig;
