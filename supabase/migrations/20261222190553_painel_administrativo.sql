-- Controle de acesso, álbuns e edição do conteúdo do portfólio.
create schema if not exists portfolio_privado;
revoke all on schema portfolio_privado from public, anon, authenticated;
grant usage on schema portfolio_privado to authenticated;

create table portfolio_privado.administradores (
  email text primary key check (email = lower(btrim(email)))
);

create function portfolio_privado.eh_admin()
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1
    from auth.users u
    join portfolio_privado.administradores a on a.email = lower(u.email)
    where u.id = auth.uid() and u.email_confirmed_at is not null
  );
$$;
revoke all on function portfolio_privado.eh_admin() from public, anon;
grant execute on function portfolio_privado.eh_admin() to authenticated;

create function public.portfolio_eh_admin()
returns boolean language sql stable security invoker set search_path = ''
as $$ select portfolio_privado.eh_admin(); $$;
revoke all on function public.portfolio_eh_admin() from public, anon;
grant execute on function public.portfolio_eh_admin() to authenticated;

alter table public.momentos
  add column tipo text check (tipo in ('palestra', 'formacao', 'workshop', 'assessoria', 'evento', 'outro')),
  add column cidade text,
  add column publico text,
  add column conteudo text,
  add column temas_abordados text[] not null default '{}',
  add column destaque boolean not null default false,
  add column capa_foto_id uuid;

create table public.evento_fotos (
  id uuid primary key default gen_random_uuid(),
  evento_id uuid not null references public.momentos(id) on delete cascade,
  storage_path text not null unique,
  legenda text not null default '',
  largura integer not null check (largura > 0),
  altura integer not null check (altura > 0),
  ordem integer not null default 0 check (ordem >= 0),
  unique (evento_id, id),
  check (storage_path like evento_id::text || '/%')
);
create index evento_fotos_evento_ordem_idx on public.evento_fotos (evento_id, ordem, id);
alter table public.momentos add constraint momentos_capa_evento_fkey
  foreign key (id, capa_foto_id) references public.evento_fotos (evento_id, id)
  on delete set null (capa_foto_id);
alter table public.evento_fotos enable row level security;
revoke all on public.evento_fotos from public, anon, authenticated;
grant select on public.evento_fotos to anon, authenticated;

create policy evento_fotos_publicadas on public.evento_fotos for select to anon, authenticated
  using (exists (select 1 from public.momentos m where m.id = evento_id and m.publicado));

grant insert, update, delete on public.momentos, public.temas, public.evento_fotos to authenticated;
grant update (nome, ordem, publicado) on public.portfolio_secoes to authenticated;
grant update (valor) on public.portfolio_campos to authenticated;
grant update (nome, ordem, publicado) on public.portfolio_eixos to authenticated;

create policy momentos_admin on public.momentos for all to authenticated
  using ((select portfolio_privado.eh_admin())) with check ((select portfolio_privado.eh_admin()));
create policy temas_admin on public.temas for all to authenticated
  using ((select portfolio_privado.eh_admin())) with check ((select portfolio_privado.eh_admin()));
create policy evento_fotos_admin on public.evento_fotos for all to authenticated
  using ((select portfolio_privado.eh_admin())) with check ((select portfolio_privado.eh_admin()));
create policy portfolio_secoes_admin on public.portfolio_secoes for all to authenticated
  using ((select portfolio_privado.eh_admin())) with check ((select portfolio_privado.eh_admin()));
create policy portfolio_campos_admin on public.portfolio_campos for all to authenticated
  using ((select portfolio_privado.eh_admin())) with check ((select portfolio_privado.eh_admin()));
create policy portfolio_eixos_admin on public.portfolio_eixos for all to authenticated
  using ((select portfolio_privado.eh_admin())) with check ((select portfolio_privado.eh_admin()));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('momentos', 'momentos', false, 5242880, array['image/webp', 'image/jpeg']);

create policy momentos_storage_publicado on storage.objects for select to anon, authenticated
  using (bucket_id = 'momentos' and exists (
    select 1 from public.evento_fotos f
    join public.momentos m on m.id = f.evento_id
    where f.storage_path = name and m.publicado
  ));
create policy momentos_storage_admin_leitura on storage.objects for select to authenticated
  using (bucket_id = 'momentos' and (select portfolio_privado.eh_admin()));
create policy momentos_storage_admin_envio on storage.objects for insert to authenticated
  with check (bucket_id = 'momentos' and (select portfolio_privado.eh_admin()) and exists (
    select 1 from public.momentos m where m.id::text = (storage.foldername(name))[1]
  ));
create policy momentos_storage_admin_exclusao on storage.objects for delete to authenticated
  using (bucket_id = 'momentos' and (select portfolio_privado.eh_admin()));
