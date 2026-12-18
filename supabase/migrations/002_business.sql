-- =====================================================================
-- 002_business.sql : 변경 이력, 수집 기록, 계약·입찰·수수료
--
-- 001_core.sql 다음에 실행한다.
-- 이 테이블들은 아직 화면이 없다 (구현 계획 5~6단계에서 쓴다).
-- 미리 만들어 두어도 되고, 그 단계를 시작할 때 실행해도 된다.
-- =====================================================================

-- ---------- 물건 변경 이력 ----------
create table property_events (
  id          uuid primary key,
  property_id uuid not null references properties(id),
  run_id      uuid,                          -- import_runs.id (직접 수정이면 비움)
  kind        text not null,                 -- new | date_changed | price_changed | closed | edited
  before      jsonb,
  after       jsonb,
  created_at  timestamptz not null
);
create index property_events_property_idx on property_events (property_id, created_at);

-- ---------- 수집·파일 올리기 기록 ----------
create table import_runs (
  id             uuid primary key,
  source         text  not null,             -- csv | myauction | molit
  scope          jsonb not null,
  status         text  not null,             -- running | done | failed
  expected_count int,
  received_count int   not null default 0,
  stats          jsonb,
  error          text,
  started_at     timestamptz not null,
  finished_at    timestamptz
);

-- ---------- 계약 ----------
create table contracts (
  id                uuid primary key,
  client_id         uuid not null references clients(id),
  status            text not null,           -- draft | signed | ended | canceled
  signed_on         date,
  expires_on        date,
  scope             text  not null,
  fee_terms         jsonb not null,          -- 정액, 낙찰가 비율, 부가세 등
  document_location text,                    -- 서명한 계약서를 보관한 곳
  version           int  not null,
  created_at        timestamptz not null,
  updated_at        timestamptz not null
);
create index contracts_client_idx on contracts (client_id);

-- ---------- 진행 건 (고객 1명 × 물건 1건) ----------
create table deals (
  id                uuid primary key,
  client_id         uuid not null references clients(id),
  property_id       uuid not null references properties(id),
  contract_id       uuid references contracts(id),
  stage             text not null,           -- 후보 → 제안 → 관심 → 입찰준비 → 입찰예정 → 낙찰 → 잔금완료 → 종결 / 패찰 / 중단
  lost_reason       text,
  analysis_snapshot jsonb,                   -- 제안한 시점의 판정과 금액
  proposed_at       timestamptz,
  next_action       text,
  next_action_on    date,
  version           int  not null,
  created_at        timestamptz not null,
  updated_at        timestamptz not null,
  unique (client_id, property_id)
);
create index deals_stage_idx on deals (stage);

-- ---------- 입찰 ----------
create table bids (
  id                 uuid primary key,
  deal_id            uuid not null references deals(id),
  bid_date           date not null,
  planned_price      bigint,
  client_approved_at timestamptz,            -- 고객이 입찰가를 승인한 시각
  submitted_price    bigint,
  deposit            bigint,
  result             text not null,          -- planned | won | lost | skipped | canceled
  winning_price      bigint,
  bidder_count       int,
  balance_due_on     date,                   -- 잔금 납부 기한
  version            int  not null,
  created_at         timestamptz not null,
  updated_at         timestamptz not null,
  unique (deal_id, bid_date)
);

-- ---------- 수수료 ----------
create table fees (
  id          uuid primary key,
  contract_id uuid not null references contracts(id),
  bid_id      uuid references bids(id),
  kind        text   not null,               -- consulting | success | expense
  amount      bigint not null,
  vat         bigint not null,
  due_on      date,
  paid_amount bigint not null default 0,
  paid_on     date,
  calculation jsonb  not null,               -- 계산 근거
  version     int    not null,
  created_at  timestamptz not null,
  updated_at  timestamptz not null,
  unique (bid_id, kind)
);
create index fees_contract_idx on fees (contract_id);

-- ---------- 상담·상태 변경 기록 ----------
create table activities (
  id         uuid primary key,
  client_id  uuid references clients(id),
  deal_id    uuid references deals(id),
  kind       text not null,
  body       text not null,
  user_id    uuid not null references users(id),
  created_at timestamptz not null
);
create index activities_client_idx on activities (client_id, created_at);

-- ---------- 권한 (테이블을 추가할 때마다 다시 실행) ----------
revoke all on all tables in schema public from anon, authenticated;
grant select, insert, update, delete on all tables in schema public to service_role;
