# 경매 워크벤치 — Next.js 이전 작업 계획

작성일 2026-12-10 · 대상: 현재 저장소(`MyAuction`)의 순수 HTML/CSS/JS 사이트 전체

## 0. 목표와 원칙

- 현재 사이트의 **모든 화면·계산·저장 기능을 빠짐없이** Next.js로 옮긴다. 기능 추가·로직 변경은 이전이 끝난 뒤에 한다.
- 판정 결과는 **한 건도 달라지면 안 된다.** 기존 엔진과 새 엔진의 출력을 자동으로 대조해 검증한다 (6장).
- Next.js는 공식 문서 기준 **최신 안정 버전 16.5.x**를 쓴다 (npm `next@latest` = 16.5.1, 2026-12-10 확인).
- 서버·DB 없이 동작하는 지금 구조(브라우저 localStorage 저장)는 그대로 유지한다.

## 1. 공식 문서에서 확인한 기준 (Next.js 16.5)

| 항목 | 내용 | 출처 |
|---|---|---|
| 최신 버전 | Next.js 16.5 (2026-12-02 발표), npm 최신 16.5.1 | [blog/next-16-5](https://nextjs.org/blog/next-16-5) |
| Node.js | **20.9 이상** 필요 (현재 PC는 v24.13.0 → 충족) | [installation](https://nextjs.org/docs/app/getting-started/installation) |
| TypeScript | 5.1.0 이상 | 같은 문서 |
| 라우터 | App Router (`app/` 폴더, `page.tsx`·`layout.tsx`) | [project-structure](https://nextjs.org/docs/app/getting-started/project-structure) |
| 번들러 | Turbopack이 기본 (설정 불필요) | [blog/next-16](https://nextjs.org/blog/next-16) |
| React | App Router는 React 19 기반 canary 사용, `react`·`react-dom`은 package.json에 명시 | installation |
| 린트 | `next lint` 삭제됨, `next build`가 린트를 돌리지 않음 → `eslint` 직접 실행 | blog/next-16 |
| 서버/클라이언트 | 기본은 Server Component. `localStorage`·`window`·이벤트·상태는 `'use client'` 필요 | [server-and-client-components](https://nextjs.org/docs/app/getting-started/server-and-client-components) |
| 정적 내보내기 | `next.config`에 `output: 'export'` → `next build` 결과가 `out/` 폴더. 동적 라우트는 `generateStaticParams()` 필수 | [static-exports](https://nextjs.org/docs/app/guides/static-exports) |
| 정적 내보내기 제약 | Server Actions·Proxy(구 middleware)·rewrites·redirects·ISR·기본 이미지 로더·Cache Components 사용 불가 | static-exports |
| 폰트 | `next/font/google`으로 빌드 시 자체 호스팅 | [fonts](https://nextjs.org/docs/app/getting-started/fonts) |
| CSS | 전역 CSS는 `app/layout.tsx`에서 import, 부분 스타일은 `*.module.css` | [css](https://nextjs.org/docs/app/getting-started/css) |
| 16.0에서 바뀐 점 | `middleware.ts` → `proxy.ts`, `params`·`searchParams`는 `await` 필수, 자동 `scroll-behavior: smooth` 제거 | blog/next-16 |
| SPA 이전 가이드 | 클라이언트 전용 앱은 `output: 'export'` + 클라이언트 컴포넌트로 옮기는 방식 안내 | [migrating/from-vite](https://nextjs.org/docs/app/guides/migrating/from-vite) |

## 2. 주요 결정 사항

| 결정 | 선택 | 이유 |
|---|---|---|
| 언어 | **TypeScript** | 물건·고객·설정 데이터 구조가 복잡해 타입으로 실수를 막는다 |
| 배포 방식 | **정적 내보내기** (`output: 'export'`) | 서버 기능을 쓰지 않으므로 `out/` 폴더만 어디든(Vercel·GitHub Pages·사내 서버) 올리면 된다 |
| 스타일 | **기존 CSS 3개를 전역 CSS로 그대로 이전**, Tailwind 미사용 | 디자인 토큰·다크모드·반응형이 이미 완성돼 있어 다시 만들 이유가 없다. create-next-app 기본값의 Tailwind는 끈다 |
| 폰트 | `next/font/google`의 `Noto_Sans_KR` (400·500·700) | 지금은 Google Fonts를 링크로 불러오는데, 빌드 때 내려받아 같이 배포되므로 외부 요청이 사라진다 |
| 아이콘 | `lucide-react` 패키지 | 지금 `js/core/icons.js`에 옮겨 둔 Lucide 아이콘의 React 공식 패키지 |
| 상태·저장 | React Context + localStorage (외부 상태 라이브러리 없음) | 저장 키(`aw.v1.*`)를 그대로 써서 **기존에 저장된 고객·메모·설정을 이어서 쓴다** |
| 린트 | ESLint (create-next-app 기본) | |
| 테스트 | Vitest (계산 엔진 단위 테스트 + 기존/신규 결과 대조) | |
| 작업 위치 | 같은 저장소의 `nextjs` 브랜치. 기존 파일은 `legacy/`로 옮겨 대조 검증에 쓰고, 완료 후 삭제 | 기존 사이트를 언제든 비교해 볼 수 있다 |

### 달라지는 점 (사용자가 알아야 할 것)

- **`index.html` 더블클릭으로는 더 이상 열리지 않는다.** 개발 중에는 `npm run dev`, 배포본은 `out/` 폴더를 웹서버에 올려서 연다.
- 주소가 해시(`#/list`)에서 일반 경로(`/list`)로 바뀐다. 예전 북마크(`#/detail/...`)는 자동으로 새 주소로 넘겨 준다 (3장).

## 3. 라우트 설계

| 기존 해시 | 새 경로 | 파일 | 비고 |
|---|---|---|---|
| `#/` , `#/dashboard` | `/` | `app/page.tsx` | 예전 해시 주소가 들어오면 새 경로로 바꿔 주는 처리 포함 |
| `#/list` | `/list` | `app/list/page.tsx` | |
| `#/detail/:id` | `/detail/[id]` | `app/detail/[id]/page.tsx` | 물건 ID는 빌드 때 정해지므로 `generateStaticParams()`로 15건을 미리 만든다 |
| `#/clients`, `#/clients/:id` | `/clients`, `/clients?id=c1` | `app/clients/page.tsx` | 고객은 브라우저에서 새로 추가되므로 빌드 때 ID를 알 수 없다 → 경로 대신 쿼리 문자열(`useSearchParams`) 사용 |
| `#/settings` | `/settings` | `app/settings/page.tsx` | |
| (없는 주소) | 404 | `app/not-found.tsx` | 기존에는 대시보드로 보냈다. 대시보드 링크가 있는 안내 화면으로 바꾼다 |

- 화면 제목(`page-title`)과 브라우저 탭 제목(`○○ · 경매 워크벤치`)은 공통 레이아웃에서 경로별로 표시한다.
- 상세 화면 제목은 단지명이다.
- 사이드바 메뉴는 현재 경로에 `active` 표시를 한다. 상세 화면에서는 "물건 검색"이 켜진다.
- 화면을 옮기면 맨 위로 스크롤하고, 모바일 메뉴는 닫는다.

## 4. 폴더 구조 (목표)

```
app/
  layout.tsx            ← <html>, 폰트, 전역 CSS, 테마 깜빡임 방지 스크립트, AppShell
  page.tsx              ← 대시보드
  list/page.tsx
  detail/[id]/page.tsx  ← generateStaticParams
  clients/page.tsx
  settings/page.tsx
  not-found.tsx
  globals.css           ← tokens.css + layout.css + components.css 이전
components/
  AppShell.tsx          ← 사이드바·상단바·고객 선택기·오늘 날짜·모바일 메뉴 ('use client')
  ui/                   ← VerdictBadge, Tag, RightTags, StarButton, Chip, Card, KvList …
  dashboard/ list/ detail/ clients/ settings/   ← 화면별 위젯·섹션
lib/
  config.ts             ← js/config.js (CONFIG, CATEGORIES, HOUSE_STATUS)
  types.ts              ← Property, Comp, Client, Config, Analysis, Gate, Plan …
  engine/estimate.ts    ← js/engine/estimate.js (순수 함수)
  engine/loan.ts        ← js/engine/loan.js
  engine/screen.ts      ← js/engine/screen.js
  data/properties.ts    ← 샘플 생성기 (오늘 기준, 브라우저에서 실행)
  data/clients.ts
  format.ts             ← js/core/ui.js의 won·wonFull·pct·pyeong·dday·dateLabel
  store.ts              ← js/core/store.js (aw.v1. 접두사, 막히면 메모리)
  modules.ts            ← js/core/modules.js (위젯·컬럼·섹션 등록부)
  state/                ← AppStateProvider: 설정·고객·선택 고객·관심·메모·모듈·테마·목록 필터
tests/
  engine.test.ts        ← 손계산 대조
  parity.test.ts        ← legacy 엔진과 새 엔진 출력 비교
legacy/                 ← 기존 index.html·css·js (검증용, 마지막에 삭제)
```

## 5. 기능 이전 체크리스트

이 표가 "모든 기능 이전"의 기준이다. 항목마다 이전 후 직접 눌러 보고 체크한다.

### 5-1. 공통 (AppShell)

- [x] 사이드바: 로고(경)·앱 이름(`CONFIG.appName`)·메뉴 4개(Lucide 아이콘)·하단 문구(판단 기준·모델 v3)
- [x] 상단바: 화면 제목, **판정 고객 선택기**(미선택 = 자금 게이트 생략), 오늘 날짜 `오늘 YYYY.MM.DD`
- [x] 고객을 바꾸면 현재 화면 판정이 즉시 다시 계산됨
- [x] 모바일(860px 이하): 메뉴 버튼으로 사이드바 열기, 바깥 영역 누르면 닫힘, 화면 이동 시 닫힘
- [x] 테마: 시스템 / 라이트 / 다크 (`html[data-theme]`). 새로고침 때 깜빡이지 않도록 `<head>` 인라인 스크립트로 먼저 적용
- [x] `prefers-reduced-motion` 대응 유지

### 5-2. 대시보드

- [x] 선택 고객 안내 문구
- [x] 위젯 6개 (각각 설정에서 켜고 끔): KPI 요약(진행·통과·주의·확인필요·배제·7일 내 입찰), 입찰 일정(14일 이내·D-day·판정), 점수 TOP 5(막대·안정안·할인율), 고객별 매칭(고객마다 통과·주의 건수), 관심물건, 유찰 2회 이상 물건(배제 제외)
- [x] 켜진 위젯이 없을 때 설정 화면 안내
- [x] "샘플 데이터" 안내 문구

### 5-3. 물건 검색 (목록)

- [x] 용도 탭: 아파트 / 빌라·오피스텔 / 상가·근린 / 기타 / 전체 (탭별 건수)
- [x] 필터: 지역, 감정가 범위(억), 유찰 횟수, 매각기일 범위, 판정 칩(복수), 제외할 특수권리 칩(복수), 배제 숨기기, 고객 예산 안만(고객 선택 시에만 활성)
- [x] 필터 초기화 (탭은 유지)
- [x] 결과 건수 표시
- [x] 컬럼 15개 (각각 설정에서 켜고 끔, `특수권리`만 기본 꺼짐)
- [x] 컬럼 머리글을 눌러 정렬하고, 같은 컬럼을 다시 누르면 방향이 바뀜 (`aria-sort`·꺾쇠 아이콘). 기본 정렬은 매각기일 오름차순
- [x] 행 클릭 → 상세. 별 클릭은 관심 토글만 (행 이동 안 함)
- [x] 배제 행은 흐리게 표시
- [x] 결과가 없을 때 안내 문구
- [x] 필터·정렬 상태는 다른 화면에 다녀와도 유지 (기존과 같이 새로고침하면 초기화)

### 5-4. 물건 상세

- [x] 요약 헤더: 판정 배지, 법원·사건번호, 종류, 상태, 권리 태그(배제/주의 색), 단지명, 주소·면적(㎡·평), 관심 별, 목록 버튼
- [x] 핵심 수치 6개: 감정가, 최저가(%), 시세(출처), 감정가÷시세, 매각기일(D-day), 점수
- [x] 3단 게이트 카드: 사유·확인·주의 목록, 고객 미선택 시 "생략", 권리 게이트에 말소기준권리 표시
- [x] 점수 구성 설명 (가격 메리트 /40 + 환금성 /40 + 리스크 /20)
- [x] 예상 낙찰가 3안: 안정·균형·우위, 끝자리 7,777원, 감정가 대비 %, 낙찰확률, 최저가로 올렸는지 표시, "이 금액으로 계산" 버튼
- [x] 가격 막대: 68% 구간, 최저가·점추정·시세·수익한계 표시
- [x] 세부 정보: 68% 예측구간, 수익성 한계선, 적용 낙찰가율(앵커→축소추정), 표본 경로, 보정 사용 여부
- [x] 산정 불가일 때 사유와 안내 문구
- [x] **내 입찰가 입력**: 입력하는 동안 낙찰확률·억 단위 금액이 실시간 반영되고, 입력을 끝내면(change) 자금·부대비용 카드가 다시 계산됨. 최저가보다 낮으면 최저가로 올림. 같은 물건에 다시 들어오면 직전 입찰가 유지
- [x] 자금·대출 한도: 규제 여부, 주택 구분(서민실수요 미충족 → 일반), 한도 계산표(LTV·낙찰가 80%·시가 캡·DSR, 적용 행 강조), 필요·가용 현금, 보증금, 최대 입찰가, 자금 가능/부족 배지. 비주택이거나 실거주 불가이면 수동값 안내
- [x] 부대비용 표 (취득세 구간·수수료·법무비·명도비·미납관리비·합계와 비율)
- [x] 시세·실거래 (기간 3→6→12개월 확장, 회전율, 수동 입력·검증 불가 안내, 거래 표)
- [x] 낙찰사례 표본 (동일구·동일단계, 최신순)
- [x] 메모·체크리스트 6항목: 입력 즉시 자동 저장, "저장됨" 표시
- [x] 섹션 7개 각각 설정에서 켜고 끔
- [x] 없는 물건 ID → 안내와 목록 링크

### 5-5. 고객 관리

- [x] 왼쪽 고객 목록 (선택 고객 굵게, 주택 구분), `+ 고객 추가` (새 ID 생성 후 그 고객으로 이동)
- [x] 고객 정보 편집: 이름, 주택 구분, 본인·부부합산 연소득, 가용 현금, 기존 대출 연 상환액, 비주택 대출 예상액, 선호 지역(서울·경기·인천), 선호 용도, 실거주 여부, 메모
- [x] 숫자 입력 옆 억·만 단위 미리보기 (입력 중 실시간)
- [x] 변경 즉시 저장, 판정 다시 계산, 상단 고객 선택기 갱신
- [x] 실거주 불가 경고
- [x] "이 고객으로 판정하기" → 선택 고객 지정 후 목록으로 이동
- [x] 삭제 (확인창, 선택 고객이면 선택 해제)
- [x] 매칭 물건 표 (점수순, 행 클릭 → 상세)
- [x] "자금은 되지만 다른 게이트에서 걸린 물건" 칩 목록

### 5-6. 설정

- [x] 모듈 켜기·끄기 (대시보드 6 · 목록 컬럼 15 · 상세 7)
- [x] 권리 18종 분류 변경 (즉시 배제 / 주의 / 무시)
- [x] 가격 기준 2개, 부대비용 4개, 모델 3개(K·최소 앵커·σ), 보정 on/off와 a·b, 대출 기준 5개 수정
- [x] 테마 선택
- [x] 판정 기준·모듈 초기화 (확인창, 고객·메모·관심은 유지)
- [x] 안내 문구의 파일 경로를 `js/config.js` → `lib/config.ts`로 수정

### 5-7. 데이터·저장

- [x] localStorage 키를 그대로 사용: `aw.v1.config` · `clients` · `activeClient` · `fav` · `memo` · `modules` · `theme`
- [x] 설정 덮어쓰기 규칙 유지 (`rights`·`price`·`costs`·`loan`·`model` 얕은 병합, `model.correction`은 따로 병합). JSON 저장 시 `Infinity` 처리 유지
- [x] 저장소가 막힌 환경(사생활 모드 등)에서는 메모리로 동작
- [x] 샘플 물건 15건·낙찰사례·실거래를 **브라우저에서 오늘 날짜 기준으로 생성** (고정 시드 난수 그대로)

## 6. 작업 단계

### 1단계 — 준비 (0.5일)
1. `nextjs` 브랜치를 만들고 기존 `index.html`·`css/`·`js/`를 `legacy/`로 옮긴다.
2. 공식 문서의 수동 설치 방식으로 설치한다. 기존 파일이 있는 폴더라 create-next-app 대신 이 방식을 쓴다.
   `npm i next@latest react@latest react-dom@latest` / `npm i -D typescript @types/react @types/node eslint eslint-config-next vitest lucide-react`
   - `lucide-react`는 앱 코드에서 쓰므로 실제로는 `-D` 없이 설치한다.
3. `package.json` 스크립트를 바꾼다: `dev: next dev`, `build: next build`, `start: npx serve out`, `lint: eslint`, `test: vitest`
4. `next.config.ts`에 `output: 'export'`를 넣는다.
5. `tsconfig.json`에 `@/*` 경로 별칭을 넣는다.
6. `.gitignore`에 `.next/`, `out/`, `next-env.d.ts`를 추가한다.

### 2단계 — 계산 엔진·데이터 이전 (1일)
1. `config`·`types`·`format`·`estimate`·`loan`·`screen`·샘플 데이터를 TypeScript로 옮긴다. **로직은 한 줄도 바꾸지 않는다.**
2. 엔진이 `AW.ui.won`에 의존하던 부분(대출 표 라벨, 자금 게이트 사유 문구)은 `format.ts`를 import해서 같은 문자열이 나오게 한다.
3. `AW.TODAY`는 전역 변수 대신 함수 인자로 넘긴다. 테스트에서 날짜를 고정할 수 있게 하기 위해서다.
4. **결과 대조 테스트**: 날짜를 고정하고, `legacy/js`를 Node에서 불러온 결과와 새 엔진 결과를 비교한다. 대상은 15건 × 고객 4가지(미선택 + 3명)이고, 판정·점수·3안 입찰가·시세·대출 한도·최대 입찰가·부대비용이 모두 같아야 한다.
5. 기존 검증값을 확인한다: 고객 미선택 기준 통과 3 · 주의 3 · 확인필요 3 · 배제 6. 대치한빛·상계초록 손계산 결과도 대조한다.

### 3단계 — 저장소·전역 상태 (0.5일)
1. `store.ts`를 이전한다 (같은 키, 메모리 대체).
2. `AppStateProvider`를 만든다 (`'use client'`). 설정 병합, 고객 CRUD, 선택 고객, 관심, 메모, 모듈, 테마, 목록 필터 상태를 담는다.
3. **하이드레이션 대응**: 정적 내보내기는 빌드 때 HTML을 미리 그린다. 이때 localStorage와 '오늘 날짜'를 알 수 없으므로, 화면 데이터는 브라우저에서 마운트된 뒤 계산한다. 그 전에는 뼈대(로딩) 화면을 보여준다. 공식 문서의 `useEffect` 방식을 따른다.

### 4단계 — 레이아웃·공통 UI (0.5일)
1. CSS 3개를 `app/globals.css`로 합치고, 폰트 변수를 `next/font`로 바꾼다.
2. `layout.tsx`를 만든다: `lang="ko"`, `suppressHydrationWarning`, 테마 초기화 스크립트를 넣는다.
3. `AppShell`과 공통 컴포넌트를 만든다 (배지·태그·칩·별·카드·kv 목록). 아이콘은 `lucide-react`를 쓴다.
4. 경로 하이라이트, 제목, 스크롤 맨 위로 이동, 모바일 메뉴를 구현한다.
5. 예전 해시 주소를 새 경로로 넘기는 처리를 넣는다.

### 5단계 — 화면 이전 (2~3일)
대시보드 → 목록 → 상세 → 고객 → 설정 순서로 옮긴다. 화면마다 5장 체크리스트를 모두 체크해야 다음 화면으로 넘어간다.
- 기존의 `innerHTML` 문자열 조립은 JSX로 바꾼다. 사용자 입력을 직접 넣는 곳이 없어지므로 `esc()` 이스케이프는 필요 없다.
- 이벤트 위임(`data-*` 속성)은 컴포넌트의 `onClick`·`onChange`로 바꾼다.
- 화면 전체를 다시 그리던 방식은 상태 변경 → 자동 재렌더링으로 바뀐다. 입찰가 입력처럼 "입력 중에는 일부만, 입력을 끝내면 전체"로 나뉘는 동작은 그대로 지킨다.

### 6단계 — 검증 (1일)
| 항목 | 방법 | 기준 |
|---|---|---|
| 계산 | `npm test` (결과 대조 + 손계산) | 전부 일치 |
| 빌드 | `npm run build` | 오류 0, `out/`에 5개 화면 + 상세 15개 생성 |
| 린트·타입 | `npm run lint`, `tsc --noEmit` | 오류 0 |
| 화면 | 기존 사이트와 새 사이트를 나란히 열어 비교 (라이트·다크, 고객 선택/미선택) | 5개 화면 동일 |
| 상호작용 | 5장 체크리스트 전 항목 클릭 확인 (기존 검증 16개 항목 포함) | 전부 통과, 콘솔 오류·하이드레이션 경고 0 |
| 모바일 | 375px 폭 | 가로 스크롤 없음 (표만 표 안에서 스크롤) |
| 저장 이어쓰기 | 기존 사이트에서 고객·메모·설정을 저장한 브라우저로 새 사이트 열기 | 그대로 보임 |
| 예전 주소 | `/#/detail/2025-10231` 접속 | 상세 화면으로 이동 |

### 7단계 — 마무리 (0.5일)
1. `README.md`를 실행·배포 방법 기준으로 다시 쓴다. 31번째 줄의 깨진 UTF-16 줄도 지운다.
2. `docs/기획-구현-계획서.md`의 7장(기술 구조) 표를 새 파일 경로로 바꾼다.
3. `legacy/`를 삭제하고, `main`에 합칠지 결정한다.

**예상 소요: 약 6~7일 (작업일 기준)**

## 7. 위험 요소와 대응

| 위험 | 대응 |
|---|---|
| 빌드 때 샘플 날짜가 고정되어 입찰 일정이 멈춤 | 샘플 생성을 브라우저(마운트 후)에서만 실행. 빌드 시점에는 날짜 계산을 하지 않음 |
| 서버 렌더 HTML과 브라우저 화면이 달라 하이드레이션 오류 | localStorage·날짜 의존 화면은 마운트 후 렌더, 테마는 인라인 스크립트로 먼저 적용 |
| 옮기면서 계산이 미묘하게 달라짐 (반올림·정렬 순서) | 기존 엔진과 결과 대조 테스트를 CI처럼 매번 실행 |
| 나중에 실데이터를 붙이면 상세 ID를 빌드 때 알 수 없음 | 그때 `/detail?id=` 방식으로 바꾸거나, 정적 내보내기를 그만두고 서버 배포로 전환 (8장) |
| 정적 내보내기에서 쓸 수 없는 기능을 실수로 사용 | Server Actions·Proxy·`next/image` 기본 로더·Cache Components를 쓰지 않는다는 규칙을 README에 명시 |

## 8. 이전 후 다음 단계 (이번 범위 아님)

기존 계획서 9장의 다음 단계는 Next.js로 옮긴 뒤 하기가 쉬워진다.

- 실제 물건 불러오기(마이옥션 스캔·노션 DB): Route Handler나 서버 배포로 전환하면 서버에서 가져올 수 있다
- 국토부 실거래 API로 시세 자동 채우기
- 여러 PC에서 고객·메모 공유 (DB 도입)
- 보정 계수 재적합, 최신 대출 기준 반영, 상가·토지 수익률

## 9. 진행 결과 (2026-12-10)

이 폴더(`MyAcution-Nextjs`)는 git 저장소가 아니고 기존 사이트가 옆 폴더(`../MyAuction`)에 있어서, 1단계의 "브랜치 + legacy로 이동"은 **기존 파일을 `legacy/`로 복사**하는 것으로 대신했다. 원본 폴더는 손대지 않았다.

| 항목 | 결과 |
|---|---|
| 계산 (`npm test`) | 32개 통과. 기존 엔진과 새 엔진을 샘플 15건 × 고객 8가지(미선택+샘플 3+분기용 변형 4) × 기준일 4개 × 설정 3가지로 대조해 분석 결과 전체(샘플 생성·판정·점수·3안·시세·대출 한도·최대 입찰가·부대비용)가 일치. 고객 미선택 통과 3·주의 3·확인필요 3·배제 6 |
| 빌드 (`npm run build`) | 오류 0, `out/`에 화면 5개 + 상세 15개 |
| 린트·타입 | `npm run lint`, `npm run typecheck` 오류 0 |
| 화면 | 기존·새 사이트를 같은 저장 상태로 열어 화면 글자를 비교: 고객 4가지 × 화면 19개(대시보드·목록·고객·설정·상세 15) = 76건 모두 동일 (설정 안내의 파일 경로만 의도대로 다름). 라이트·다크 스크린샷도 같음 |
| 상호작용 | 5장 체크리스트 자동 클릭 71개 항목 통과. 하이드레이션 경고 0 |
| 모바일 375px | 화면 5개 모두 가로 넘침 없음, 메뉴 열기·바깥 누르면 닫힘·이동 시 닫힘 |
| 예전 주소 | `/#/detail/2025-10231` → `/detail/2025-10231`, `/#/clients/c2` → `/clients?id=c2` |

계획과 달라진 점·추가한 것
- Next.js 16.5.1이 Windows에서 프리페치용 세그먼트 파일을 폴더로 잘못 써서 콘솔에 404가 났다. `scripts/fix-export-segments.mjs`를 빌드 뒤에 돌려 바로잡는다 (macOS·Linux에서는 할 일 없음).
- 같은 이유로 그 스크립트는 `fs.rmSync(recursive)`를 쓰지 않는다. 한글이 든 경로에서 Node 24가 비정상 종료했다.
- 사이트 아이콘(`app/icon.svg`, 파란 '경')을 추가했다. 기존에는 없어서 브라우저가 `/favicon.ico`를 찾다 404를 냈다.
- 없는 물건 ID는 정적 내보내기에서 404 화면으로 간다. 404 화면이 물건 주소면 "물건을 찾을 수 없습니다 · 목록으로", 그 밖에는 "대시보드로"를 보여 준다.

남은 일 (7단계 3번): `legacy/` 삭제와 git 저장소·`main` 합치기 여부는 결정이 필요해 남겨 두었다. `legacy/`를 지우면 `tests/parity.test.ts`, `tests/legacy-loader.ts`도 함께 지운다.

### 폴더 구조 변경 (2026-12-10)

앱 코드를 `src/` 아래로 묶었다: `src/app/`, `src/components/`, `src/lib/`. 위 4장 폴더 구조와 본문의 `app/…`·`lib/…` 경로는 이제 `src/app/…`·`src/lib/…`로 읽는다. `@/*` 별칭은 `src/*`를 가리킨다(`tsconfig.json`, `vitest.config.mts`). 설정 파일과 `tests/`·`scripts/`·`legacy/`·`docs/`는 루트에 그대로 둔다. 설정 화면 안내 문구도 `src/lib/config.ts`로 바꿨다.
