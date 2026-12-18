# 경매 워크벤치

경매 컨설턴트 업무용 사이트. Next.js 16 (App Router, TypeScript) 풀스택이다. 물건·고객·설정은 Supabase에 저장하고, 로그인·판정·저장 규칙은 모두 서버 코드(`src/server`)에 있다.

- Supabase는 **테이블 저장소로만** 쓴다. Auth, RLS, 트리거, DB 함수, ORM을 쓰지 않는다.
- 서버만 Secret key로 DB에 접속한다. 브라우저에는 키가 나가지 않는다.
- 실데이터 전환 계획: [docs/실데이터-구현-계획.md](docs/실데이터-구현-계획.md). 기획 배경: [docs/기획-구현-계획서.md](docs/기획-구현-계획서.md).

## 처음 설정 (한 번만)

Node.js 20.9 이상이 필요하다.

1. **Supabase 프로젝트 만들기.** 지역은 Northeast Asia (Seoul). 나중에 바꿀 수 없다.
2. **테이블 만들기.** Supabase 대시보드 > SQL Editor 에서 아래 파일을 순서대로 붙여 넣고 실행한다.
   | 파일 | 내용 |
   |---|---|
   | [supabase/migrations/001_core.sql](supabase/migrations/001_core.sql) | 지금 화면이 쓰는 테이블 8개와 권한 회수. **필수** |
   | [supabase/migrations/002_business.sql](supabase/migrations/002_business.sql) | 계약·입찰·수수료 등 7개. 아직 화면이 없다. 미리 만들어도 된다 |
   | [supabase/migrations/003_client_notion.sql](supabase/migrations/003_client_notion.sql) | 노션 「고객」 DB에서 가져온 고객을 알아보는 칸 1개. 노션 고객 가져오기를 쓰려면 **필수** |
   | [supabase/migrations/999_check.sql](supabase/migrations/999_check.sql) | 확인용 조회. 외부 권한과 트리거가 0줄이어야 한다 |

   Supabase 화면에 "RLS 꺼짐" 경고가 보이는 것은 정상이다. 대신 001이 외부용 역할(anon, authenticated)의 권한을 회수한다.
3. **환경변수 넣기.** `.env.example`을 `.env.local`로 복사해 채운다. `.env.local`은 git에 올라가지 않는다.
   | 이름 | 값 |
   |---|---|
   | `SUPABASE_URL` | Project Settings > API 의 프로젝트 주소 |
   | `SUPABASE_SECRET_KEY` | Secret key (`sb_secret_…`). 공개하지 않는다 |
   | `PII_ENCRYPTION_KEY` | 고객 연락처 암호화 키. `node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"` 로 만든다. **잃어버리면 연락처를 복구할 수 없다** |
   | `NEXT_PUBLIC_KAKAO_MAP_KEY` | 카카오맵 JavaScript 키 (아래 참고) |
   | `NOTION_TOKEN` | (선택) 노션 내부 통합 시크릿 (`ntn_…`). 아래 「노션에서 가져오기」 참고 |
   | `NOTION_DATA_SOURCE_ID` | (선택) 노션 「경매 물건 모니터링」 DB의 데이터 소스 ID |
4. **로그인 계정 만들기.** 회원가입 화면은 없다.
   ```bash
   npm install
   npm run user:create -- 이메일 이름     # 비밀번호(10자 이상)를 물어본다
   ```
   같은 이메일로 다시 실행하면 비밀번호를 바꾸고 기존 로그인을 모두 끊는다.

## 실행

```bash
npm run dev          # http://localhost:3000 (Supabase 사용)
npm run dev:memory   # DB 없이 가상 샘플로 미리보기. 로그인: dev@local.test / dev-password-1234. 서버를 끄면 사라진다
```

## 실제 자료 넣기

