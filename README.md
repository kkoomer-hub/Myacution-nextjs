# 경매 워크벤치

경매 컨설턴트 개인 업무용 사이트. Next.js 16 (App Router, TypeScript)로 만든 **정적 사이트**라 서버·DB 없이 동작하고, 데이터는 이 브라우저의 localStorage에 저장된다.

기획 배경, 3사 분석, 판단 로직, 디자인 결정, 검증 결과는 [docs/기획-구현-계획서.md](docs/기획-구현-계획서.md), Next.js 이전 계획은 [docs/plan.md](docs/plan.md)에 있다.

## 실행

Node.js 20.9 이상이 필요하다.

```bash
npm install
npm run dev        # 개발 서버 → http://localhost:3000
```

> 예전처럼 `index.html`을 더블클릭해서는 열리지 않는다. 개발 중에는 `npm run dev`, 배포본은 아래처럼 `out/` 폴더를 웹서버로 연다.

## 배포

```bash
npm run build      # 정적 파일을 out/ 폴더에 만든다 (화면 5개 + 물건 상세 15개)
npm start          # out/ 폴더를 로컬에서 확인 (npx serve out)
```

`out/` 폴더를 Vercel·GitHub Pages·사내 웹서버 등 정적 파일을 올릴 수 있는 곳 어디든 올리면 된다. Nginx라면 `try_files $uri $uri.html $uri/ =404;`로 `/list` → `list.html`을 찾게 한다.

예전 주소(`/#/detail/2025-10231`, `/#/clients/c1` 등)로 들어오면 새 주소로 자동으로 넘어간다.

## 점검

| 명령 | 내용 |
|---|---|
| `npm test` | 계산 엔진 테스트. `legacy/`의 기존 엔진과 새 엔진 출력을 샘플 15건 × 고객 8가지 × 기준일 4개 × 설정 3가지로 대조하고, 기존 검증값(고객 미선택 통과 3·주의 3·확인필요 3·배제 6)과 손계산을 확인한다 |
| `npm run lint` | ESLint (`next build`는 린트를 돌리지 않는다) |
| `npm run typecheck` | TypeScript 타입 검사 |

## 핵심 기능
- **3단 게이트 판정** — 권리 → 가격 → 자금 순으로 걸러 통과 / 주의 / 확인필요 / 배제
- **예상 낙찰가 3안** — 축소추정 모델 v3, 68% 예측구간, 입찰가별 낙찰확률, 수익성 한계선
- **고객 예산 매칭** — LTV·방공제·낙찰가 80%·시가구간 캡·DSR로 대출 한도와 최대 입찰가 산출

## 어디를 고치면 되나
| 바꾸고 싶은 것 | 파일 |
|---|---|
| 배제/주의 권리, 가격 기준, 부대비용, 대출 기준, 모델 수치 | `src/lib/config.ts` (또는 사이트의 **설정** 화면) |
| 물건 데이터 | `src/lib/data/properties.ts` (현재 가상 샘플 15건) |
| 고객 기본값 | `src/lib/data/clients.ts` (사이트에서 수정한 값이 우선) |
| 판정 로직 | `src/lib/engine/screen.ts` |
| 낙찰가·시세·부대비용 계산 | `src/lib/engine/estimate.ts` |
| 대출 한도 계산 | `src/lib/engine/loan.ts` |
| 위젯·컬럼 추가 | `src/lib/modules.ts`에 등록 후 `src/components/<화면>/`에서 그리기 |
| 화면 | `src/app/`(경로) · `src/components/`(화면 내용) |
| 저장·앱 상태 | `src/lib/store.ts` · `src/lib/state/` |
| 색·폰트·간격 | `src/app/globals.css` 맨 위 토큰 (DESIGN.md 기반, 폰트는 `src/app/layout.tsx`의 Noto Sans KR) |

## 저장
설정·고객·메모·관심물건은 이 브라우저의 localStorage에 `aw.v1.*` 키로 저장된다. 예전 사이트와 같은 키라서, 같은 주소(도메인)로 열면 예전에 저장한 값을 그대로 이어 쓴다. 다른 PC·브라우저와는 공유되지 않는다.

## 정적 내보내기 규칙
`output: 'export'`로 빌드하므로 아래 기능은 쓰지 않는다: Server Actions, Proxy(구 middleware), rewrites·redirects, ISR, `next/image` 기본 로더, Cache Components. 물건 상세 경로는 빌드 때 `generateStaticParams()`로 만든다. 실데이터를 붙여 ID를 빌드 때 알 수 없게 되면 `/detail?id=` 방식이나 서버 배포로 바꾼다.

`npm run build`는 끝에 `scripts/fix-export-segments.mjs`를 돌린다. Next.js 16.5가 Windows에서 프리페치용 파일 이름을 잘못 쓰는 문제(콘솔 404)를 바로잡는 후처리이며, macOS·Linux에서는 할 일이 없다.

## 주의
- 대출 기준은 2026-08-15 기준표 전사본이다. 토지거래허가구역 목록과 함께 최신 기준을 확인할 것.
- 감정가÷시세 보정 계수(a, b)는 동탄 표본값이라 기본으로 꺼 두었다. 수도권 사례 30건 이상으로 재적합한 뒤 켤 것.
- 상가·토지 대출은 고객 정보의 '비주택 대출 예상액(수동)'을 쓴다.
- `legacy/`는 결과 대조용 기존 사이트다. 대조가 더 필요 없으면 `legacy/`와 `tests/parity.test.ts`, `tests/legacy-loader.ts`를 함께 지운다.
