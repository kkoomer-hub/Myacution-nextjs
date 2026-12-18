-- =====================================================================
-- 001_core.sql : 지금 화면이 쓰는 테이블 (로그인, 물건, 시세, 고객, 설정)
--
-- 실행: Supabase 대시보드 > SQL Editor 에 이 파일 전체를 붙여 넣고 Run.
--       001 → 002 순서로 한 번씩 실행한다.
--
-- 원칙: DB는 저장소다. 트리거, DB 함수, RLS 정책을 만들지 않는다.
--       허용 값 검사, 자동 계산, 연쇄 삭제, updated_at 은 모두 서버 코드가 한다.
--       여기에는 기본키, 외래키, 유일 제약, NOT NULL, 인덱스만 둔다.
-- 단위: 금액은 원(정수), 비율은 0~1, ID는 서버가 만드는 UUID.
-- =====================================================================

-- ---------- 로그인 ----------
create table users (
  id            uuid primary key,
  email         text not null unique,
  name          text not null,
  password_hash text not null,              -- scrypt. 형식: scrypt$N$r$p$salt$hash
  failed_count  int  not null default 0,    -- 연속 로그인 실패 횟수
  locked_until  timestamptz,                -- 이 시각까지 로그인 잠금
  created_at    timestamptz not null
);

create table sessions (
  token_hash text primary key,              -- 쿠키 토큰의 SHA-256. 토큰 원문은 저장하지 않는다
  user_id    uuid not null references users(id),
  expires_at timestamptz not null,
  created_at timestamptz not null
);
create index sessions_user_id_idx on sessions (user_id);

-- ---------- 물건 ----------
-- 수집하거나 등록한 물건의 '원래 값'. 파일을 다시 올리면 이 표가 갱신된다.
create table properties (
  id             uuid primary key,
  court          text not null,             -- 예: 서울중앙지방법원
  case_no        text not null,             -- 예: 2025타경12345
  item_no        int  not null default 1,   -- 물건번호
  source         text not null,             -- manual | csv | myauction
  source_item_id text,
  source_url     text,
  cat            text not null,             -- apt | villa | shop | etc
  kind           text not null,             -- 아파트, 다세대, 근린상가 …
  sido           text not null,
  gu             text not null,
  dong           text,
  jibun          text,
  complex        text,
  address        text not null,
  area_m2        numeric,                   -- 전용면적
  floor          int,
  lat            numeric,
  lng            numeric,
  appraisal      bigint not null,           -- 감정가
  min_price      bigint not null,           -- 최저매각가격
  stage          int,                       -- 유찰 횟수 (신건 0)
  drop_rate      numeric,                   -- 회차별 저감 후 비율 (예: 0.8)
  sale_date      date,                      -- 매각기일
  status         text not null,             -- active | sold | closed | unknown
  rights         text[] not null default '{}',  -- 특수권리 이름
  malso          text,                      -- 말소기준권리
  resale         boolean,                   -- 재매각 여부
  parse_notes    text[] not null default '{}',  -- 판독이 불확실한 항목
  first_seen_at  timestamptz not null,
  last_seen_at   timestamptz not null,
  updated_at     timestamptz not null,
  unique (court, case_no, item_no)
);
create index properties_status_sale_date_idx on properties (status, sale_date);
create index properties_region_idx on properties (sido, gu, cat);

