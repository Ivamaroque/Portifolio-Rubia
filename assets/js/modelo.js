  /* =====================================================================
     UTILITÁRIOS
     ===================================================================== */
  const CFG = window.SITE_CONFIG || { whatsapp: '5584987700764' };
  const LABELS = RD.CATEGORIAS_TEMA;
  const PLACEHOLDER_SLOTS = 3; // espaços "em breve" exibidos na galeria

  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const esc = (str = '') => String(str).replace(/[&<>"']/g, c => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c]));
  const icon = (name, extra = '') => `<svg class="icon ${extra}" aria-hidden="true"><use href="#i-${name}"/></svg>`;
  const waLink = (msg) => `https://wa.me/${CFG.whatsapp}?text=${encodeURIComponent(msg)}`;
  const DEFAULT_WA_MSG = 'Olá, Rúbia! Conheci seu trabalho pelo site e gostaria de conversar sobre uma palestra, formação ou assessoria em educação especial inclusiva.';
  function toast(msg) {
    const t = $('#toast'); t.textContent = msg; t.classList.add('is-visible');
    clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove('is-visible'), 3200);
  }

  document.documentElement.classList.add('js');
  $('#year').textContent = new Date().getFullYear();
  $$('[data-wa]').forEach(a => a.href = waLink(DEFAULT_WA_MSG));

  /* =====================================================================
     TEMAS — renderização + abas acessíveis
     ===================================================================== */
  let TEMAS = [];
  function renderThemes(filter = 'todos') {
    const panel = $('#themes-panel');
    const list = filter === 'todos' ? TEMAS : TEMAS.filter(t => t.categoria === filter);
    panel.innerHTML = list.map((t, i) => `
      <article class="theme-card" data-cat="${esc(t.categoria)}" style="animation-delay:${i * 60}ms">
        ${t.destaque ? '<span class="theme-card__star">Mais procurado</span>' : ''}
        <div class="theme-card__top">
          <span class="theme-card__icon">${icon(t.icone || 'mic')}</span>
          <span class="theme-card__cat">${esc(LABELS[t.categoria] || t.categoria)}</span>
        </div>
        <h3>${esc(t.titulo)}</h3>
        <p>${esc(t.resumo)}</p>
        <div class="theme-card__meta">
          <span>${icon('users')} ${esc(t.publico)}</span>
          <span>${icon('clock')} ${esc(t.duracao)}</span>
          <span>${icon('monitor')} ${esc(t.formato)}</span>
        </div>
        <a href="#contato" class="theme-card__cta" data-tema="${esc(t.titulo)}" data-formato="${esc(t.categoria)}">
          Quero este tema ${icon('arrow')}
        </a>
      </article>`).join('');
  }

  function setupTabs(tablist, onSelect) {
    const tabs = $$('[role="tab"]', tablist);
    function select(tab, focus) {
      tabs.forEach(t => { const on = t === tab; t.setAttribute('aria-selected', on); t.tabIndex = on ? 0 : -1; });
      if (focus) tab.focus();
      onSelect(tab);
    }
    tabs.forEach((tab, i) => {
      tab.addEventListener('click', () => select(tab));
      tab.addEventListener('keydown', e => {
        const k = e.key; let n = null;
        if (k === 'ArrowRight') n = tabs[(i + 1) % tabs.length];
        if (k === 'ArrowLeft') n = tabs[(i - 1 + tabs.length) % tabs.length];
        if (k === 'Home') n = tabs[0];
        if (k === 'End') n = tabs[tabs.length - 1];
        if (n) { e.preventDefault(); select(n, true); }
      });
    });
  }

  setupTabs($('#theme-tabs'), tab => renderThemes(tab.dataset.filter));
  setupTabs($('#traj-tabs'), tab => {
    $$('#trajetoria .panel').forEach(p => p.hidden = p.id !== tab.getAttribute('aria-controls'));
  });

  // "Quero este tema" -> preenche o formulário
  document.addEventListener('click', e => {
    const cta = e.target.closest('.theme-card__cta');
    if (!cta) return;
    const map = { palestra: 'Palestra', workshop: 'Workshop', formacao: 'Curso de formação', assessoria: 'Assessoria / consultoria' };
    $('#f-tema').value = cta.dataset.tema;
    $('#f-tipo').value = map[cta.dataset.formato] || 'Palestra';
    setTimeout(() => $('#f-nome').focus({ preventScroll: true }), 600);
  });

  /* =====================================================================
     MOMENTOS — álbuns agrupados por evento + filtros + modal com carrossel
     ===================================================================== */
  let EVENTOS = [];
  let lbEvento = null, lbIndex = 0;

  function renderGallery(tipo = 'todos') {
    const list = tipo === 'todos' ? EVENTOS : EVENTOS.filter(e => e.tipo === tipo);
    const items = list.map((ev, i) => {
      const d = RD.utils.formatDate(ev.data);
      const cover = ev.capa_url || (ev.fotos && ev.fotos[0] && ev.fotos[0].url) || 'assets/images/rubia-hero.png';
      const n = (ev.fotos || []).length;
      const cls = ev.destaque ? 'moment--wide' : '';
      return `
        <figure class="moment ${cls}" style="animation-delay:${i * 60}ms">
          <button type="button" data-evento="${esc(ev.id)}" aria-label="Abrir momento: ${esc(ev.titulo)}${d.curta ? ' — ' + d.curta : ''}">
            ${ev.data ? `<span class="moment__badge-date"><strong>${esc(d.dia)}</strong><small>${esc(d.mes)}</small></span>` : ''}
            ${n > 0 ? `<span class="moment__badge-photos">${icon('image')} ${n}</span>` : ''}
            <img src="${esc(cover)}" alt="${esc(ev.titulo)}" loading="lazy" decoding="async" />
            <figcaption class="moment__info">
              <small>${esc(RD.TIPOS[ev.tipo] || ev.tipo)}</small>
              <strong>${esc(ev.titulo)}${d.curta ? ` · ${esc(d.curta)}` : ''}</strong>
              <span>${esc([ev.cidade || ev.local, ev.resumo].filter(Boolean).join(' · '))}</span>
            </figcaption>
          </button>
        </figure>`;
    });

    const slots = tipo === 'todos' ? Math.max(0, PLACEHOLDER_SLOTS - Math.max(0, list.length - 1)) : 0;
    for (let i = 0; i < slots; i++) {
      items.push(`<div class="moment moment--placeholder" aria-hidden="true">
        ${icon('image')}<strong>Espaço para um novo momento</strong><span>Palestras, eventos e formações</span></div>`);
    }
    $('#gallery').innerHTML = items.join('');
  }

  function renderFilters() {
    const tipos = [...new Set(EVENTOS.map(e => e.tipo).filter(Boolean))];
    const box = $('#moment-filters');
    const btns = [{ k: 'todos', label: 'Todos' }, ...tipos.map(k => ({ k, label: RD.TIPOS[k] || k }))];
    box.innerHTML = btns.map((b, i) => `<button class="filter" type="button" aria-pressed="${i === 0}" data-tipo="${esc(b.k)}">${esc(b.label)}</button>`).join('');
    box.addEventListener('click', e => {
      const b = e.target.closest('.filter'); if (!b) return;
      $$('.filter', box).forEach(x => x.setAttribute('aria-pressed', x === b));
      renderGallery(b.dataset.tipo);
    });
  }

  function formatContent(text = '') {
    if (!text.trim()) return '';
    const blocks = text.trim().split(/\n\s*\n/);
    return blocks.map(block => {
      const lines = block.split('\n').map(l => l.trim()).filter(Boolean);
      const isList = lines.length > 0 && lines.every(l => /^[•\-*]/.test(l));
      if (isList) {
        return `<ul>${lines.map(l => `<li>${esc(l.replace(/^[•\-*]\s*/, ''))}</li>`).join('')}</ul>`;
      }
      return `<p>${lines.map(esc).join('<br />')}</p>`;
    }).join('');
  }

  function renderLightboxPhoto() {
    if (!lbEvento) return;
    const fotos = (lbEvento.fotos && lbEvento.fotos.length)
      ? lbEvento.fotos
      : [{ url: lbEvento.capa_url || 'assets/images/rubia-hero.png', legenda: '' }];
    lbIndex = (lbIndex + fotos.length) % fotos.length;
    const atual = fotos[lbIndex];

    $('#lb-img').src = atual.url;
    $('#lb-img').alt = atual.legenda || lbEvento.titulo;

    const cap = $('#lb-caption');
    cap.textContent = atual.legenda || '';
    cap.hidden = !atual.legenda;

    const multi = fotos.length > 1;
    $('#lb-prev').hidden = !multi;
    $('#lb-next').hidden = !multi;

    const thumbs = $('#lb-thumbs');
    thumbs.hidden = !multi;
    if (multi) {
      thumbs.innerHTML = fotos.map((f, i) => `
        <button type="button" data-thumb="${i}" aria-current="${i === lbIndex}" aria-label="Ver foto ${i + 1}">
          <img src="${esc(f.url)}" alt="" />
        </button>`).join('');
    }
  }

  const lb = $('#lightbox');
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-evento]'); if (!b) return;
    const ev = EVENTOS.find(x => String(x.id) === b.dataset.evento); if (!ev) return;
    lbEvento = ev;
    lbIndex = 0;

    const d = RD.utils.formatDate(ev.data);
    $('#lb-cat').textContent = RD.TIPOS[ev.tipo] || ev.tipo || '';
    $('#lb-title').textContent = ev.titulo + (d.curta ? ` · ${d.curta}` : '');

    const metaRows = [
      d.longa && `<div>${icon('calendar')} <span>${esc(d.longa)}</span></div>`,
      (ev.local || ev.cidade) && `<div>${icon('pin')} <span>${esc([ev.local, ev.cidade].filter(Boolean).join(' · '))}</span></div>`,
      ev.publico && `<div>${icon('users')} <span>${esc(ev.publico)}</span></div>`
    ].filter(Boolean);
    $('#lb-meta').innerHTML = metaRows.join('');
    $('#lb-meta').hidden = !metaRows.length;

    const bodyHtml = formatContent(ev.conteudo || ev.resumo || '');
    $('#lb-desc').innerHTML = bodyHtml;

    const tags = ev.temas_abordados || [];
    $('#lb-tags').innerHTML = tags.map(t => `<span class="tag">${esc(t)}</span>`).join('');
    $('#lb-tags').hidden = !tags.length;

    renderLightboxPhoto();
    lb.showModal();
  });

  $('#lb-prev').addEventListener('click', () => { lbIndex--; renderLightboxPhoto(); });
  $('#lb-next').addEventListener('click', () => { lbIndex++; renderLightboxPhoto(); });
  $('#lb-thumbs').addEventListener('click', e => {
    const b = e.target.closest('[data-thumb]'); if (!b) return;
    lbIndex = +b.dataset.thumb; renderLightboxPhoto();
  });
  $('#lb-close').addEventListener('click', () => lb.close());
  lb.addEventListener('click', e => { if (e.target === lb) lb.close(); });
  lb.addEventListener('keydown', e => {
    if (e.key === 'ArrowLeft') { lbIndex--; renderLightboxPhoto(); }
    if (e.key === 'ArrowRight') { lbIndex++; renderLightboxPhoto(); }
  });

  /* =====================================================================
     FORMULÁRIO DE CONVITE -> WhatsApp
     ===================================================================== */
  $('#invite-form').addEventListener('submit', e => {
    e.preventDefault();
    const f = new FormData(e.target);
    if (!f.get('nome').trim()) { toast('Por favor, informe seu nome.'); $('#f-nome').focus(); return; }
    const linhas = [
      'Olá, Rúbia! Conheci seu trabalho pelo site e gostaria de fazer um convite.',
      '', `*Nome:* ${f.get('nome')}`,
      f.get('instituicao') && `*Instituição:* ${f.get('instituicao')}`,
      `*Formato:* ${f.get('formato')}`,
      f.get('tema') && `*Tema:* ${f.get('tema')}`,
      f.get('data') && `*Data prevista:* ${f.get('data')}`,
      f.get('mensagem') && `\n${f.get('mensagem')}`
    ].filter(Boolean);
    window.open(waLink(linhas.join('\n')), '_blank', 'noopener');
  });

  /* =====================================================================
     NAVEGAÇÃO, ACESSIBILIDADE E MOVIMENTO
     ===================================================================== */
  const navbar = $('#navbar'), backTop = $('#back-top');
  const onScroll = () => {
    navbar.classList.toggle('is-scrolled', scrollY > 10);
    backTop.classList.toggle('is-visible', scrollY > 600);
  };
  addEventListener('scroll', onScroll, { passive: true }); onScroll();
  backTop.addEventListener('click', () => scrollTo({ top: 0, behavior: 'smooth' }));

  // Menu mobile
  const ham = $('#hamburger'), menu = $('#nav-menu');
  const setMenu = open => {
    menu.classList.toggle('is-open', open);
    ham.setAttribute('aria-expanded', open);
    ham.setAttribute('aria-label', open ? 'Fechar menu' : 'Abrir menu');
    ham.querySelector('use').setAttribute('href', open ? '#i-x' : '#i-menu');
  };
  ham.addEventListener('click', () => setMenu(!menu.classList.contains('is-open')));
  $$('a', menu).forEach(a => a.addEventListener('click', () => setMenu(false)));
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && menu.classList.contains('is-open')) { setMenu(false); ham.focus(); } });

  // Link ativo
  const links = $$('a', menu);
  const spy = new IntersectionObserver(entries => entries.forEach(en => {
    if (!en.isIntersecting) return;
    links.forEach(l => l.toggleAttribute('aria-current', l.getAttribute('href') === '#' + en.target.id));
    links.forEach(l => l.hasAttribute('aria-current') && l.setAttribute('aria-current', 'true'));
  }), { rootMargin: '-45% 0px -50% 0px' });
  $$('main section[id]').forEach(s => spy.observe(s));

  // Tema claro/escuro
  const themeBtn = $('#theme-toggle');
  function applyTheme(t) {
    document.documentElement.dataset.theme = t;
    const dark = t === 'dark';
    themeBtn.setAttribute('aria-pressed', dark);
    themeBtn.setAttribute('aria-label', dark ? 'Ativar tema claro' : 'Ativar tema escuro de alto contraste');
    themeBtn.querySelector('use').setAttribute('href', dark ? '#i-sun' : '#i-moon');
    themeBtn.querySelector('.theme-label').textContent = dark ? 'Claro' : 'Escuro';
    localStorage.setItem('rd-theme', t);
  }
  applyTheme(localStorage.getItem('rd-theme') || 'light');
  themeBtn.addEventListener('click', () => applyTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'));

  // Tamanho da fonte
  let scale = parseFloat(localStorage.getItem('rd-font') || '1');
  const applyScale = () => { document.documentElement.style.setProperty('--fs-scale', scale); localStorage.setItem('rd-font', scale); };
  applyScale();
  $$('[data-font]').forEach(b => b.addEventListener('click', () => {
    const a = b.dataset.font;
    scale = a === 'reset' ? 1 : Math.min(1.3, Math.max(.9, +(scale + (a === 'up' ? .1 : -.1)).toFixed(2)));
    applyScale();
  }));

  // Marquee contínuo (duplica conteúdo)
  const track = $('#marquee-track'); track.innerHTML += track.innerHTML;

  // Reveal on scroll
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const reveals = $$('.reveal');
  if (reduce || !('IntersectionObserver' in window)) reveals.forEach(r => r.classList.add('is-visible'));
  else {
    const io = new IntersectionObserver(es => es.forEach(en => {
      if (en.isIntersecting) { en.target.classList.add('is-visible'); io.unobserve(en.target); }
    }), { threshold: .12, rootMargin: '0px 0px -6% 0px' });
    reveals.forEach(r => io.observe(r));
  }

  /* =====================================================================
     INICIALIZAÇÃO
     ===================================================================== */
  (async () => {
    [TEMAS, EVENTOS] = await Promise.all([
      RD.temas.list({ publicados: true }),
      RD.eventos.list({ publicados: true })
    ]);

    // contadores das abas + opções do formulário
    $$('[data-count]').forEach(el => {
      const k = el.dataset.count;
      el.textContent = k === 'todos' ? TEMAS.length : TEMAS.filter(t => t.categoria === k).length;
    });
    $('#f-tema').insertAdjacentHTML('beforeend', TEMAS.map(t => `<option>${esc(t.titulo)}</option>`).join(''));

    renderThemes();
    renderFilters();
    renderGallery();
  })();
