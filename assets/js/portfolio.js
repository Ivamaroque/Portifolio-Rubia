import { carregarPortfolio } from './portfolio-api.js';
import { carregarTemplate, montarPagina, urlPublica } from './portfolio-view.js';

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const esc = (valor = '') => String(valor ?? '').replace(/[&<>"']/g, c => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
})[c]);
const icone = nome => `<svg class="icon" aria-hidden="true"><use href="#i-${esc(nome)}"/></svg>`;

function configurarAbas(lista, selecionar) {
  const abas = $$('[role="tab"]', lista);
  function ativar(aba, focar = false) {
    for (const item of abas) {
      item.setAttribute('aria-selected', item === aba);
      item.tabIndex = item === aba ? 0 : -1;
    }
    if (focar) aba.focus();
    selecionar(aba);
  }
  abas.forEach((aba, indice) => {
    aba.addEventListener('click', () => ativar(aba));
    aba.addEventListener('keydown', evento => {
      const destinos = {
        ArrowRight: (indice + 1) % abas.length, ArrowLeft: (indice + abas.length - 1) % abas.length,
        Home: 0, End: abas.length - 1
      };
      const destino = destinos[evento.key];
      if (!Number.isInteger(destino)) return;
      evento.preventDefault();
      ativar(abas[destino], true);
    });
  });
}

function configurarTemas(temas, eixos, texto) {
  const painel = $('#themes-panel');
  const filtroEixo = $('#theme-axis');
  const nomes = new Map(eixos.map(({ chave, nome }) => [chave, nome]));
  const campoTema = $('#f-tema');
  let categoria = 'todos';

  function renderizar() {
    const filtrados = temas.filter(tema => !filtroEixo.value || tema.eixo === filtroEixo.value);
    for (const contador of $$('[data-count]')) {
      const filtro = contador.dataset.count;
      contador.textContent = filtro === 'todos' ? filtrados.length :
        filtrados.filter(tema => tema.categoria === filtro).length;
    }
    const visiveis = filtrados.filter(tema => categoria === 'todos' || tema.categoria === categoria);
    painel.innerHTML = visiveis.map(tema => {
      const selo = tema.principal ? texto('palestra-principal') : tema.destaque ? texto('destaque') : '';
      const detalhes = [['users', tema.publico], ['clock', tema.duracao], ['monitor', tema.formato]]
        .filter(([, valor]) => valor)
        .map(([simbolo, valor]) => `<span>${icone(simbolo)} ${esc(valor)}</span>`).join('');
      return `<article class="theme-card" data-cat="${esc(tema.categoria)}">
        ${selo ? `<span class="theme-card__star">${esc(selo)}</span>` : ''}
        <div class="theme-card__top">
          <span class="theme-card__icon">${icone(tema.icone)}</span>
          <span class="theme-card__cat">${esc(texto('categoria-' + tema.categoria))}</span>
        </div>
        ${tema.eixo ? `<small class="theme-card__axis">${esc(nomes.get(tema.eixo))}</small>` : ''}
        <h3>${esc(tema.titulo)}</h3>
        <p>${esc(tema.resumo)}</p>
        ${detalhes ? `<div class="theme-card__meta">${detalhes}</div>` : ''}
        ${$('#contato').hidden ? '' : `<a href="#contato" class="theme-card__cta" data-tema="${esc(tema.id)}">
          ${esc(texto('tema-cta'))} ${icone('arrow')}
        </a>`}
      </article>`;
    }).join('') || `<p>${esc(texto('temas-vazio'))}</p>`;
  }

  filtroEixo.setAttribute('aria-label', texto('filtrar-eixos'));
  filtroEixo.add(new Option(texto('todos-eixos'), ''));
  for (const { nome, chave } of eixos) filtroEixo.add(new Option(nome, chave));
  filtroEixo.hidden = !eixos.length;
  filtroEixo.addEventListener('change', renderizar);

  configurarAbas($('#theme-tabs'), aba => {
    categoria = aba.dataset.filter;
    painel.setAttribute('aria-labelledby', aba.id);
    renderizar();
  });
  const temasOrdenados = [...temas].sort((a, b) => a.titulo.localeCompare(b.titulo, 'pt-BR'));
  for (const tema of temasOrdenados) campoTema.add(new Option(tema.titulo, tema.id));
  painel.addEventListener('click', evento => {
    const link = evento.target.closest('[data-tema]');
    if (!link) return;
    const tema = temas.find(item => item.id === link.dataset.tema);
    campoTema.value = tema.id;
    $('#f-tipo').value = tema.categoria;
    $('#f-nome').focus({ preventScroll: true });
  });
  renderizar();
}

