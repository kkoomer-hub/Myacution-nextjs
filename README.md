# 경매 워크벤치

경매 컨설턴트 개인 업무용 사이트. Next.js 16 (App Router, TypeScript)로 만든 **정적 사이트**라 서버·DB 없이 동작하고, 데이터는 이 브라우저의 localStorage에 저장된다.

기획 배경, 3사 분석, 판단 로직, 디자인 결정, 검증 결과는 [docs/기획-구현-계획서.md](docs/기획-구현-계획서.md), Next.js 이전 계획은 [docs/plan.md](docs/plan.md)에 있다.

## 실행

Node.js 20.9 이상이 필요하다.

```bash
npm install
npm run dev        # 개발 서버 → http://localhost:3000
```

### 지도 키 (카카오맵)
지도 기능을 쓰려면 프로젝트 맨 위 폴더에 `.env.local` 파일을 만들고 카카오 JavaScript 키를 넣는다. 파일은 git에 올라가지 않는다.

```
NEXT_PUBLIC_KAKAO_MAP_KEY=카카오_JavaScript_키
```

- 키는 [카카오디벨로퍼스](https://developers.kakao.com/console/app) → 앱 → **[카카오맵] > [사용 설정]을 ON** → **[앱] > [플랫폼 키] > JavaScript 키 클릭 → [JavaScript SDK 도메인]**에 사이트 주소를 등록해야 동작한다. 개발용은 `http://localhost:3000`, 배포하면 배포 주소도 추가한다.
- 키가 없거나 도메인이 등록되지 않으면 지도 자리에 안내문만 나오고 나머지 화면은 그대로 쓴다.
- 키는 빌드 때 코드에 들어간다. 키를 바꾸면 개발 서버를 다시 켜거나 다시 빌드한다.
- **배포(Vercel)**: `.env.local`은 git에 올라가지 않으므로 Vercel 프로젝트 → Settings → Environment Variables 에 같은 이름(`NEXT_PUBLIC_KAKAO_MAP_KEY`)으로 넣고 다시 배포한다. 카카오 콘솔의 JavaScript SDK 도메인에 `https://myacution-nextjs.vercel.app` 도 등록한다.

> 예전처럼 `index.html`을 더블클릭해서는 열리지 않는다. 개발 중에는 `npm run dev`, 배포본은 아래처럼 `out/` 폴더를 웹서버로 연다.

## 배포

```bash
npm run build      # 정적 파일을 out/ 폴더에 만든다 (화면 6개 + 물건 상세 15개)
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
- **예상 낙찰가 3안** — 축소추정 모델 v3, 68% 예측구간, 입찰가별 낙찰확률, 수익성 한계선. 금액 축 위에 3안·내 입찰가·최저가·수익한계·시세를 함께 그린 차트
- **차트 (Recharts)** — 예상 낙찰가 수직선, 실거래 점 그래프(시세 계산 구간·시세선), 낙찰사례 분포(적용 낙찰가율), 대시보드 점수 세 칸 막대(가격·환금성·리스크). 표는 각 카드의 '표로 보기'에 있다
- **고객 예산 매칭** — LTV·방공제·낙찰가 80%·시가구간 캡·DSR로 대출 한도와 최대 입찰가 산출
- **지도 (카카오맵)** — 왼쪽 메뉴 **지도 검색**(화면 전체 지도 + 물건 목록 + 로드뷰 나란히 보기 + 전체 화면), 물건 목록의 '지도' 보기, 물건 상세의 위치·로드뷰 카드. 로드뷰를 열면 지도에 보는 위치·방향 아이콘이 함께 움직이고, 아이콘을 끌거나 파란 길을 눌러 위치를 옮긴다. 목록 지도·상세 카드는 설정 화면에서 끌 수 있다

## 어디를 고치면 되나
| 바꾸고 싶은 것 | 파일 |
|---|---|
| 배제/주의 권리, 가격 기준, 부대비용, 대출 기준, 모델 수치 | `src/lib/config.ts` (또는 사이트의 **설정** 화면) |
| 물건 데이터 | `src/lib/data/properties.ts` (현재 가상 샘플 15건) |
| 물건 위치(좌표) | `src/lib/data/geo.ts` (샘플은 법정동 중심 좌표) |
| 지도 화면 | `src/components/map/` · SDK 불러오기 `src/lib/kakao.ts` |
| 차트 | `src/components/charts/` (색은 `globals.css` 토큰, 점수 3색은 `--s1~--s3`) |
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
