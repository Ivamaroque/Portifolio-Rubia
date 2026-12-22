import { SUPABASE_URL, SUPABASE_PUBLIC_KEY } from './portfolio-api.js';

export function criarAdmin(utils) {
  if (!window.supabase?.createClient) return null;
  const client = window.supabase.createClient(SUPABASE_URL, SUPABASE_PUBLIC_KEY);
  const bucket = client.storage.from('momentos');
  const check = ({ data, error }) => {
    if (error) throw error;
    return data;
  };
  const redirect = recuperar => {
    const url = new URL(location.pathname, location.origin);
    if (recuperar) url.searchParams.set('recuperar', '1');
    return url.href;
  };
  const confereAdmin = async () => check(await client.rpc('portfolio_eh_admin')) === true;
  async function carregarFotos(fotos) {
    if (!fotos.length) return [];
    const assinadas = check(await bucket.createSignedUrls(fotos.map(foto => foto.storage_path), 3600));
    const urls = new Map(assinadas.map(arquivo => [arquivo.path, arquivo.signedUrl]));
    return fotos.map(foto => ({ ...foto, url: urls.get(foto.storage_path) || '' }));
  }
  const carregarMomento = (momento, fotos) => ({
    ...momento,
    tipo: momento.tipo || 'outro',
    resumo: momento.descricao,
    capa_url: momento.imagem_url,
    fotos
  });

  return {
    ...utils,
    auth: {
      async signIn(email, password) {
        const { user } = check(await client.auth.signInWithPassword({ email, password }));
        if (await confereAdmin()) return user;
        await this.signOut();
        throw new Error('Esta conta não tem acesso ao painel.');
      },
      async signOut() { check(await client.auth.signOut({ scope: 'local' })); },
      async getUser() {
        const { session } = check(await client.auth.getSession());
        if (!session) return null;
        const { user } = check(await client.auth.getUser());
        return await confereAdmin() ? user : null;
      },
      async activate(email, password) {
        check(await client.auth.signUp({ email, password, options: { emailRedirectTo: redirect(false) } }));
      },
      async resetPassword(email) {
        check(await client.auth.resetPasswordForEmail(email, { redirectTo: redirect(true) }));
      },
      async updatePassword(password) {
        if (!await confereAdmin()) throw new Error('O link de recuperação é inválido ou expirou.');
        check(await client.auth.updateUser({ password }));
      }
    },
    eventos: {
      async list() {
        const rows = check(await client.from('momentos')
          .select('*, fotos:evento_fotos!evento_fotos_evento_id_fkey(*)')
          .order('data', { ascending: false, nullsFirst: false }).order('ordem'));
        const fotos = await carregarFotos(rows.flatMap(row => row.fotos));
        return rows.map(row => carregarMomento(row, fotos.filter(foto => foto.evento_id === row.id)
          .sort((a, b) => a.ordem - b.ordem)));
      },
      async save(evento, fotos = []) {
        const {
          id, titulo, data, tipo, cidade, local, publico, resumo, conteudo, temas_abordados,
          capa_foto_id, publicado, destaque, ordem, layout
        } = evento;
        const row = {
          id, slug: evento.slug || id, titulo, data, tipo, cidade, local, publico,
          descricao: resumo || '', conteudo, temas_abordados, capa_foto_id: capa_foto_id || null,
          publicado, destaque, ordem, layout, imagem_url: evento.imagem_url || '',
          categoria: evento.categoria === 'Perfil' && tipo === 'outro' ? 'Perfil' : utils.TIPOS[tipo]
        };
        const saved = check(await client.rpc('portfolio_salvar_momento', {
          p_momento: row,
          p_fotos: fotos.map(({ id, ordem, legenda }) => ({ id, ordem, legenda }))
        }));
        return carregarMomento(saved, evento.fotos);
      },
      async remove(evento) {
        check(await client.from('momentos').delete().eq('id', evento.id).select('id').single());
        const paths = evento.fotos.map(foto => foto.storage_path);
        return !paths.length || !(await bucket.remove(paths)).error;
      }
    },
    fotos: {
      async upload(eventoId, file, ordem) {
        const img = await utils.utils.compressImage(file, 1920, 0.82);
        const id = utils.utils.uid();
        const path = `${eventoId}/${id}.${img.ext}`;
        check(await bucket.upload(path, img.blob, { contentType: img.type, cacheControl: '3600' }));
        let foto;
        try {
          foto = check(await client.from('evento_fotos').insert({
            id, evento_id: eventoId, storage_path: path, largura: img.width, altura: img.height, ordem
          }).select().single());
        } catch (erro) {
          await bucket.remove([path]);
          throw erro;
        }
        // Use the bytes already available for the freshly uploaded preview.
        return { ...foto, url: URL.createObjectURL(img.blob) };
      },
      async remove(foto) {
        check(await client.from('evento_fotos').delete().eq('id', foto.id).select('id').single());
        return !(await bucket.remove([foto.storage_path])).error;
      }
    },
    temas: {
      async list() { return check(await client.from('temas').select('*').order('ordem').order('slug')); },
      async save(tema) {
        const id = tema.id || utils.utils.uid();
        return check(await client.rpc('portfolio_salvar_tema', { p_tema: { ...tema, id, slug: tema.slug || id } }));
      },
      async remove(tema) {
        check(await client.from('temas').delete().eq('id', tema.id).select('id').single());
      }
    },
    eixos: {
      async list() { return check(await client.from('portfolio_eixos').select('*').order('ordem')); },
      async save(chave, dados) {
        check(await client.from('portfolio_eixos').update(dados).eq('chave', chave).select('chave').single());
      }
    },
    conteudo: {
      async secoes() { return check(await client.from('portfolio_secoes').select('*').order('ordem')); },
      async campos(secao) {
        return check(await client.from('portfolio_campos').select('*').eq('secao', secao).order('ordem'));
      },
      async salvarCampo(chave, valor) {
        check(await client.from('portfolio_campos').update({ valor }).eq('chave', chave).select('chave').single());
      },
      async publicar(secao, publicado) {
        check(await client.from('portfolio_secoes').update({ publicado }).eq('chave', secao).select('chave').single());
      }
    }
  };
}
