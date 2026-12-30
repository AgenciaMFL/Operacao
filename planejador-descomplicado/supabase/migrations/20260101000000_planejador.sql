-- Compras confirmadas pela Cakto. Ninguém lê ou grava pelo app: só o webhook (service_role).
create table public.compras (
  pedido_id text primary key,
  email text not null check (email = lower(btrim(email))),
  produto_id text,
  status text not null check (status in ('aprovada', 'cancelada')),
  evento text not null,
  atualizado_em timestamptz not null default now()
);
create index compras_email on public.compras (email);
alter table public.compras enable row level security;
revoke all on public.compras from anon, authenticated;
grant select, insert, update, delete on public.compras to service_role;

-- Uma linha por usuária e semana; o app mescla as edições registro a registro.
create table public.semanas (
  user_id uuid not null references auth.users (id) on delete cascade,
  semana date not null,
  dados jsonb not null check (octet_length(dados::text) < 300000),
  atualizado_em timestamptz not null default now(),
  primary key (user_id, semana)
);
alter table public.semanas enable row level security;
revoke all on public.semanas from anon, authenticated;
grant select, insert, update on public.semanas to authenticated;

-- Existe compra ativa para o e-mail confirmado de quem está logada?
create function public.tem_acesso() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from auth.users u join public.compras c on c.email = lower(u.email)
    where u.id = auth.uid() and u.email_confirmed_at is not null and c.status = 'aprovada');
$$;
revoke execute on function public.tem_acesso() from public, anon;
grant execute on function public.tem_acesso() to authenticated;

create policy "só a dona, com compra ativa" on public.semanas for all to authenticated
  using (user_id = (select auth.uid()) and (select public.tem_acesso()))
  with check (user_id = (select auth.uid()) and (select public.tem_acesso()));

-- Reembolso é definitivo por pedido: um aviso de aprovação atrasado ou repetido não reabre o acesso.
create function public.registrar_compra(p_pedido text, p_email text, p_produto text, p_evento text, p_status text) returns void
language sql set search_path = '' as $$
  insert into public.compras as c (pedido_id, email, produto_id, status, evento)
  values (p_pedido, lower(btrim(p_email)), p_produto, p_status, p_evento)
  on conflict (pedido_id) do update set status = excluded.status, evento = excluded.evento, atualizado_em = now()
  where c.status <> 'cancelada';
$$;
revoke execute on function public.registrar_compra(text, text, text, text, text) from public, anon, authenticated;
grant execute on function public.registrar_compra(text, text, text, text, text) to service_role;
