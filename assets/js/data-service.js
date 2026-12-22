/**
 * RD Data Service — camada única de dados do site e do painel admin.
 *
 * - Se SITE_CONFIG tiver Supabase configurado (e a lib supabase-js carregada), usa o banco.
 * - Caso contrário, usa o MODO DEMONSTRAÇÃO (localStorage), com a mesma API.
 *
 * API pública: window.RD
 *   RD.mode                         'supabase' | 'local'
 *   RD.auth.signIn(email, senha) / signOut() / getUser() / resetPassword(email)
 *   RD.eventos.list({ publicados }) -> [{...evento, fotos: [...] }]
 *   RD.eventos.save(evento)          -> evento salvo
 *   RD.eventos.remove(evento)
 *   RD.fotos.upload(eventoId, file, ordem) -> foto
 *   RD.fotos.updateMany(fotos)
 *   RD.fotos.remove(foto)
 *   RD.temas.list({ publicados }) / save(tema) / remove(tema)
 */
(function () {
  'use strict';

  const CFG = window.SITE_CONFIG || {};

  /* ------------------------------------------------------------------ */
  /* Constantes compartilhadas                                          */
  /* ------------------------------------------------------------------ */
  const TIPOS = {
    palestra: 'Palestra',
    formacao: 'Formação',
    workshop: 'Workshop',
    evento: 'Evento',
    outro: 'Outro'
  };
  const CATEGORIAS_TEMA = {
    palestra: 'Palestra',
    workshop: 'Workshop',
    formacao: 'Formação'
  };
  const ICONES = ['mic', 'chat', 'scale', 'puzzle', 'hand', 'layers', 'users', 'eye', 'compass', 'target', 'brain', 'book', 'grad'];
  const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

  /* ------------------------------------------------------------------ */
  /* Utilitários                                                        */
  /* ------------------------------------------------------------------ */
  function uid() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    const b = crypto.getRandomValues(new Uint8Array(16));
    b[6] = (b[6] & 0x0f) | 0x40;
    b[8] = (b[8] & 0x3f) | 0x80;
    const h = [...b].map(x => x.toString(16).padStart(2, '0')).join('');
    return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
  }

  /** '2026-12-22' -> { dia:'22', mes:'dez', ano:'2026', curta:'22/12', longa:'22 dez 2026' } */
  function formatDate(iso) {
    if (!iso) return { dia: '', mes: '', ano: '', curta: '', longa: '' };
    const [y, m, d] = String(iso).slice(0, 10).split('-');
    return {
      dia: d, mes: MESES[+m - 1] || '', ano: y,
      curta: `${d}/${m}`,
      longa: `${+d} ${MESES[+m - 1] || ''} ${y}`
    };
  }

  function sortEventos(list) {
    return list.sort((a, b) =>
      (b.data || '').localeCompare(a.data || '') || (a.ordem || 0) - (b.ordem || 0));
  }
  function sortFotos(list) {
    return (list || []).sort((a, b) => (a.ordem || 0) - (b.ordem || 0));
  }

  function loadImage(file) {
    if ('createImageBitmap' in window) {
      return createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => loadViaImg(file));
    }
    return loadViaImg(file);
  }
  function loadViaImg(file) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Não foi possível ler a imagem.')); };
      img.src = url;
    });
  }

  /** Redimensiona e comprime a imagem no navegador (WebP, com fallback JPEG). */
  async function compressImage(file, maxPx, quality) {
    if (!file || !/^image\//.test(file.type)) throw new Error(`"${file && file.name}" não é uma imagem.`);
    const src = await loadImage(file);
    const ratio = Math.min(1, maxPx / Math.max(src.width, src.height));
    const w = Math.round(src.width * ratio);
    const h = Math.round(src.height * ratio);
    const canvas = document.createElement('canvas');
    canvas.width = w; canvas.height = h;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(src, 0, 0, w, h);
    let blob = await new Promise(r => canvas.toBlob(r, 'image/webp', quality));
    if (!blob || blob.type !== 'image/webp') {
      ctx.globalCompositeOperation = 'destination-over';
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, w, h);
      blob = await new Promise(r => canvas.toBlob(r, 'image/jpeg', quality));
    }
    if (!blob || !['image/webp', 'image/jpeg'].includes(blob.type)) throw new Error('Não foi possível compactar a foto.');
    src.close?.();
    const ext = blob.type === 'image/webp' ? 'webp' : 'jpg';
    return { blob, type: blob.type, ext, width: w, height: h };
  }

  function blobToDataURL(blob) {
    return new Promise((resolve, reject) => {
      const fr = new FileReader();
      fr.onload = () => resolve(fr.result);
      fr.onerror = reject;
      fr.readAsDataURL(blob);
    });
  }

  const pick = (obj, keys) => keys.reduce((o, k) => { if (obj[k] !== undefined) o[k] = obj[k]; return o; }, {});
  const EVENTO_FIELDS = ['id', 'titulo', 'data', 'tipo', 'cidade', 'local', 'publico', 'resumo', 'conteudo',
    'temas_abordados', 'capa_url', 'publicado', 'destaque', 'ordem'];
  const FOTO_FIELDS = ['id', 'evento_id', 'url', 'storage_path', 'legenda', 'largura', 'altura', 'ordem'];
  const TEMA_FIELDS = ['id', 'categoria', 'titulo', 'resumo', 'publico', 'duracao', 'formato', 'icone',
    'destaque', 'publicado', 'ordem'];

  /* ------------------------------------------------------------------ */
  /* Dados iniciais do modo demonstração                                */
  /* ------------------------------------------------------------------ */
  const SEED_EVENTO_ID = '00000000-0000-4000-8000-000000000001';
  const SEED = {
    eventos: [
      {
        id: SEED_EVENTO_ID,
        titulo: 'Currais Novos',
        data: '2026-12-22',
        tipo: 'palestra',
        cidade: 'Currais Novos/RN',
        local: 'Auditório da Secretaria Municipal de Educação',
        publico: 'Professores, coordenadores e equipe do AEE',
        resumo: 'Palestra sobre Comunicação Alternativa e o papel da escola na inclusão de estudantes com deficiência.',
        conteudo: 'Exemplo de evento — edite ou exclua pelo painel administrativo.\n\n• O que é Comunicação Alternativa e Aumentativa (CAA)\n• Recursos de baixo custo para a sala de aula\n• O trabalho colaborativo entre professor da sala comum e AEE\n• Relatos de experiências da rede municipal',
        temas_abordados: ['Comunicação Alternativa', 'Tecnologia Assistiva', 'Ensino colaborativo'],
        capa_url: '',
        publicado: true,
        destaque: true,
        ordem: 0
      }
    ],
    fotos: [
      { id: '00000000-0000-4000-8000-000000000011', evento_id: SEED_EVENTO_ID, url: 'assets/images/rubia-hero.webp', storage_path: null, legenda: 'Rúbia Dantas durante a palestra', ordem: 0 },
      { id: '00000000-0000-4000-8000-000000000012', evento_id: SEED_EVENTO_ID, url: 'assets/images/rubia-sub-hero.webp', storage_path: null, legenda: 'Momento com os participantes', ordem: 1 }
    ],
    temas: [
      { categoria: 'palestra', icone: 'chat', destaque: true, titulo: 'Comunicação Alternativa na escola: dar voz para incluir', resumo: 'Como a CAA amplia a participação de estudantes com necessidades complexas de comunicação e o papel de cada profissional nesse processo.', publico: 'Professores e gestores', duracao: '1h30 – 2h', formato: 'Presencial ou on-line' },
      { categoria: 'palestra', icone: 'scale', titulo: 'Políticas públicas de educação especial: da lei à sala de aula', resumo: 'Caminhos para transformar diretrizes em acesso, participação e aprendizagem nas redes municipais e estaduais.', publico: 'Secretarias e equipes técnicas', duracao: '2h', formato: 'Presencial ou on-line' },
      { categoria: 'palestra', icone: 'puzzle', titulo: 'Autismo (TEA) e inclusão: escuta, estratégias e pertencimento', resumo: 'Reflexões e práticas para acolher estudantes com TEA, envolvendo escola, família e rede de apoio.', publico: 'Educadores e famílias', duracao: '1h30', formato: 'Presencial ou on-line' },
      { categoria: 'workshop', icone: 'hand', titulo: 'Tecnologia Assistiva na prática: recursos de baixo e alto custo', resumo: 'Oficina mão na massa para conhecer, adaptar e criar recursos que promovem autonomia e participação.', publico: 'Professores do AEE e da sala comum', duracao: '4h', formato: 'Presencial' },
      { categoria: 'workshop', icone: 'layers', titulo: 'Desenho Universal para Aprendizagem (DUA) no planejamento', resumo: 'Como planejar aulas acessíveis desde o início, beneficiando todos os estudantes da turma.', publico: 'Coordenadores e professores', duracao: '3h – 4h', formato: 'Presencial ou on-line' },
      { categoria: 'formacao', icone: 'users', destaque: true, titulo: 'Formação colaborativa em Educação Especial', resumo: 'Percurso formativo que conecta fundamentos, recursos e os desafios vividos no cotidiano escolar, em parceria entre educação e saúde.', publico: 'Redes de ensino', duracao: '20h – 40h', formato: 'Módulos presenciais e on-line' },
      { categoria: 'formacao', icone: 'eye', titulo: 'Acessibilidade comunicacional e audiodescrição', resumo: 'Introdução à audiodescrição, legendagem e acessibilidade em materiais e eventos escolares.', publico: 'Profissionais da educação', duracao: '8h – 12h', formato: 'Presencial ou on-line' },
      { categoria: 'formacao', icone: 'compass', titulo: 'Formação para redes e secretarias de educação', resumo: 'Formação para planejar e implementar ações de educação especial inclusiva em redes, secretarias e instituições.', publico: 'Gestores públicos', duracao: 'Sob demanda', formato: 'Acompanhamento contínuo' },
      { categoria: 'formacao', icone: 'target', titulo: 'Mentoria para equipes técnicas', resumo: 'Acompanhamento de equipes de secretarias para diagnóstico, planejamento e fortalecimento de políticas inclusivas.', publico: 'Equipes técnicas', duracao: 'Encontros mensais', formato: 'Híbrido' }
    ].map((t, i) => ({ id: `00000000-0000-4000-8000-1000000000${String(i + 1).padStart(2, '0')}`, publicado: true, destaque: false, ordem: i + 1, ...t }))
  };

  /* ------------------------------------------------------------------ */
  /* Adaptador LOCAL (modo demonstração)                                */
  /* ------------------------------------------------------------------ */
  function createLocalAdapter() {
    const KEY = 'rd-db-v1';
    const SESSION = 'rd-demo-session';
    const webp = url => typeof url === 'string'
      ? url.replace(/^(assets\/images\/rubia-(?:sub-)?hero)\.png$/, '$1.webp')
      : url;

    function load() {
      try {
        const d = JSON.parse(localStorage.getItem(KEY));
        if (d && Array.isArray(d.eventos)) {
          for (const evento of d.eventos) {
            evento.capa_url = webp(evento.capa_url);
            if (evento.tipo === 'assessoria') evento.tipo = 'formacao';
          }
          for (const foto of d.fotos) foto.url = webp(foto.url);
          for (const tema of d.temas) {
            if (tema.categoria === 'assessoria') tema.categoria = 'formacao';
            if (tema.titulo === 'Assessoria para redes e secretarias de educação') {
              tema.titulo = 'Formação para redes e secretarias de educação';
              tema.resumo = 'Formação para planejar e implementar ações de educação especial inclusiva em redes, secretarias e instituições.';
            }
          }
          return d;
        }
      } catch (e) { /* ignora */ }
      const fresh = JSON.parse(JSON.stringify(SEED));
      persist(fresh);
      return fresh;
    }
    function persist(db) {
      try {
        localStorage.setItem(KEY, JSON.stringify(db));
      } catch (e) {
        throw new Error('O espaço do modo demonstração acabou (limite do navegador). Conecte o Supabase para armazenar fotos sem limite.');
      }
    }
    const now = () => new Date().toISOString();

    return {
      auth: {
        async signIn() { sessionStorage.setItem(SESSION, '1'); return { email: 'demonstracao@local' }; },
        async signOut() { sessionStorage.removeItem(SESSION); },
        async getUser() { return sessionStorage.getItem(SESSION) ? { email: 'demonstracao@local' } : null; },
        async resetPassword() { throw new Error('Recuperação de senha disponível apenas com o Supabase conectado.'); }
      },

      eventos: {
        async list({ publicados } = {}) {
          const db = load();
          let list = db.eventos.map(e => ({ ...e, fotos: sortFotos(db.fotos.filter(f => f.evento_id === e.id)) }));
          if (publicados) list = list.filter(e => e.publicado);
          return sortEventos(list);
        },
        async save(ev) {
          const db = load();
          const row = pick(ev, EVENTO_FIELDS);
          row.id = row.id || uid();
          const i = db.eventos.findIndex(e => e.id === row.id);
          if (i >= 0) db.eventos[i] = { ...db.eventos[i], ...row, updated_at: now() };
          else db.eventos.push({ ...row, created_at: now(), updated_at: now() });
          persist(db);
          return db.eventos.find(e => e.id === row.id);
        },
        async remove(ev) {
          const db = load();
          db.eventos = db.eventos.filter(e => e.id !== ev.id);
          db.fotos = db.fotos.filter(f => f.evento_id !== ev.id);
          persist(db);
        }
      },

      fotos: {
        async upload(eventoId, file, ordem = 0) {
          // No modo demo as fotos são menores para caber no armazenamento do navegador
          const img = await compressImage(file, 1280, 0.72);
          const url = await blobToDataURL(img.blob);
          const db = load();
          const foto = { id: uid(), evento_id: eventoId, url, storage_path: null, legenda: '', largura: img.width, altura: img.height, ordem, created_at: now() };
          db.fotos.push(foto);
          persist(db);
          return foto;
        },
        async updateMany(fotos) {
          const db = load();
          fotos.forEach(f => {
            const i = db.fotos.findIndex(x => x.id === f.id);
            if (i >= 0) db.fotos[i] = { ...db.fotos[i], ...pick(f, ['legenda', 'ordem']) };
          });
          persist(db);
        },
        async remove(foto) {
          const db = load();
          db.fotos = db.fotos.filter(f => f.id !== foto.id);
          persist(db);
        }
      },

      temas: {
        async list({ publicados } = {}) {
          let list = load().temas.slice();
          if (publicados) list = list.filter(t => t.publicado);
          return list.sort((a, b) => (a.ordem || 0) - (b.ordem || 0));
        },
        async save(tema) {
          const db = load();
          const row = pick(tema, TEMA_FIELDS);
          row.id = row.id || uid();
          const i = db.temas.findIndex(t => t.id === row.id);
          if (i >= 0) db.temas[i] = { ...db.temas[i], ...row };
          else db.temas.push(row);
          persist(db);
          return row;
        },
        async remove(tema) {
          const db = load();
          db.temas = db.temas.filter(t => t.id !== tema.id);
          persist(db);
        }
      },

      resetDemo() { localStorage.removeItem(KEY); }
    };
  }

  /* ------------------------------------------------------------------ */
  /* Adaptador SUPABASE                                                 */
  /* ------------------------------------------------------------------ */
  function createSupabaseAdapter(client) {
    const BUCKET = CFG.storageBucket || 'momentos';
    const T = Object.assign({ eventos: 'eventos', fotos: 'evento_fotos', temas: 'temas' }, CFG.tables || {});
    const check = ({ data, error }) => { if (error) throw new Error(error.message); return data; };
    async function isAdmin() {
      if (!CFG.adminCheckRpc) return true;
      const { data, error } = await client.rpc(CFG.adminCheckRpc);
      return !error && !!data;
    }

    return {
      auth: {
        async signIn(email, password) {
          const data = check(await client.auth.signInWithPassword({ email, password }));
          if (!(await isAdmin())) {
            await client.auth.signOut();
            throw new Error('Este usuário não tem permissão de administrador.');
          }
          return data.user;
        },
        async signOut() { await client.auth.signOut(); },
        async getUser() {
          const { data } = await client.auth.getSession();
          if (!data.session) return null;
          return (await isAdmin()) ? data.session.user : null;
        },
        async resetPassword(email) {
          const redirectTo = location.href.split('#')[0];
          check(await client.auth.resetPasswordForEmail(email, { redirectTo }));
        }
      },

      eventos: {
        async list({ publicados } = {}) {
          let q = client.from(T.eventos).select(`*, fotos:${T.fotos}(*)`).order('data', { ascending: false, nullsFirst: false });
          if (publicados) q = q.eq('publicado', true);
          const data = check(await q);
          return sortEventos(data.map(e => ({ ...e, fotos: sortFotos(e.fotos) })));
        },
        async save(ev) {
          const row = pick(ev, EVENTO_FIELDS);
          row.id = row.id || uid();
          return check(await client.from(T.eventos).upsert(row).select().single());
        },
        async remove(ev) {
          const paths = (ev.fotos || []).map(f => f.storage_path).filter(Boolean);
          if (paths.length) await client.storage.from(BUCKET).remove(paths);
          check(await client.from(T.eventos).delete().eq('id', ev.id));
        }
      },

      fotos: {
        async upload(eventoId, file, ordem = 0) {
          const img = await compressImage(file, CFG.fotoMaxPx || 1920, CFG.fotoQualidade || 0.82);
          const path = `${eventoId}/${uid()}.${img.ext}`;
          check(await client.storage.from(BUCKET).upload(path, img.blob, {
            contentType: img.type, cacheControl: '31536000', upsert: false
          }));
          const url = client.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
          const row = { evento_id: eventoId, url, storage_path: path, legenda: '', largura: img.width, altura: img.height, ordem };
          return check(await client.from(T.fotos).insert(row).select().single());
        },
        async updateMany(fotos) {
          if (!fotos.length) return;
          const rows = fotos.map(f => pick(f, FOTO_FIELDS));
          check(await client.from(T.fotos).upsert(rows));
        },
        async remove(foto) {
          if (foto.storage_path) await client.storage.from(BUCKET).remove([foto.storage_path]);
          check(await client.from(T.fotos).delete().eq('id', foto.id));
        }
      },

      temas: {
        async list({ publicados } = {}) {
          let q = client.from(T.temas).select('*').order('ordem', { ascending: true });
          if (publicados) q = q.eq('publicado', true);
          return check(await q);
        },
        async save(tema) {
          const row = pick(tema, TEMA_FIELDS);
          row.id = row.id || uid();
          return check(await client.from(T.temas).upsert(row).select().single());
        },
        async remove(tema) {
          check(await client.from(T.temas).delete().eq('id', tema.id));
        }
      }
    };
  }

  /* ------------------------------------------------------------------ */
  /* Inicialização                                                      */
  /* ------------------------------------------------------------------ */
  let adapter;
  let mode = 'local';
  if (CFG.supabaseUrl && CFG.supabaseAnonKey && window.supabase && window.supabase.createClient) {
    const client = window.supabase.createClient(CFG.supabaseUrl, CFG.supabaseAnonKey);
    adapter = createSupabaseAdapter(client);
    mode = 'supabase';
  } else {
    if (CFG.supabaseUrl) console.warn('[RD] Supabase configurado, mas a biblioteca supabase-js não foi carregada. Usando modo demonstração.');
    adapter = createLocalAdapter();
  }

  window.RD = {
    mode,
    TIPOS,
    CATEGORIAS_TEMA,
    ICONES,
    auth: adapter.auth,
    eventos: adapter.eventos,
    fotos: adapter.fotos,
    temas: adapter.temas,
    resetDemo: adapter.resetDemo || null,
    utils: { uid, formatDate, compressImage }
  };
})();
