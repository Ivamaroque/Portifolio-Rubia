-- =====================================================================
-- Portfólio Rúbia Dantas — Esquema do banco (Supabase / PostgreSQL)
-- Como usar: Supabase > SQL Editor > New query > cole tudo > Run.
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------
-- ADMINISTRADORES
-- Apenas usuários listados aqui podem alterar dados e enviar fotos.
-- ---------------------------------------------------------------------
create table if not exists public.admins (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.admins where user_id = auth.uid());
$$;

grant execute on function public.is_admin() to anon, authenticated;

-- ---------------------------------------------------------------------
-- updated_at automático
-- ---------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------
-- EVENTOS (cada "momento"/álbum: ex. "Currais Novos — 22/12")
-- ---------------------------------------------------------------------
create table if not exists public.eventos (
  id               uuid primary key default gen_random_uuid(),
  titulo           text not null,                       -- ex.: "Currais Novos"
  data             date,                                -- ex.: 2026-12-22
  tipo             text not null default 'palestra'
                   check (tipo in ('palestra','formacao','workshop','assessoria','evento','outro')),
  cidade           text,                                -- ex.: "Currais Novos/RN"
  local            text,                                -- ex.: "Auditório da Secretaria de Educação"
  publico          text,                                -- ex.: "Professores do AEE"
  resumo           text,                                -- frase curta exibida no card
  conteudo         text,                                -- o que foi abordado (texto livre)
  temas_abordados  text[] not null default '{}',
  capa_url         text,                                -- foto de capa (opcional)
  publicado        boolean not null default false,
  destaque         boolean not null default false,
  ordem            integer not null default 0,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

create index if not exists eventos_data_idx on public.eventos (data desc);

drop trigger if exists eventos_updated_at on public.eventos;
create trigger eventos_updated_at before update on public.eventos
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- FOTOS DE CADA EVENTO
-- ---------------------------------------------------------------------
create table if not exists public.evento_fotos (
  id            uuid primary key default gen_random_uuid(),
  evento_id     uuid not null references public.eventos (id) on delete cascade,
  url           text not null,
  storage_path  text,                                   -- caminho no bucket (para excluir)
  legenda       text,
  largura       integer,
  altura        integer,
  ordem         integer not null default 0,
  created_at    timestamptz not null default now()
);

create index if not exists evento_fotos_evento_idx on public.evento_fotos (evento_id, ordem);

-- ---------------------------------------------------------------------
-- TEMAS DE PALESTRAS / FORMAÇÕES
-- ---------------------------------------------------------------------
create table if not exists public.temas (
  id          uuid primary key default gen_random_uuid(),
  categoria   text not null default 'palestra'
              check (categoria in ('palestra','workshop','formacao','assessoria')),
  titulo      text not null,
  resumo      text,
  publico     text,
  duracao     text,
  formato     text,
  icone       text default 'mic',
  destaque    boolean not null default false,
  publicado   boolean not null default true,
  ordem       integer not null default 0,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

drop trigger if exists temas_updated_at on public.temas;
create trigger temas_updated_at before update on public.temas
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- SEGURANÇA (Row Level Security)
-- Visitantes: leem apenas conteúdo publicado.
-- Admins: leem e alteram tudo.
-- ---------------------------------------------------------------------
alter table public.admins       enable row level security;
alter table public.eventos      enable row level security;
alter table public.evento_fotos enable row level security;
alter table public.temas        enable row level security;

drop policy if exists "admins_self_read" on public.admins;
create policy "admins_self_read" on public.admins
  for select to authenticated using (user_id = auth.uid());

drop policy if exists "eventos_leitura" on public.eventos;
create policy "eventos_leitura" on public.eventos
  for select using (publicado or public.is_admin());

drop policy if exists "eventos_admin" on public.eventos;
create policy "eventos_admin" on public.eventos
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "fotos_leitura" on public.evento_fotos;
create policy "fotos_leitura" on public.evento_fotos
  for select using (
    exists (select 1 from public.eventos e
            where e.id = evento_id and (e.publicado or public.is_admin()))
  );

drop policy if exists "fotos_admin" on public.evento_fotos;
create policy "fotos_admin" on public.evento_fotos
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "temas_leitura" on public.temas;
create policy "temas_leitura" on public.temas
  for select using (publicado or public.is_admin());

drop policy if exists "temas_admin" on public.temas;
create policy "temas_admin" on public.temas
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- ---------------------------------------------------------------------
-- STORAGE: bucket público "momentos" para as fotos
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public)
values ('momentos', 'momentos', true)
on conflict (id) do nothing;

drop policy if exists "momentos_leitura" on storage.objects;
create policy "momentos_leitura" on storage.objects
  for select using (bucket_id = 'momentos');

drop policy if exists "momentos_upload" on storage.objects;
create policy "momentos_upload" on storage.objects
  for insert to authenticated with check (bucket_id = 'momentos' and public.is_admin());

drop policy if exists "momentos_update" on storage.objects;
create policy "momentos_update" on storage.objects
  for update to authenticated using (bucket_id = 'momentos' and public.is_admin());

drop policy if exists "momentos_delete" on storage.objects;
create policy "momentos_delete" on storage.objects
  for delete to authenticated using (bucket_id = 'momentos' and public.is_admin());

-- ---------------------------------------------------------------------
-- TEMAS INICIAIS (opcional — rode apenas uma vez)
-- ---------------------------------------------------------------------
insert into public.temas (categoria, titulo, resumo, publico, duracao, formato, icone, destaque, ordem)
select * from (values
  ('palestra',   'Comunicação Alternativa na escola: dar voz para incluir', 'Como a CAA amplia a participação de estudantes com necessidades complexas de comunicação e o papel de cada profissional nesse processo.', 'Professores e gestores', '1h30 – 2h', 'Presencial ou on-line', 'chat', true, 1),
  ('palestra',   'Políticas públicas de educação especial: da lei à sala de aula', 'Caminhos para transformar diretrizes em acesso, participação e aprendizagem nas redes municipais e estaduais.', 'Secretarias e equipes técnicas', '2h', 'Presencial ou on-line', 'scale', false, 2),
  ('palestra',   'Autismo (TEA) e inclusão: escuta, estratégias e pertencimento', 'Reflexões e práticas para acolher estudantes com TEA, envolvendo escola, família e rede de apoio.', 'Educadores e famílias', '1h30', 'Presencial ou on-line', 'puzzle', false, 3),
  ('workshop',   'Tecnologia Assistiva na prática: recursos de baixo e alto custo', 'Oficina mão na massa para conhecer, adaptar e criar recursos que promovem autonomia e participação.', 'Professores do AEE e da sala comum', '4h', 'Presencial', 'hand', false, 4),
  ('workshop',   'Desenho Universal para Aprendizagem (DUA) no planejamento', 'Como planejar aulas acessíveis desde o início, beneficiando todos os estudantes da turma.', 'Coordenadores e professores', '3h – 4h', 'Presencial ou on-line', 'layers', false, 5),
  ('formacao',   'Formação colaborativa em Educação Especial', 'Percurso formativo que conecta fundamentos, recursos e os desafios vividos no cotidiano escolar, em parceria entre educação e saúde.', 'Redes de ensino', '20h – 40h', 'Módulos presenciais e on-line', 'users', true, 6),
  ('formacao',   'Acessibilidade comunicacional e audiodescrição', 'Introdução à audiodescrição, legendagem e acessibilidade em materiais e eventos escolares.', 'Profissionais da educação', '8h – 12h', 'Presencial ou on-line', 'eye', false, 7),
  ('assessoria', 'Assessoria para redes e secretarias de educação', 'Apoio à construção e implementação de ações de educação especial inclusiva em redes, secretarias e instituições.', 'Gestores públicos', 'Sob demanda', 'Acompanhamento contínuo', 'compass', false, 8),
  ('assessoria', 'Mentoria para equipes técnicas', 'Acompanhamento de equipes de secretarias para diagnóstico, planejamento e fortalecimento de políticas inclusivas.', 'Equipes técnicas', 'Encontros mensais', 'Híbrido', 'target', false, 9)
) as v
where not exists (select 1 from public.temas);

-- ---------------------------------------------------------------------
-- DEPOIS DE CRIAR O USUÁRIO DA RÚBIA (Authentication > Users > Add user)
-- troque o e-mail abaixo e rode:
-- ---------------------------------------------------------------------
-- insert into public.admins (user_id)
-- select id from auth.users where email = 'email-da-rubia@exemplo.com';