function configurarGaleria(momentos, texto) {
  const filtros = $('#moment-filters');
  const galeria = $('#gallery');
  const lightbox = $('#lightbox');
  const formatarData = new Intl.DateTimeFormat('pt-BR', { timeZone: 'UTC' });
  const legenda = momento => [momento.local, momento.cidade, momento.data && formatarData.format(new Date(momento.data))]
    .filter(Boolean).join(' · ');

  function renderizar(categoria = '') {
    const itens = momentos.filter(momento => !categoria || momento.categoria === categoria);
    galeria.innerHTML = itens.map(momento => `
      <figure class="moment${momento.layout ? ' moment--' + esc(momento.layout) : ''}">
        <button type="button" data-moment="${esc(momento.id)}" aria-label="${esc(texto('ampliar'))}: ${esc(momento.titulo)}">
          <img src="${esc(momento.imagem_url)}" alt="${esc(momento.titulo)}" loading="lazy" decoding="async" />
          <span class="moment__info">
            <small>${esc(momento.categoria)}</small>
            <strong>${esc(momento.titulo)}</strong>
            <span>${esc(legenda(momento))}</span>
          </span>
        </button>
      </figure>`).join('') || `<p>${esc(texto('momentos-vazio'))}</p>`;
  }

  const categorias = ['', ...new Set(momentos.map(momento => momento.categoria))];
  filtros.hidden = categorias.length < 2;
  for (const categoria of categorias) {
    const botao = document.createElement('button');
    botao.type = 'button';
    botao.className = 'filter';
    botao.textContent = categoria || texto('todos-momentos');
    botao.setAttribute('aria-pressed', !categoria);
    botao.addEventListener('click', () => {
      for (const item of filtros.children) item.setAttribute('aria-pressed', item === botao);
      renderizar(categoria);
    });
    filtros.append(botao);
  }

  galeria.addEventListener('click', evento => {
    const botao = evento.target.closest('[data-moment]');
    if (!botao) return;
    const momento = momentos.find(item => item.id === botao.dataset.moment);
    const fotos = $('#lb-fotos');
    const nota = $('#lb-legenda');
    const exibirFoto = (url, legenda = '') => {
      $('#lb-img').src = url;
      $('#lb-img').alt = legenda || momento.titulo;
      nota.textContent = legenda;
      nota.hidden = !legenda;
      for (const botao of fotos.children) botao.setAttribute('aria-pressed', botao.dataset.url === url);
    };
    const album = momento.fotos.slice();
    if (!album.some(foto => foto.url === momento.imagem_url)) album.unshift({ url: momento.imagem_url });
    fotos.replaceChildren(...album.map((foto, indice) => {
      const botao = document.createElement('button');
      botao.type = 'button';
      botao.textContent = String(indice + 1);
      botao.dataset.url = foto.url;
      botao.setAttribute('aria-label', foto.legenda || `Foto ${indice + 1}`);
      botao.addEventListener('click', () => exibirFoto(foto.url, foto.legenda));
      return botao;
    }));
    fotos.hidden = album.length < 2;
    exibirFoto(momento.imagem_url, album.find(foto => foto.url === momento.imagem_url)?.legenda);
    $('#lb-cat').textContent = momento.categoria;
    $('#lb-title').textContent = momento.titulo;
    $('#lb-meta').textContent = legenda(momento);
    $('#lb-desc').textContent = momento.descricao;
    for (const [seletor, valor] of [['#lb-conteudo', momento.conteudo], ['#lb-publico', momento.publico]]) {
      $(seletor).textContent = valor || '';
      $(seletor).hidden = !valor;
    }
    const temasAbordados = $('#lb-temas');
    temasAbordados.replaceChildren(...momento.temas_abordados.map(tema => {
      const tag = document.createElement('li');
      tag.className = 'tag';
      tag.textContent = tema;
      return tag;
    }));
    temasAbordados.hidden = !temasAbordados.children.length;
    lightbox.showModal();
  });
  $('#lb-close').addEventListener('click', () => lightbox.close());
  lightbox.addEventListener('click', evento => {
    if (evento.target === lightbox) lightbox.close();
  });
  renderizar();
}

