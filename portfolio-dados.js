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

function urlPublica(valor) {
  if (!valor) return '';
  try {
    const url = new URL(valor, document.baseURI);
    if (['https:', 'http:'].includes(url.protocol)) return url.href;
  } catch {
    return '';
  }
  return '';
}

function montarPagina(campos, secoesPublicadas) {
  const fragmento = document.querySelector('#portfolio-template').content.cloneNode(true);
  const walker = document.createTreeWalker(fragmento, NodeFilter.SHOW_COMMENT);
  while (walker.nextNode()) {
    const marcador = walker.currentNode;
    if (!marcador.data.startsWith('campo:')) continue;
    const valor = campos.get(marcador.data.slice(6)) ?? '';
    marcador.before(document.createTextNode(valor));
  }

  for (const atributo of ['alt', 'aria-label', 'placeholder', 'href', 'src']) {
    const binding = `data-campo-${atributo}`;
    for (const elemento of fragmento.querySelectorAll(`[${binding}]`)) {
      let valor = campos.get(elemento.getAttribute(binding)) ?? '';
      if (atributo === 'href' || atributo === 'src') valor = urlPublica(valor);
      if (valor || atributo === 'alt') elemento.setAttribute(atributo, valor);
      elemento.removeAttribute(binding);
    }
  }
  for (const secao of fragmento.querySelectorAll('main section[id]')) {
    if (secoesPublicadas.has(secao.id)) continue;
    secao.hidden = true;
    for (const link of fragmento.querySelectorAll(`a[href="#${secao.id}"]`)) link.hidden = true;
  }

  document.title = campos.get('seo-titulo') || document.title;
  for (const meta of document.querySelectorAll('meta[data-campo-content]')) {
    const valor = campos.get(meta.dataset.campoContent);
    if (valor) meta.content = valor;
  }
  document.querySelector('#portfolio-page').append(fragmento);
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

  montarPagina(campos, new Set(camposPublicos.map(campo => campo.secao)));
  return {
    texto: chave => campos.get(`interface-${chave}`) ?? '',
    temas,
    momentos: momentos.map(momento => ({ ...momento, imagem_url: urlPublica(momento.imagem_url) }))
      .filter(momento => momento.imagem_url),
    eixos
  };
}
