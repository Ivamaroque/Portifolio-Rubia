-- Salva álbum e legendas na mesma transação.
create function public.portfolio_salvar_momento(p_momento jsonb, p_fotos jsonb default '[]'::jsonb)
returns public.momentos language plpgsql security invoker set search_path = ''
as $$
declare
  m public.momentos := jsonb_populate_record(null::public.momentos, p_momento);
  resultado public.momentos;
  atualizadas integer;
begin
  if not portfolio_privado.eh_admin() then
    raise exception 'Acesso administrativo necessário' using errcode = '42501';
  end if;
  if m.publicado and btrim(m.imagem_url) = '' and not exists (
    select 1 from public.evento_fotos f where f.evento_id = m.id
  ) then
    raise exception 'Adicione uma foto antes de publicar';
  end if;

  insert into public.momentos (
    id, slug, titulo, descricao, local, data, categoria, imagem_url, layout, ordem, publicado,
    tipo, cidade, publico, conteudo, temas_abordados, destaque, capa_foto_id
  ) values (
    m.id, m.slug, m.titulo, m.descricao, m.local, m.data, m.categoria, m.imagem_url, m.layout, m.ordem, m.publicado,
    m.tipo, m.cidade, m.publico, m.conteudo, m.temas_abordados, m.destaque, m.capa_foto_id
  )
  on conflict (id) do update set
    titulo = excluded.titulo, descricao = excluded.descricao, local = excluded.local, data = excluded.data,
    categoria = excluded.categoria, imagem_url = excluded.imagem_url, layout = excluded.layout,
    ordem = excluded.ordem, publicado = excluded.publicado, tipo = excluded.tipo, cidade = excluded.cidade,
    publico = excluded.publico, conteudo = excluded.conteudo, temas_abordados = excluded.temas_abordados,
    destaque = excluded.destaque, capa_foto_id = excluded.capa_foto_id
  returning * into resultado;

  update public.evento_fotos f set legenda = valores.legenda, ordem = valores.ordem
  from jsonb_to_recordset(p_fotos) as valores(id uuid, legenda text, ordem integer)
  where f.id = valores.id and f.evento_id = m.id;
  get diagnostics atualizadas = row_count;
  if atualizadas <> jsonb_array_length(p_fotos) then
    raise exception 'As fotos foram alteradas em outra sessão. Reabra o momento.';
  end if;
  return resultado;
end;
$$;

create function public.portfolio_salvar_tema(p_tema jsonb)
returns public.temas language plpgsql security invoker set search_path = ''
as $$
declare
  t public.temas := jsonb_populate_record(null::public.temas, p_tema);
  resultado public.temas;
begin
  if not portfolio_privado.eh_admin() then
    raise exception 'Acesso administrativo necessário' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(87214, 1);
  if t.principal then
    update public.temas set principal = false where principal and id <> t.id;
  end if;
  insert into public.temas (
    id, slug, eixo, categoria, titulo, resumo, publico, duracao, formato, icone, destaque, principal, ordem, publicado
  ) values (
    t.id, t.slug, t.eixo, t.categoria, t.titulo, t.resumo, t.publico, t.duracao, t.formato,
    t.icone, t.destaque, t.principal, t.ordem, t.publicado
  )
  on conflict (id) do update set
    eixo = excluded.eixo, categoria = excluded.categoria, titulo = excluded.titulo, resumo = excluded.resumo,
    publico = excluded.publico, duracao = excluded.duracao, formato = excluded.formato, icone = excluded.icone,
    destaque = excluded.destaque, principal = excluded.principal, ordem = excluded.ordem, publicado = excluded.publicado
  returning * into resultado;
  return resultado;
end;
$$;

revoke all on function public.portfolio_salvar_momento(jsonb, jsonb), public.portfolio_salvar_tema(jsonb) from public, anon;
grant execute on function public.portfolio_salvar_momento(jsonb, jsonb), public.portfolio_salvar_tema(jsonb) to authenticated;