-- 내가 직접 입력한 값. 물건을 다시 수집해도 지워지지 않는다.
create table property_reviews (
  property_id      uuid primary key references properties(id),
  review_status    text not null,           -- new | reviewing | recommended | rejected
  overrides        jsonb not null default '{}',  -- 수집값을 고친 항목 (나중에 쓰는 칸)
  market_manual    bigint,                  -- 직접 입력한 시세
  households       int,                     -- 동일평형 세대수
  unpaid_fee       bigint,                  -- 미납 관리비
  eviction         text,                    -- 명도 난이도: 쉬움 | 보통 | 어려움
  spec_status      text not null,           -- 매각물건명세서: unchecked | clean | issue | not_open
  spec_comment     text,
  court_checked_at timestamptz,             -- 법원 원본을 확인한 시각
  tenants          jsonb not null default '[]',  -- 대항력 임차인 [{name, moveIn, fixedDate, deposit, claimed}]
  claim_deadline   date,                    -- 배당요구종기
  senior_claims    bigint,                  -- 임차인보다 먼저 배당되는 금액. 모르면 비움
  favorite         boolean not null default false,
  memo             text  not null default '',
  checklist        jsonb not null default '{}',
  version          int   not null,          -- 동시 수정 방지용. 저장할 때마다 서버가 1 올린다
  updated_at       timestamptz not null
);

-- ---------- 시세 ----------
-- 실거래. trade_key 는 거래 내용으로 만든 값이라 같은 거래를 두 번 넣어도 한 줄만 남는다.
create table market_trades (
  trade_key  text primary key,
  cat        text not null,
  sido       text not null,
  gu         text not null,
  lawd_cd    text,                          -- 법정동 시군구 코드 5자리 (국토부 자료일 때)
  dong       text not null,
  jibun      text,
  complex    text,
  area_m2    numeric not null,
  floor      int,
  trade_date date   not null,
  price      bigint not null,
  canceled   boolean not null default false -- 해제된 거래. 시세 계산에서 뺀다
);
create index market_trades_lookup_idx on market_trades (sido, gu, dong, trade_date);

-- 낙찰사례. 예상 낙찰가는 같은 구·같은 유찰 단계 사례가 3건 이상 있어야 나온다.
create table sale_results (
  id                  uuid primary key,
  court               text not null,
  case_no             text not null,
  item_no             int  not null default 1,
  cat                 text not null,
  gu                  text not null,
  dong                text,
  complex             text,
  stage               int  not null,        -- 낙찰 당시 유찰 횟수
  sale_date           date not null,
  appraisal           bigint not null,
  sale_price          bigint not null,
  appraisal_to_market numeric,              -- 감정가÷시세. 모르면 비움
  bidder_count        int,
  source              text not null,
  unique (court, case_no, item_no, sale_date)
);
create index sale_results_lookup_idx on sale_results (cat, gu, stage, sale_date);

-- ---------- 고객 ----------
create table clients (
  id               uuid primary key,
  name             text not null,
  phone_enc        text,                    -- 서버에서 AES-256-GCM 으로 암호화한 값
  email_enc        text,
  house_status     text   not null,         -- first | lowIncome | general | oneHouse
  income           bigint not null,
  couple_income    bigint not null,
  cash             bigint not null,
  annual_debt_pay  bigint not null,
  non_housing_loan bigint not null,
  residence        boolean not null,
  pref_sido        text[] not null default '{}',
  pref_gu          text[] not null default '{}',
  pref_cats        text[] not null default '{}',
  area_min         numeric,
  area_max         numeric,
  price_max        bigint,
  status           text not null,           -- active | paused | closed
  consent_at       timestamptz,             -- 개인정보 수집 동의 시각
  note             text not null default '',
  version          int  not null,
  created_at       timestamptz not null,
  updated_at       timestamptz not null
);

-- ---------- 설정 ----------
-- key: config(판정 기준 변경분), activeClient(판정 고객)
create table app_settings (
  key        text primary key,
  value      jsonb not null,
  version    int   not null,
  updated_at timestamptz not null
);

-- ---------- 권한 ----------
-- RLS를 쓰지 않으므로, 외부용 역할(anon, authenticated)이 테이블을 못 읽게 권한을 회수한다.
-- 서버는 Secret key(service_role 권한)로만 접속한다.
alter default privileges for role postgres in schema public
  revoke all on tables from anon, authenticated;
revoke all on all tables in schema public from anon, authenticated;
grant select, insert, update, delete on all tables in schema public to service_role;