| 자료 | 방법 |
|---|---|
| 경매 물건 | **자료 올리기 > 노션에서 가져오기**, **물건 검색 > 물건 등록**에서 1건씩, 또는 **자료 올리기**에서 CSV |
| 실거래가 | **자료 올리기**에서 CSV. 물건과 같은 법정동·지번(없으면 단지명)·전용면적이면 그 물건의 시세가 된다 |
| 낙찰사례 | **자료 올리기**에서 CSV. 같은 구·같은 유찰 횟수 사례가 3건 이상 있어야 예상 낙찰가가 나온다 |
| 고객 | **고객 관리**에서 입력. 연락처는 암호화해 저장한다 |

- CSV 양식은 자료 올리기 화면에서 내려받는다 (`public/templates/`). 엑셀에서 저장한 CSV(EUC-KR)도 읽는다.
- 파일은 먼저 전부 검사하고, 오류가 한 줄이라도 있으면 아무것도 저장하지 않는다. 같은 파일을 다시 올려도 중복되지 않는다.
- **모르는 값은 비워 둔다.** 명세서를 확인하지 않았거나 시세를 모르는 물건은 통과가 아니라 확인필요로 나온다.
- 대항력 있는 임차인은 물건 수정 화면에서 전입일·확정일자·보증금·배당요구·먼저 배당되는 금액을 넣으면, 보증금을 전액 배당받는지 계산해 판정한다.

### 지도 키 (카카오맵)

