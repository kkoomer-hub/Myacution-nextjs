-- =====================================================================
-- 999_check.sql : 테이블을 만든 뒤 확인하는 조회 (아무것도 바꾸지 않는다)
-- =====================================================================

-- 1) 테이블 목록. 001만 실행했으면 8개, 002까지 실행했으면 15개가 나와야 한다.
select table_name
from information_schema.tables
where table_schema = 'public' and table_type = 'BASE TABLE'
order by table_name;

-- 2) 외부용 역할의 권한. 결과가 0줄이어야 한다.
select grantee, table_name, privilege_type
from information_schema.role_table_grants
where table_schema = 'public' and grantee in ('anon', 'authenticated')
order by table_name, grantee;

-- 3) 트리거. 결과가 0줄이어야 한다.
select event_object_table, trigger_name
from information_schema.triggers
where trigger_schema = 'public';
