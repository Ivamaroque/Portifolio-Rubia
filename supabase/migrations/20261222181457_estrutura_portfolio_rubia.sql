-- Estrutura inicial do portfólio.
create table public.portfolio_secoes (
  chave text primary key,
  nome text not null,
  ordem integer not null check (ordem >= 0),
  publicado boolean not null default false
);

create table public.portfolio_campos (
  chave text primary key,
  secao text not null references public.portfolio_secoes (chave),
  rotulo text not null,
  valor text not null,
  ordem integer not null check (ordem >= 0)
);

create table public.portfolio_eixos (
  chave text primary key,
  nome text not null unique,
  ordem integer not null check (ordem >= 0),
  publicado boolean not null default false
);

create table public.temas (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  eixo text references public.portfolio_eixos (chave),
  categoria text not null check (categoria in ('palestra', 'workshop', 'formacao', 'assessoria')),
  titulo text not null,
  resumo text not null,
  publico text,
  duracao text,
  formato text,
  icone text not null default 'mic',
  destaque boolean not null default false,
  principal boolean not null default false check (not principal or categoria = 'palestra'),
  ordem integer not null check (ordem >= 0),
  publicado boolean not null default false
);

create table public.momentos (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  titulo text not null,
  descricao text not null,
  local text,
  data date,
  categoria text not null,
  imagem_url text not null,
  layout text check (layout in ('wide', 'tall')),
  ordem integer not null check (ordem >= 0),
  publicado boolean not null default false
);

create index portfolio_campos_secao_ordem_idx on public.portfolio_campos (secao, ordem, chave);
create index portfolio_eixos_publicados_ordem_idx on public.portfolio_eixos (ordem, chave) where publicado;
create index temas_publicados_ordem_idx on public.temas (ordem, slug) where publicado;
create index temas_publicados_categoria_idx on public.temas (categoria, ordem, slug) where publicado;
create index temas_eixo_ordem_idx on public.temas (eixo, ordem, slug);
create unique index temas_palestra_principal_idx on public.temas (principal) where principal;
create index momentos_publicados_ordem_idx on public.momentos (ordem, slug) where publicado;
create index momentos_publicados_categoria_idx on public.momentos (categoria, ordem, slug) where publicado;

alter table public.portfolio_secoes enable row level security;
alter table public.portfolio_campos enable row level security;
alter table public.portfolio_eixos enable row level security;
alter table public.temas enable row level security;
alter table public.momentos enable row level security;

revoke all on public.portfolio_secoes, public.portfolio_campos, public.portfolio_eixos, public.temas, public.momentos
  from public, anon, authenticated;
grant select on public.portfolio_secoes, public.portfolio_campos, public.portfolio_eixos, public.temas, public.momentos
  to anon, authenticated;

create policy "Leitura de seções publicadas" on public.portfolio_secoes
  for select to anon, authenticated using (publicado);

create policy "Leitura de campos de seções publicadas" on public.portfolio_campos
  for select to anon, authenticated using (
    exists (select 1 from public.portfolio_secoes where chave = secao and publicado)
  );

create policy "Leitura de eixos publicados" on public.portfolio_eixos
  for select to anon, authenticated using (publicado);

create policy "Leitura de temas publicados" on public.temas
  for select to anon, authenticated using (
    publicado and (eixo is null or exists (
      select 1 from public.portfolio_eixos where chave = eixo and publicado
    ))
  );

create policy "Leitura de momentos publicados" on public.momentos
  for select to anon, authenticated using (publicado);
