export async function carregarTemplate() {
  const arquivos = ['cabecalho.html', 'conteudo.html', 'rodape.html'];
  const partes = await Promise.all(arquivos.map(async arquivo => {
    const url = new URL(`../templates/portfolio/${arquivo}`, import.meta.url);
    const resposta = await fetch(url);
    if (!resposta.ok) throw new Error(`Falha ao carregar ${arquivo} (HTTP ${resposta.status})`);
    return resposta.text();
  }));
  const template = document.createElement('template');
  template.innerHTML = partes.join('');
  return template.content;
}

export function urlPublica(valor) {
  if (!valor) return '';
  try {
    const url = new URL(valor, document.baseURI);
    if (['https:', 'http:'].includes(url.protocol)) return url.href;
  } catch {
    return '';
  }
  return '';
}

export function montarPagina(fragmento, campos, secoesPublicadas) {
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

