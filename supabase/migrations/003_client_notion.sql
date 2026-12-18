-- =====================================================================
-- 003_client_notion.sql : 노션 「고객」 DB에서 가져온 고객을 알아보는 칸
--   같은 고객을 다시 가져올 때 새로 만들지 않고 고치려고, 노션 페이지 id를 적어 둔다.
--   Supabase 대시보드 > SQL Editor 에 붙여 넣고 한 번 실행한다. 여러 번 실행해도 된다.
-- =====================================================================

alter table clients add column if not exists notion_page_id text;
create unique index if not exists clients_notion_page_id_idx on clients (notion_page_id);