function configurarContato(texto) {
  const telefone = texto('whatsapp').replace(/\D/g, '');
  const linkWhatsapp = mensagem => `https://wa.me/${telefone}?text=${encodeURIComponent(mensagem)}`;
  const formatarData = new Intl.DateTimeFormat('pt-BR', { timeZone: 'UTC' });
  for (const link of $$('[data-wa]')) link.href = linkWhatsapp(texto('mensagem-whatsapp'));
  $('#invite-form').addEventListener('submit', evento => {
    evento.preventDefault();
    const dados = new FormData(evento.currentTarget);
    const formato = dados.get('formato') && $('#f-tipo').selectedOptions[0]?.textContent;
    const tema = dados.get('tema') && $('#f-tema').selectedOptions[0]?.textContent;
    const data = $('#f-data').valueAsDate;
    const linhas = [
      ['nome', dados.get('nome')], ['instituicao', dados.get('instituicao')],
      ['formato', formato], ['tema', tema], ['data', data && formatarData.format(data)]
    ].filter(([, valor]) => valor?.trim()).map(([campo, valor]) => `*${texto('form-' + campo)}:* ${valor.trim()}`);
    const mensagem = [texto('mensagem-convite'), linhas.join('\n'), dados.get('mensagem')?.trim()]
      .filter(Boolean).join('\n\n');
    window.open(linkWhatsapp(mensagem), '_blank', 'noopener');
  });
}

function configurarNavegacao(texto) {
  const barra = $('#navbar');
  const voltar = $('#back-top');
  const menu = $('#nav-menu');
  const hamburguer = $('#hamburger');
  const reduzirMovimento = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const links = $$('a', menu);
  function atualizarRolagem() {
    barra.classList.toggle('is-scrolled', scrollY > 10);
    voltar.classList.toggle('is-visible', scrollY > 600);
  }
  addEventListener('scroll', atualizarRolagem, { passive: true });
  atualizarRolagem();
  voltar.addEventListener('click', () => scrollTo({ top: 0, behavior: reduzirMovimento ? 'instant' : 'smooth' }));

  function exibirMenu(aberto) {
    menu.classList.toggle('is-open', aberto);
    hamburguer.setAttribute('aria-expanded', aberto);
    hamburguer.setAttribute('aria-label', texto(aberto ? 'menu-fechar' : 'menu-abrir'));
    $('use', hamburguer).setAttribute('href', aberto ? '#i-x' : '#i-menu');
  }
  hamburguer.addEventListener('click', () => exibirMenu(!menu.classList.contains('is-open')));
  for (const link of links) link.addEventListener('click', () => exibirMenu(false));
  document.addEventListener('keydown', evento => {
    if (evento.key === 'Escape' && menu.classList.contains('is-open')) {
      exibirMenu(false);
      hamburguer.focus();
    }
  });

  const animados = $$('.reveal');
  if (reduzirMovimento || !('IntersectionObserver' in window)) {
    for (const elemento of animados) elemento.classList.add('is-visible');
  } else {
    const revelar = new IntersectionObserver(entradas => {
      for (const { target, isIntersecting } of entradas) {
        if (!isIntersecting) continue;
        target.classList.add('is-visible');
        revelar.unobserve(target);
      }
    }, { threshold: 0.12, rootMargin: '0px 0px -6% 0px' });
    for (const elemento of animados) revelar.observe(elemento);
  }
  if ('IntersectionObserver' in window) {
    const destacar = new IntersectionObserver(entradas => {
      for (const { target, isIntersecting } of entradas) {
        if (!isIntersecting) continue;
        for (const link of links) {
          if (link.hash === '#' + target.id) link.setAttribute('aria-current', 'true');
          else link.removeAttribute('aria-current');
        }
      }
    }, { rootMargin: '-45% 0px -50% 0px' });
    for (const secao of $$('main section[id]:not([hidden])')) destacar.observe(secao);
  }

  configurarAbas($('#traj-tabs'), aba => {
    for (const painel of $$('#trajetoria .panel')) painel.hidden = painel.id !== aba.getAttribute('aria-controls');
  });
  const faixa = $('#marquee-track');
  for (const item of [...faixa.children]) faixa.append(item.cloneNode(true));
}

