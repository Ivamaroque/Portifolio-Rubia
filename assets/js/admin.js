  (function () {
    'use strict';

    /* ================================================================
       UTILITÁRIOS
       ================================================================ */
    const $ = (s, el = document) => el.querySelector(s);
    const $$ = (s, el = document) => [...el.querySelectorAll(s)];
    const esc = (v = '') => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const icon = (n, cls = '') => `<svg class="icon ${cls}" aria-hidden="true"><use href="#i-${n}"/></svg>`;
    const fmt = RD.utils.formatDate;
    const plural = (n, s, p) => `${n} ${n === 1 ? s : p}`;

    function toast(msg, type = 'ok') {
      const t = $('#toast');
      t.innerHTML = icon(type === 'error' ? 'alert' : 'check-circle') + `<span>${esc(msg)}</span>`;
      t.classList.toggle('is-error', type === 'error');
      t.classList.add('is-visible');
      clearTimeout(toast._t);
      toast._t = setTimeout(() => t.classList.remove('is-visible'), type === 'error' ? 5000 : 2800);
    }

    function confirmDialog(title, text, okLabel = 'Excluir') {
      return new Promise(resolve => {
        const d = $('#confirm-dialog');
        $('#confirm-title').textContent = title;
        $('#confirm-text').textContent = text;
        $('#confirm-ok').textContent = okLabel;
        const done = v => { d.close(); cleanup(); resolve(v); };
        const ok = () => done(true), cancel = () => done(false);
        const onClose = () => { cleanup(); resolve(false); };
        function cleanup() {
          $('#confirm-ok').removeEventListener('click', ok);
          $('#confirm-cancel').removeEventListener('click', cancel);
          d.removeEventListener('cancel', onClose);
        }
        $('#confirm-ok').addEventListener('click', ok);
        $('#confirm-cancel').addEventListener('click', cancel);
        d.addEventListener('cancel', onClose);
        d.showModal();
        $('#confirm-cancel').focus();
      });
    }

    const fillSelect = (sel, map) => { sel.innerHTML += Object.entries(map).map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join(''); };

    /* ================================================================
       ESTADO
       ================================================================ */
    const state = {
      eventos: [],
      temas: [],
      filters: { q: '', tipo: '', status: '' },
      editing: null,    // { ev, fotos, isNew, dirty, persisted }
      temaEditing: null
    };

    /* ================================================================
       AUTENTICAÇÃO
       ================================================================ */
    async function boot() {
      fillSelect($('#ev-tipo'), RD.TIPOS);
      fillSelect($('#ev-tipo-sel'), RD.TIPOS);
      fillSelect($('#tm-categoria'), RD.CATEGORIAS_TEMA);
      $('#icon-picker').innerHTML = RD.ICONES.map(n =>
        `<label><input type="radio" name="icone" value="${n}" aria-label="${n}"><span>${icon(n)}</span></label>`).join('');

      const live = RD.mode === 'supabase';
      $('#demo-box').hidden = live;
      $('#login-instructions').hidden = !live;
      for (const campo of $$('[data-login-field]')) campo.hidden = !live;
      if (!live) $('#login-label').textContent = 'Abrir demonstração';
      $('#mode-badge').classList.toggle('is-live', live);
      $('#mode-text').textContent = live ? 'Conectado ao banco' : 'Modo demonstração';

      try {
        const user = await RD.auth.getUser();
        user ? await enterApp(user) : showLogin();
      } catch (e) {
        showLogin();
      }
      $('#loading').hidden = true;
    }

    function showLogin() {
      $('#app-view').hidden = true;
      $('#login-view').hidden = false;
      setTimeout(() => $(RD.mode === 'supabase' ? '#login-email' : '#login-submit').focus(), 50);
    }

    async function enterApp(user) {
      $('#login-view').hidden = true;
      $('#app-view').hidden = false;
      $('#user-email').textContent = user.email || '';
      await reloadAll();
    }

    $('#login-form').addEventListener('submit', async e => {
      e.preventDefault();
      const email = $('#login-email').value.trim();
      const pass = $('#login-pass').value;
      const err = $('#login-error');
      err.hidden = true;
      if (RD.mode === 'supabase' && (!email || !pass)) {
        err.textContent = 'Informe e-mail e senha.'; err.hidden = false; return;
      }
      const btn = $('#login-submit');
      const label = $('#login-label');
      const idle = label.textContent;
      btn.disabled = true;
      label.textContent = 'Entrando…';
      try {
        const user = await RD.auth.signIn(email, pass);
        await enterApp(user);
      } catch (ex) {
        err.textContent = /invalid/i.test(ex.message) ? 'E-mail ou senha incorretos.' : ex.message;
        err.hidden = false;
      } finally {
        btn.disabled = false;
        label.textContent = idle;
      }
    });

    $('#forgot-btn').addEventListener('click', async () => {
      const email = $('#login-email').value.trim();
      if (!email) { toast('Digite seu e-mail no campo acima primeiro.', 'error'); $('#login-email').focus(); return; }
      try { await RD.auth.resetPassword(email); toast('Enviamos um link de recuperação para o seu e-mail.'); }
      catch (ex) { toast(ex.message, 'error'); }
    });

    $('#logout-btn').addEventListener('click', async () => {
      await RD.auth.signOut();
      showLogin();
    });

    /* ================================================================
       NAVEGAÇÃO ENTRE VIEWS
       ================================================================ */
    $$('.side-nav [data-view]').forEach(btn => btn.addEventListener('click', () => {
      $$('.side-nav [data-view]').forEach(b => b.toggleAttribute('aria-current', b === btn));
      btn.setAttribute('aria-current', 'page');
      $('#view-eventos').hidden = btn.dataset.view !== 'eventos';
      $('#view-temas').hidden = btn.dataset.view !== 'temas';
      setSidebar(false);
    }));

    const setSidebar = open => {
      $('#sidebar').classList.toggle('is-open', open);
      $('#menu-btn').setAttribute('aria-expanded', open);
    };
    $('#menu-btn').addEventListener('click', () => setSidebar(!$('#sidebar').classList.contains('is-open')));

    async function reloadAll() {
      try {
        [state.eventos, state.temas] = await Promise.all([RD.eventos.list(), RD.temas.list()]);
      } catch (ex) {
        toast('Erro ao carregar dados: ' + ex.message, 'error');
      }
      renderEventos();
      renderTemas();
    }

    /* ================================================================
       LISTA DE MOMENTOS
       ================================================================ */
    function coverOf(ev) {
      return ev.capa_url || (ev.fotos && ev.fotos[0] && ev.fotos[0].url) || '';
    }

    function renderStats() {
      const ev = state.eventos;
      const fotos = ev.reduce((n, e) => n + (e.fotos ? e.fotos.length : 0), 0);
      const pub = ev.filter(e => e.publicado).length;
      const items = [
        { ic: 'images', v: ev.length, l: 'momentos', c: 'var(--navy)', s: 'var(--sky-soft)' },
        { ic: 'check-circle', v: pub, l: 'publicados', c: 'var(--teal)', s: 'var(--mint-soft)' },
        { ic: 'draft', v: ev.length - pub, l: 'rascunhos', c: '#b9832a', s: 'var(--gold-soft)' },
        { ic: 'image', v: fotos, l: 'fotos no total', c: 'var(--coral)', s: 'var(--rose-soft)' }
      ];
      $('#stats').innerHTML = items.map(i => `
        <div class="stat" style="--c:${i.c};--soft:${i.s}">
          <span class="ic">${icon(i.ic)}</span>
          <div><strong>${i.v}</strong><span>${i.l}</span></div>
        </div>`).join('');
      $('#count-eventos').textContent = ev.length;
    }

    function filteredEventos() {
      const { q, tipo, status } = state.filters;
      const term = q.toLowerCase();
      return state.eventos.filter(e => {
        if (tipo && e.tipo !== tipo) return false;
        if (status === 'pub' && !e.publicado) return false;
        if (status === 'draft' && e.publicado) return false;
        if (term) {
          const hay = [e.titulo, e.cidade, e.local, e.resumo, ...(e.temas_abordados || [])].join(' ').toLowerCase();
          if (!hay.includes(term)) return false;
        }
        return true;
      });
    }

    function eventCard(e) {
      const d = fmt(e.data);
      const cover = coverOf(e);
      const n = e.fotos ? e.fotos.length : 0;
      return `
        <article class="ev-card">
          <div class="ev-card__cover">
            ${cover ? `<img src="${esc(cover)}" alt="" loading="lazy" />` : `<div class="empty">${icon('image')}</div>`}
            ${e.data ? `<div class="date-badge"><strong>${esc(d.dia)}</strong><small>${esc(d.mes)}</small></div>` : ''}
            <span class="status-pill ${e.publicado ? 'is-pub' : ''}">${e.publicado ? 'Publicado' : 'Rascunho'}</span>
            ${e.destaque ? '<span class="star">Destaque</span>' : ''}
            <span class="photo-count">${icon('image')} ${n}</span>
          </div>
          <div class="ev-card__body">
            <span class="type-chip" data-tipo="${esc(e.tipo)}">${esc(RD.TIPOS[e.tipo] || e.tipo)}</span>
            <h3>${esc(e.titulo)}${e.data ? ` <span style="color:var(--muted);font-weight:600">· ${esc(d.curta)}</span>` : ''}</h3>
            ${e.cidade || e.local ? `<span class="ev-card__meta">${icon('pin')} ${esc([e.local, e.cidade].filter(Boolean).join(' · '))}</span>` : ''}
            ${e.resumo ? `<p>${esc(e.resumo)}</p>` : ''}
          </div>
          <div class="ev-card__actions">
            <button class="btn btn--ghost btn--sm" data-action="edit-event" data-id="${esc(e.id)}">${icon('edit')} Editar e fotos</button>
            <button class="icon-btn" data-action="toggle-pub" data-id="${esc(e.id)}" title="${e.publicado ? 'Despublicar' : 'Publicar'}" aria-label="${e.publicado ? 'Despublicar' : 'Publicar'} ${esc(e.titulo)}">${icon(e.publicado ? 'eye' : 'check-circle')}</button>
            <button class="icon-btn" data-action="delete-event-card" data-id="${esc(e.id)}" title="Excluir" aria-label="Excluir ${esc(e.titulo)}">${icon('trash')}</button>
          </div>
        </article>`;
    }

    function renderEventos() {
      renderStats();
      const list = filteredEventos();
      const box = $('#events-list');
      const hasFilter = state.filters.q || state.filters.tipo || state.filters.status;

      if (!state.eventos.length) {
        box.innerHTML = `
          <div class="empty-state">
            <div class="ic">${icon('images')}</div>
            <h3>Nenhum momento cadastrado ainda</h3>
            <p>Comece criando o primeiro álbum — por exemplo, “Currais Novos · 22/12”.</p>
            <button class="btn btn--primary" data-action="new-event" style="margin-top:1.2rem">${icon('plus')} Criar primeiro momento</button>
          </div>`;
        return;
      }
      if (!list.length) {
        box.innerHTML = `<div class="empty-state"><div class="ic">${icon('search')}</div><h3>Nada encontrado</h3><p>Tente outro termo ou limpe os filtros.</p></div>`;
        return;
      }

      // Agrupa por ano
      const groups = {};
      list.forEach(e => { const y = e.data ? e.data.slice(0, 4) : 'Sem data'; (groups[y] = groups[y] || []).push(e); });
      const years = Object.keys(groups).sort((a, b) => b.localeCompare(a));
      box.innerHTML = years.map((y, gi) => `
        <h2 class="group-title">${esc(y)} <span>${plural(groups[y].length, 'momento', 'momentos')}</span></h2>
        <div class="events-grid">
          ${gi === 0 && !hasFilter ? `<button class="new-card" data-action="new-event"><span class="ic">${icon('plus')}</span><strong>Novo momento</strong><span>Cidade, data, fotos e conteúdo</span></button>` : ''}
          ${groups[y].map(eventCard).join('')}
        </div>`).join('');
    }

    $('#ev-search').addEventListener('input', e => { state.filters.q = e.target.value.trim(); renderEventos(); });
    $('#ev-tipo').addEventListener('change', e => { state.filters.tipo = e.target.value; renderEventos(); });
    $('#ev-status').addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return;
      $$('#ev-status button').forEach(x => x.setAttribute('aria-pressed', x === b));
      state.filters.status = b.dataset.status; renderEventos();
    });

    /* ================================================================
       AÇÕES GLOBAIS (delegação)
       ================================================================ */
    document.addEventListener('click', async e => {
      const el = e.target.closest('[data-action]');
      if (!el) return;
      const id = el.dataset.id;
      const ev = id && state.eventos.find(x => String(x.id) === id);

      switch (el.dataset.action) {
        case 'new-event': openEditor(null); break;
        case 'edit-event': openEditor(ev); break;
        case 'close-editor': closeEditor(); break;
        case 'delete-event': deleteEvent(state.editing && state.editing.ev, true); break;
        case 'delete-event-card': deleteEvent(ev, false); break;
        case 'toggle-pub':
          try {
            await RD.eventos.save({ ...ev, publicado: !ev.publicado });
            ev.publicado = !ev.publicado;
            renderEventos();
            toast(ev.publicado ? 'Momento publicado no site.' : 'Momento movido para rascunhos.');
          } catch (ex) { toast(ex.message, 'error'); }
          break;
        case 'new-tema': openTema(null); break;
        case 'edit-tema': openTema(state.temas.find(t => String(t.id) === id)); break;
        case 'delete-tema': deleteTema(state.temas.find(t => String(t.id) === id)); break;
      }
    });

    async function deleteEvent(ev, fromEditor) {
      if (!ev) return;
      const n = (fromEditor ? state.editing.fotos : ev.fotos || []).length;
      const ok = await confirmDialog(`Excluir “${ev.titulo}”?`, `O momento e ${plural(n, 'foto', 'fotos')} serão removidos permanentemente.`);
      if (!ok) return;
      try {
        if (!fromEditor || state.editing.persisted) {
          await RD.eventos.remove({ ...ev, fotos: fromEditor ? state.editing.fotos : ev.fotos });
        }
        if (fromEditor) { state.editing.dirty = false; $('#editor').close(); }
        toast('Momento excluído.');
        await reloadAll();
      } catch (ex) { toast(ex.message, 'error'); }
    }

    /* ================================================================
       EDITOR DE MOMENTO
       ================================================================ */
    const editor = $('#editor');
    const form = $('#event-form');
    let tags = [];

    function openEditor(ev) {
      const isNew = !ev;
      const base = ev ? JSON.parse(JSON.stringify(ev)) : {
        id: RD.utils.uid(), titulo: '', data: new Date().toISOString().slice(0, 10), tipo: 'palestra',
        cidade: '', local: '', publico: '', resumo: '', conteudo: '', temas_abordados: [], capa_url: '',
        publicado: false, destaque: false, ordem: 0, fotos: []
      };
      state.editing = { ev: base, fotos: base.fotos || [], isNew, persisted: !isNew, dirty: false };

      form.titulo.value = base.titulo || '';
      form.data.value = base.data || '';
      form.tipo.value = base.tipo || 'palestra';
      form.cidade.value = base.cidade || '';
      form.local.value = base.local || '';
      form.publico.value = base.publico || '';
      form.resumo.value = base.resumo || '';
      form.conteudo.value = base.conteudo || '';
      form.publicado.checked = !!base.publicado;
      form.destaque.checked = !!base.destaque;
      tags = [...(base.temas_abordados || [])];

      $('#editor-title').textContent = isNew ? 'Novo momento' : `Editar: ${base.titulo}`;
      $('#editor-sub').textContent = isNew ? 'Preencha as informações e adicione as fotos' : 'Altere informações, fotos e publicação';
      $('#delete-event-btn').hidden = isNew;
      $('#tag-suggestions').innerHTML = [...new Set([
        ...state.temas.map(t => t.titulo),
        ...state.eventos.flatMap(e => e.temas_abordados || [])
      ])].map(t => `<option value="${esc(t)}">`).join('');

      renderTags(); renderPhotos(); updatePreview(); updateResumoCount(); setDirty(false);
      editor.showModal();
      editor.querySelector('.editor__body').scrollTop = 0;
      setTimeout(() => form.titulo.focus(), 50);
    }

    async function closeEditor() {
      if (state.editing && state.editing.dirty) {
        const ok = await confirmDialog('Sair sem salvar?', 'Existem alterações que ainda não foram salvas.', 'Sair sem salvar');
        if (!ok) return;
      }
      editor.close();
    }
    editor.addEventListener('cancel', e => { e.preventDefault(); closeEditor(); });
    editor.addEventListener('close', () => { state.editing = null; reloadAll(); });

    function setDirty(v) {
      if (state.editing) state.editing.dirty = v;
      const s = $('#save-state');
      s.classList.toggle('is-dirty', v);
      s.innerHTML = v ? icon('edit') + ' Alterações não salvas' : icon('check') + ' Tudo salvo';
    }
    form.addEventListener('input', e => {
      if (e.target.id === 'tag-field') return;
      setDirty(true); updatePreview();
      if (e.target.name === 'resumo') updateResumoCount();
    });
    form.addEventListener('change', () => { setDirty(true); updatePreview(); });
    function updateResumoCount() { $('#resumo-count').textContent = `${form.resumo.value.length}/180`; }

    function readForm() {
      const ed = state.editing;
      return {
        ...ed.ev,
        titulo: form.titulo.value.trim(),
        data: form.data.value || null,
        tipo: form.tipo.value,
        cidade: form.cidade.value.trim(),
        local: form.local.value.trim(),
        publico: form.publico.value.trim(),
        resumo: form.resumo.value.trim(),
        conteudo: form.conteudo.value.trim(),
        temas_abordados: tags.slice(),
        publicado: form.publicado.checked,
        destaque: form.destaque.checked,
        capa_url: ed.ev.capa_url || ''
      };
    }

    function validate() {
      if (!form.titulo.value.trim()) { toast('Informe o nome do momento (ex.: Currais Novos).', 'error'); form.titulo.focus(); return false; }
      if (!form.data.value) { toast('Informe a data do evento.', 'error'); form.data.focus(); return false; }
      return true;
    }

    async function persistEvent({ silent } = {}) {
      const ed = state.editing;
      const saved = await RD.eventos.save(readForm());
      ed.ev = { ...ed.ev, ...saved };
      ed.persisted = true; ed.isNew = false;
      // salva legendas e ordem das fotos
      await RD.fotos.updateMany(ed.fotos.map((f, i) => ({ ...f, ordem: i })));
      $('#delete-event-btn').hidden = false;
      $('#editor-title').textContent = `Editar: ${ed.ev.titulo}`;
      setDirty(false);
      if (!silent) toast('Momento salvo com sucesso.');
    }

    form.addEventListener('submit', async e => {
      e.preventDefault();
      if (!validate()) return;
      const btn = $('#save-event-btn');
      btn.disabled = true;
      try { await persistEvent(); }
      catch (ex) { toast('Não foi possível salvar: ' + ex.message, 'error'); }
      finally { btn.disabled = false; }
    });

    // Atalho Ctrl+S
    editor.addEventListener('keydown', e => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); form.requestSubmit(); }
    });

    function updatePreview() {
      const ev = readForm();
      const d = fmt(ev.data);
      const cover = ev.capa_url || (state.editing.fotos[0] && state.editing.fotos[0].url) || '';
      const img = $('#pv-img');
      img.hidden = !cover; if (cover) img.src = cover;
      $('#pv-tipo').textContent = RD.TIPOS[ev.tipo] || '';
      $('#pv-titulo').textContent = (ev.titulo || 'Nome do momento') + (ev.data ? ` · ${d.curta}` : '');
      $('#pv-meta').textContent = [ev.data ? d.longa : '', ev.cidade].filter(Boolean).join(' · ') || 'Data · Cidade';
    }

    /* ---------- Tags ---------- */
    function renderTags() {
      const box = $('#tag-input');
      $$('.tag-chip', box).forEach(c => c.remove());
      const field = $('#tag-field');
      tags.forEach((t, i) => field.insertAdjacentHTML('beforebegin',
        `<span class="tag-chip">${esc(t)}<button type="button" data-tag="${i}" aria-label="Remover ${esc(t)}">${icon('x')}</button></span>`));
    }
    function addTag(v) {
      v = v.trim().replace(/,$/, '').trim();
      if (v && !tags.some(t => t.toLowerCase() === v.toLowerCase())) { tags.push(v); renderTags(); setDirty(true); }
    }
    $('#tag-field').addEventListener('keydown', e => {
      if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); addTag(e.target.value); e.target.value = ''; }
      if (e.key === 'Backspace' && !e.target.value && tags.length) { tags.pop(); renderTags(); setDirty(true); }
    });
    $('#tag-field').addEventListener('change', e => { if (e.target.value) { addTag(e.target.value); e.target.value = ''; } });
    $('#tag-input').addEventListener('click', e => {
      const b = e.target.closest('[data-tag]');
      if (b) { tags.splice(+b.dataset.tag, 1); renderTags(); setDirty(true); }
      else $('#tag-field').focus();
    });

    /* ---------- Fotos ---------- */
    function renderPhotos(loadingCount = 0) {
      const ed = state.editing;
      const cover = ed.ev.capa_url || (ed.fotos[0] && ed.fotos[0].url);
      $('#photos-count').textContent = plural(ed.fotos.length, 'foto', 'fotos');
      $('#photos').innerHTML = ed.fotos.map((f, i) => {
        const isCover = f.url === cover;
        return `
          <div class="photo" draggable="true" data-index="${i}">
            <div class="photo__img">
              <img src="${esc(f.url)}" alt="${esc(f.legenda || 'Foto ' + (i + 1))}" loading="lazy" />
              ${isCover ? '<span class="cover-flag">Capa</span>' : ''}
              <span class="photo__order">${i + 1}</span>
              <div class="photo__tools">
                <div>
                  <button type="button" data-photo="left" aria-label="Mover foto ${i + 1} para a esquerda" ${i === 0 ? 'disabled' : ''}>${icon('left')}</button>
                  <button type="button" data-photo="right" aria-label="Mover foto ${i + 1} para a direita" ${i === ed.fotos.length - 1 ? 'disabled' : ''}>${icon('right')}</button>
                </div>
                <div>
                  <button type="button" data-photo="cover" aria-pressed="${isCover}" aria-label="Definir foto ${i + 1} como capa">${icon('star')}</button>
                  <button type="button" class="del" data-photo="delete" aria-label="Excluir foto ${i + 1}">${icon('trash')}</button>
                </div>
              </div>
            </div>
            <input type="text" value="${esc(f.legenda || '')}" placeholder="Legenda (opcional)" data-photo="caption" aria-label="Legenda da foto ${i + 1}" maxlength="140" />
          </div>`;
      }).join('') + Array.from({ length: loadingCount }, () =>
        `<div class="photo photo--loading"><div class="photo__img"><span class="spinner"></span></div><input disabled placeholder="Enviando…" /></div>`).join('');
      updatePreview();
    }

    async function handleFiles(fileList) {
      const files = [...fileList].filter(f => /^image\//.test(f.type));
      if (!files.length) { toast('Selecione arquivos de imagem.', 'error'); return; }
      if (!validate()) { toast('Preencha nome e data antes de enviar as fotos.', 'error'); return; }

      const ed = state.editing;
      const prog = $('#upload-progress'), bar = $('#upload-bar'), txt = $('#upload-text');
      prog.hidden = false;
      try {
        // garante que o evento exista no banco antes de vincular as fotos
        if (!ed.persisted) await persistEvent({ silent: true });

        let done = 0, failed = 0;
        for (const file of files) {
          txt.textContent = `Otimizando e enviando ${done + 1} de ${files.length}…`;
          bar.style.width = `${(done / files.length) * 100}%`;
          renderPhotos(files.length - done);
          try {
            const foto = await RD.fotos.upload(ed.ev.id, file, ed.fotos.length);
            ed.fotos.push(foto);
          } catch (ex) {
            failed++;
            toast(`${file.name}: ${ex.message}`, 'error');
            if (/espaço/i.test(ex.message)) break;
          }
          done++;
        }
        bar.style.width = '100%';
        renderPhotos();
        if (done - failed > 0) toast(`${plural(done - failed, 'foto enviada', 'fotos enviadas')} com sucesso.`);
      } catch (ex) {
        toast('Erro no envio: ' + ex.message, 'error');
        renderPhotos();
      } finally {
        setTimeout(() => { prog.hidden = true; bar.style.width = '0'; }, 800);
        $('#file-input').value = '';
      }
    }

    $('#file-input').addEventListener('change', e => handleFiles(e.target.files));
    const dz = $('#dropzone');
    ['dragenter', 'dragover'].forEach(t => dz.addEventListener(t, e => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); dz.classList.add('is-over'); } }));
    ['dragleave', 'drop'].forEach(t => dz.addEventListener(t, () => dz.classList.remove('is-over')));
    dz.addEventListener('drop', e => { if (e.dataTransfer.files.length) { e.preventDefault(); handleFiles(e.dataTransfer.files); } });

    function movePhoto(from, to) {
      const f = state.editing.fotos;
      if (to < 0 || to >= f.length || from === to) return;
      f.splice(to, 0, f.splice(from, 1)[0]);
      setDirty(true); renderPhotos();
    }

    $('#photos').addEventListener('click', async e => {
      const b = e.target.closest('button[data-photo]'); if (!b) return;
      const i = +b.closest('.photo').dataset.index;
      const ed = state.editing;
      const foto = ed.fotos[i];
      switch (b.dataset.photo) {
        case 'left': movePhoto(i, i - 1); break;
        case 'right': movePhoto(i, i + 1); break;
        case 'cover': ed.ev.capa_url = foto.url; setDirty(true); renderPhotos(); toast('Capa definida — lembre de salvar.'); break;
        case 'delete': {
          const ok = await confirmDialog('Excluir esta foto?', 'A foto será removida do momento permanentemente.');
          if (!ok) return;
          try {
            await RD.fotos.remove(foto);
            ed.fotos.splice(i, 1);
            if (ed.ev.capa_url === foto.url) { ed.ev.capa_url = ''; setDirty(true); }
            renderPhotos(); toast('Foto excluída.');
          } catch (ex) { toast(ex.message, 'error'); }
        }
      }
    });
    $('#photos').addEventListener('input', e => {
      if (e.target.dataset.photo !== 'caption') return;
      const i = +e.target.closest('.photo').dataset.index;
      state.editing.fotos[i].legenda = e.target.value;
      setDirty(true);
    });

    // Arrastar para reordenar
    let dragFrom = null;
    const photos = $('#photos');
    photos.addEventListener('dragstart', e => {
      const p = e.target.closest('.photo[draggable]'); if (!p) return;
      dragFrom = +p.dataset.index; p.classList.add('is-dragging');
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('text/plain', String(dragFrom));
    });
    photos.addEventListener('dragover', e => {
      if (dragFrom === null) return;
      const p = e.target.closest('.photo'); if (!p) return;
      e.preventDefault();
      $$('.photo.is-over', photos).forEach(x => x !== p && x.classList.remove('is-over'));
      p.classList.add('is-over');
    });
    photos.addEventListener('drop', e => {
      if (dragFrom === null) return;
      const p = e.target.closest('.photo'); if (!p) return;
      e.preventDefault();
      movePhoto(dragFrom, +p.dataset.index);
    });
    photos.addEventListener('dragend', () => { dragFrom = null; $$('.photo', photos).forEach(x => x.classList.remove('is-dragging', 'is-over')); });

    /* ================================================================
       TEMAS
       ================================================================ */
    function renderTemas() {
      $('#count-temas').textContent = state.temas.length;
      const body = $('#temas-body');
      if (!state.temas.length) {
        body.innerHTML = `<tr><td colspan="6"><div class="empty-state"><div class="ic">${icon('mic')}</div><h3>Nenhum tema cadastrado</h3><p>Adicione os temas de palestras que aparecem no site.</p></div></td></tr>`;
        return;
      }
      body.innerHTML = state.temas.map(t => `
        <tr>
          <td><span class="t-icon">${icon(t.icone || 'mic')}</span></td>
          <td><div class="title">${esc(t.titulo)}</div><div class="sub">${esc(t.publico || '')}</div></td>
          <td><span class="type-chip" data-tipo="${esc(t.categoria)}">${esc(RD.CATEGORIAS_TEMA[t.categoria] || t.categoria)}</span></td>
          <td class="sub">${esc(t.duracao || '—')}</td>
          <td>
            <span class="pill ${t.publicado ? 'pill--on' : 'pill--off'}">${t.publicado ? 'Publicado' : 'Oculto'}</span>
            ${t.destaque ? '<span class="pill pill--gold">Destaque</span>' : ''}
          </td>
          <td><div class="row-actions">
            <button class="icon-btn" data-action="edit-tema" data-id="${esc(t.id)}" aria-label="Editar ${esc(t.titulo)}">${icon('edit')}</button>
            <button class="icon-btn" data-action="delete-tema" data-id="${esc(t.id)}" aria-label="Excluir ${esc(t.titulo)}">${icon('trash')}</button>
          </div></td>
        </tr>`).join('');
    }

    const temaDialog = $('#tema-dialog'), temaForm = $('#tema-form');
    function openTema(t) {
      state.temaEditing = t || null;
      $('#tema-dialog-title').textContent = t ? 'Editar tema' : 'Novo tema';
      temaForm.titulo.value = t ? t.titulo : '';
      temaForm.resumo.value = t ? t.resumo || '' : '';
      temaForm.categoria.value = t ? t.categoria : 'palestra';
      temaForm.publico.value = t ? t.publico || '' : '';
      temaForm.duracao.value = t ? t.duracao || '' : '';
      temaForm.formato.value = t ? t.formato || '' : '';
      temaForm.publicado.checked = t ? !!t.publicado : true;
      temaForm.destaque.checked = t ? !!t.destaque : false;
      const ic = (t && t.icone) || 'mic';
      $$('input[name="icone"]', temaForm).forEach(r => r.checked = r.value === ic);
      temaDialog.showModal();
      temaForm.titulo.focus();
    }
    $$('[data-close]', temaDialog).forEach(b => b.addEventListener('click', () => temaDialog.close()));
    temaForm.addEventListener('submit', async e => {
      e.preventDefault();
      if (!temaForm.titulo.value.trim()) { toast('Informe o título do tema.', 'error'); temaForm.titulo.focus(); return; }
      const t = state.temaEditing;
      const row = {
        ...(t || {}),
        titulo: temaForm.titulo.value.trim(),
        resumo: temaForm.resumo.value.trim(),
        categoria: temaForm.categoria.value,
        publico: temaForm.publico.value.trim(),
        duracao: temaForm.duracao.value.trim(),
        formato: temaForm.formato.value.trim(),
        icone: (temaForm.querySelector('input[name="icone"]:checked') || {}).value || 'mic',
        publicado: temaForm.publicado.checked,
        destaque: temaForm.destaque.checked,
        ordem: t ? t.ordem : state.temas.length + 1
      };
      try {
        await RD.temas.save(row);
        temaDialog.close();
        state.temas = await RD.temas.list();
        renderTemas();
        toast('Tema salvo.');
      } catch (ex) { toast(ex.message, 'error'); }
    });

    async function deleteTema(t) {
      if (!t) return;
      const ok = await confirmDialog(`Excluir o tema?`, `“${t.titulo}” deixará de aparecer no site.`);
      if (!ok) return;
      try { await RD.temas.remove(t); state.temas = await RD.temas.list(); renderTemas(); toast('Tema excluído.'); }
      catch (ex) { toast(ex.message, 'error'); }
    }

    // Aviso ao fechar a aba com alterações pendentes
    addEventListener('beforeunload', e => { if (state.editing && state.editing.dirty) { e.preventDefault(); e.returnValue = ''; } });

    boot();
  })();
