export const SUPABASE_URL = 'https://bioyzumwayatebamudlt.supabase.co';
export const SUPABASE_PUBLIC_KEY = 'sb_publishable_aKeA6cvDLLpJC3MtQoLslg_1ssA4fZT';

async function lerTabela(tabela, colunas, ordem, filtros = {}) {
  const url = new URL(`/rest/v1/${tabela}`, SUPABASE_URL);
  url.search = new URLSearchParams({ select: colunas, order: ordem, ...filtros });
  const resposta = await fetch(url, {
    headers: { apikey: SUPABASE_PUBLIC_KEY },
    signal: AbortSignal.timeout(12000)
  });
  if (!resposta.ok) throw new Error(`Falha em ${tabela} (HTTP ${resposta.status})`);
  return resposta.json();
}

export async function carregarPortfolio() {
  const [camposPublicos, temas, momentos, eixos] = await Promise.all([
    lerTabela('portfolio_campos', 'chave,secao,valor', 'chave.asc'),
    lerTabela('temas', 'id,eixo,categoria,titulo,resumo,publico,duracao,formato,icone,destaque,principal', 'ordem.asc,slug.asc', { publicado: 'eq.true' }),
    lerTabela('momentos', 'id,titulo,descricao,local,data,categoria,imagem_url,layout,cidade,publico,conteudo,temas_abordados,capa_foto_id,destaque,fotos:evento_fotos!evento_fotos_evento_id_fkey(id,storage_path,legenda,ordem)', 'destaque.desc,ordem.asc,slug.asc', { publicado: 'eq.true' }),
    lerTabela('portfolio_eixos', 'chave,nome', 'ordem.asc,chave.asc', { publicado: 'eq.true' })
  ]);
  const campos = new Map(camposPublicos.map(({ chave, valor }) => [chave, valor]));
  if (!campos.has('seo-titulo')) throw new Error('O conteúdo publicado está indisponível.');

  return {
    campos,
    secoesPublicadas: new Set(camposPublicos.map(campo => campo.secao)),
    temas,
    momentos: await montarAlbuns(momentos),
    eixos
  };
}

async function montarAlbuns(momentos) {
  const paths = momentos.flatMap(momento => momento.fotos.map(foto => foto.storage_path));
  if (!paths.length) return momentos;
  const url = new URL('/storage/v1/object/sign/momentos', SUPABASE_URL);
  const urls = new Map();
  try {
    const resposta = await fetch(url, {
      method: 'POST',
      headers: { apikey: SUPABASE_PUBLIC_KEY, 'content-type': 'application/json' },
      body: JSON.stringify({ paths, expiresIn: 900 }),
      signal: AbortSignal.timeout(8000)
    });
    if (!resposta.ok) throw new Error(`HTTP ${resposta.status}`);
    for (const arquivo of await resposta.json()) {
      if (arquivo.signedURL?.startsWith('/object/sign/')) {
        urls.set(arquivo.path, new URL('/storage/v1' + arquivo.signedURL, SUPABASE_URL).href);
      }
    }
  } catch (erro) {
    console.warn('Não foi possível carregar as fotos dos álbuns.', erro);
  }
  return momentos.map(momento => {
    const fotos = momento.fotos.map(foto => ({ ...foto, url: urls.get(foto.storage_path) }))
      .filter(foto => foto.url).sort((a, b) => a.ordem - b.ordem);
    const capa = fotos.find(foto => foto.id === momento.capa_foto_id)?.url || momento.imagem_url || fotos[0]?.url;
    return { ...momento, imagem_url: capa, fotos };
  });
}
