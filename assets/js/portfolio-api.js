const SUPABASE_URL = 'https://bioyzumwayatebamudlt.supabase.co';
const SUPABASE_PUBLIC_KEY = 'sb_publishable_aKeA6cvDLLpJC3MtQoLslg_1ssA4fZT';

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
    lerTabela('momentos', 'id,titulo,descricao,local,data,categoria,imagem_url,layout', 'ordem.asc,slug.asc', { publicado: 'eq.true' }),
    lerTabela('portfolio_eixos', 'chave,nome', 'ordem.asc,chave.asc', { publicado: 'eq.true' })
  ]);
  const campos = new Map(camposPublicos.map(({ chave, valor }) => [chave, valor]));
  if (!campos.has('seo-titulo')) throw new Error('O conteúdo publicado está indisponível.');

  return {
    campos,
    secoesPublicadas: new Set(camposPublicos.map(campo => campo.secao)),
    temas,
    momentos,
    eixos
  };
}
