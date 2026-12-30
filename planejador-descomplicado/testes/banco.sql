-- Simula o mínimo do Supabase num Postgres comum e confere as regras de acesso.
\set ON_ERROR_STOP 1
create role anon; create role authenticated; create role service_role bypassrls;
create schema auth; create table auth.users (id uuid primary key, email text, email_confirmed_at timestamptz);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('t.uid', true), '')::uuid $$;
grant usage on schema auth, public to anon, authenticated, service_role;
\i supabase/migrations/20260101000000_planejador.sql
insert into auth.users values ('00000000-0000-0000-0000-00000000000a','ana@x.com',now()),('00000000-0000-0000-0000-00000000000b','bia@x.com',now());
set role service_role; select registrar_compra('o1',' Ana@X.com','P17','purchase_approved','aprovada');
set role authenticated; set t.uid='00000000-0000-0000-0000-00000000000a';
do $$ begin assert tem_acesso(); insert into semanas(user_id,semana,dados) values (auth.uid(),'2026-12-28','{}');
  begin perform registrar_compra('o9','bia@x.com','P17','e','aprovada'); raise 'falhou: registrou'; exception when insufficient_privilege then null; end;
  begin perform 1 from compras; raise 'falhou: leu compras'; exception when insufficient_privilege then null; end; end $$;
set t.uid='00000000-0000-0000-0000-00000000000b';
do $$ begin assert not tem_acesso(); assert (select count(*) from semanas)=0;
  begin insert into semanas(user_id,semana,dados) values (auth.uid(),'2026-12-28','{}'); raise 'falhou: gravou sem compra'; exception when insufficient_privilege then null; end; end $$;
set role service_role; select registrar_compra('o1','ana@x.com','P17','refund','cancelada'); select registrar_compra('o1','ana@x.com','P17','purchase_approved','aprovada');
set role authenticated; set t.uid='00000000-0000-0000-0000-00000000000a';
do $$ begin assert not tem_acesso(); assert (select count(*) from semanas)=0; end $$;
set role service_role; select registrar_compra('o2','ana@x.com','P17','purchase_approved','aprovada'); -- comprou de novo
set role authenticated; do $$ begin assert tem_acesso(); assert (select count(*) from semanas)=1; end $$;
\echo REGRAS DO BANCO OK