function navegarParaAncora() {
  const ancora = location.hash.slice(1);
  const antigo = { solucoes: 'temas', atuacao: 'trajetoria', formacao: 'trajetoria' };
  if (ancora === 'atuacao' || ancora === 'formacao') document.getElementById('tab-' + ancora).click();
  document.getElementById(antigo[ancora] || ancora)?.scrollIntoView();
}

function configurarAcessibilidade(texto) {
  const raiz = document.documentElement;
  const botao = $('#theme-toggle');
  function aplicarTema(tema) {
    const escuro = tema === 'dark';
    raiz.dataset.theme = escuro ? 'dark' : 'light';
    botao.setAttribute('aria-pressed', escuro);
    botao.setAttribute('aria-label', texto(escuro ? 'ativar-claro' : 'ativar-escuro'));
    $('use', botao).setAttribute('href', escuro ? '#i-sun' : '#i-moon');
    $('.theme-label', botao).textContent = texto(escuro ? 'tema-claro' : 'tema-escuro');
  }
  aplicarTema(localStorage.getItem('rd-theme'));
  botao.addEventListener('click', () => {
    aplicarTema(raiz.dataset.theme === 'dark' ? 'light' : 'dark');
    localStorage.setItem('rd-theme', raiz.dataset.theme);
  });
  let escala = Number(localStorage.getItem('rd-font')) || 1;
  raiz.style.setProperty('--fs-scale', escala);
  for (const controle of $$('[data-font]')) {
    controle.addEventListener('click', () => {
      const acao = controle.dataset.font;
      escala = acao === 'reset' ? 1 : Math.min(1.3, Math.max(0.9, escala + (acao === 'up' ? 0.1 : -0.1)));
      raiz.style.setProperty('--fs-scale', escala);
      localStorage.setItem('rd-font', escala);
    });
  }
}

async function iniciar() {
  try {
    const [dados, fragmento] = await Promise.all([carregarPortfolio(), carregarTemplate()]);
    const { campos, secoesPublicadas, temas, momentos, eixos } = dados;
    const texto = chave => campos.get(`interface-${chave}`) ?? '';
    const momentosVisiveis = momentos
      .map(momento => ({ ...momento, imagem_url: urlPublica(momento.imagem_url) }))
      .filter(momento => momento.imagem_url);
    montarPagina(fragmento, campos, secoesPublicadas);
    $('#year').textContent = new Date().getFullYear();
    configurarTemas(temas, eixos, texto);
    configurarGaleria(momentosVisiveis, texto);
    configurarContato(texto);
    configurarAcessibilidade(texto);
    configurarNavegacao(texto);
    document.documentElement.classList.add('js');
    $('#portfolio-page').hidden = false;
    $('#portfolio-status').hidden = true;
    if (location.hash) navegarParaAncora();
    addEventListener('hashchange', () => {
      if (['#solucoes', '#atuacao', '#formacao'].includes(location.hash)) navegarParaAncora();
    });
  } catch (erro) {
    console.error('Erro ao carregar o portfólio:', erro);
    const estado = $('#portfolio-status');
    estado.classList.add('is-error');
    const textoEl = $('.portfolio-loader__text', estado);
    if (textoEl) {
      textoEl.innerHTML = '<strong>Não foi possível carregar o portfólio</strong><span>Verifique sua conexão e tente novamente.</span>';
    } else {
      estado.textContent = 'Não foi possível carregar o portfólio. ';
    }
    const tentar = document.createElement('button');
    tentar.type = 'button';
    tentar.className = 'portfolio-loader__retry';
    tentar.textContent = 'Tentar novamente';
    tentar.addEventListener('click', () => location.reload());
    ($('.portfolio-loader__card', estado) || estado).append(tentar);
  }
}

iniciar();