- 키는 [카카오디벨로퍼스](https://developers.kakao.com/console/app) → 앱 → **[카카오맵] > [사용 설정]을 ON** → **[앱] > [플랫폼 키] > JavaScript 키 클릭 → [JavaScript SDK 도메인]**에 사이트 주소를 등록해야 동작한다. 개발용은 `http://localhost:3000`, 배포하면 배포 주소도 추가한다.
- 키가 없거나 도메인이 등록되지 않으면 지도 자리에 안내문만 나오고 나머지 화면은 그대로 쓴다.
- 물건 등록 화면의 "주소로 위치 찾기"도 이 키를 쓴다. 위도·경도가 없는 물건은 지도에 나오지 않는다.

### 노션에서 가져오기

마이옥션 수집 스킬이 채우는 노션 「경매 물건 모니터링」 DB를 읽어 온다. 노션은 읽기만 한다.

1. notion.so/profile/integrations 에서 내부 통합을 만들고(권한: 콘텐츠 읽기만), 시크릿을 `NOTION_TOKEN`에 넣는다.
2. 노션 DB 화면의 **… > 연결**에 그 통합을 추가한다.
3. **자료 올리기 > 노션 확인**으로 건수를 본 뒤 저장한다.

- 매각기일이 내일 이후인 물건만 가져온다 (오늘 매각 물건은 뺀다). 같은 물건은 마이옥션 물건 번호(상세링크)로 가려 수집값만 고친다.
- 노션에는 법원이 없다. 사건번호 뒤에 `(안산)`처럼 적힌 것만 법원을 채우고, 나머지는 「법원 미확인」. 물건 수정 화면에서 고친 법원은 다시 가져와도 유지된다.
- 노션의 시세는 실거래 검증 전 값이라 「수동 입력 시세」로 들어가 판정에 주의로 표시된다. 노션의 판정·배제사유·예상낙찰가는 가져오지 않는다.
- 바꿀 수 없는 줄(시군구 빈칸 등)은 건너뛰고 이유를 보여 준다.
- 칸 이름이 바뀌면 `src/server/services/notion.ts`의 `notionRowToInput`을 고친다.

## 배포 (Vercel)

서버 기능을 쓰므로 정적 호스팅에는 올릴 수 없다.

1. Vercel 프로젝트 → Settings → Environment Variables 에 위 표의 값을 넣는다. **값을 넣기 전에 배포하면 로그인할 수 없다.**
2. 함수 실행 지역을 서울(icn1)로 맞춘다.
3. 카카오 콘솔의 JavaScript SDK 도메인에 배포 주소를 등록한다.

Secret key가 유출됐다고 의심되면 Supabase에서 키를 새로 만들고, `.env.local`과 Vercel의 값을 바꾼 뒤 다시 배포한다.

## 점검

| 명령 | 내용 |
|---|---|
| `npm test` | 계산 엔진, 임차인 배당 계산, 서버 코드(로그인 잠금, 암호화, 물건·고객 저장, CSV 올리기) 테스트. 서버 테스트는 메모리 저장소를 쓰며 Supabase에 접속하지 않는다. 엔진은 `legacy/`의 기존 엔진과 새 엔진 출력을 샘플 15건 × 고객 8가지 × 기준일 4개 × 설정 3가지로 대조하고, 기존 검증값(고객 미선택 통과 3·주의 3·확인필요 3·배제 6)과 손계산을 확인한다 |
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
| 로그인·세션 | `src/server/auth/` · `src/proxy.ts` |
| 저장 규칙·검증 | `src/server/services/` (화면에서 부르는 주소는 `src/server/actions/`) |
| DB 조회·저장 | `src/server/repositories/` · 접속은 `src/server/db/supabase.ts` 한 곳 |
| DB 줄 → 판정 입력 | `src/server/services/mappers.ts` (모르는 값을 확인필요로 바꾸는 곳) |
| 테이블 | `supabase/migrations/*.sql` |
| 로컬 미리보기용 샘플 | `src/lib/data/` · `src/server/db/dev-seed.ts` |
| 지도 화면 | `src/components/map/` · SDK 불러오기 `src/lib/kakao.ts` |
| 차트 | `src/components/charts/` (색은 `globals.css` 토큰, 점수 3색은 `--s1~--s3`) |
| 새 고객 기본값 | `src/lib/data/clients.ts` |
| 임차인 배당 계산 | `src/lib/engine/tenant.ts` |
| 판정 로직 | `src/lib/engine/screen.ts` |
| 낙찰가·시세·부대비용 계산 | `src/lib/engine/estimate.ts` |
| 대출 한도 계산 | `src/lib/engine/loan.ts` |
| 위젯·컬럼 추가 | `src/lib/modules.ts`에 등록 후 `src/components/<화면>/`에서 그리기 |
| 화면 | `src/app/`(경로) · `src/components/`(화면 내용) |
| 브라우저 상태 (테마, 필터, 저장 요청 줄 세우기) | `src/lib/store.ts` · `src/lib/state/` |
| 색·폰트·간격 | `src/app/globals.css` 맨 위 토큰 (DESIGN.md 기반, 폰트는 `src/app/layout.tsx`의 Noto Sans KR) |

## 저장

- 물건·고객·메모·관심물건·판정 기준·판정 고객: Supabase. 어느 기기에서 로그인해도 같다.
- 테마, 화면 켜기·끄기: 이 브라우저의 localStorage (`aw.v1.*`).
- 예전에 브라우저에만 저장했던 고객·메모는 옮겨 오지 않는다. 필요하면 다시 입력한다.
- 여러 테이블을 한 번에 묶는 트랜잭션은 쓰지 않는다. 대신 다시 실행해도 중복이 생기지 않게 저장하고, 고객·물건 수정은 `version`으로 동시 수정을 막는다.

## 주의
- 대출 기준은 2026-08-15 기준표 전사본이다. 토지거래허가구역 목록과 함께 최신 기준을 확인할 것.
- 감정가÷시세 보정 계수(a, b)는 동탄 표본값이라 기본으로 꺼 두었다. 수도권 사례 30건 이상으로 재적합한 뒤 켤 것.
- 상가·토지 대출은 고객 정보의 '비주택 대출 예상액(수동)'을 쓴다.
- `legacy/`는 결과 대조용 기존 사이트다. 대조가 더 필요 없으면 `legacy/`와 `tests/parity.test.ts`, `tests/legacy-loader.ts`를 함께 지운다.
