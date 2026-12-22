/**
 * Configuração global — compartilhada entre o site (modelo.html) e o painel (admin.html).
 *
 * Sem supabaseUrl/supabaseAnonKey o projeto roda em MODO DEMONSTRAÇÃO:
 * os dados ficam salvos apenas no navegador (localStorage).
 *
 * Para ativar o banco:
 *  1. Preencha supabaseUrl e supabaseAnonKey (Project Settings > API)
 *  2. Ajuste os nomes de tabelas/bucket abaixo para os do seu projeto
 *  3. Descomente o <script> do supabase-js no modelo.html e no admin.html
 */
window.SITE_CONFIG = {
  supabaseUrl: '',          // ex.: 'https://abcdxyz.supabase.co'
  supabaseAnonKey: '',      // chave pública (anon) — pode ficar no front-end
  storageBucket: 'momentos',

  // Nomes das tabelas no seu banco (ajuste se forem diferentes)
  tables: {
    eventos: 'eventos',       // álbuns: "Currais Novos — 22/12"
    fotos:   'evento_fotos',  // fotos de cada evento (FK: evento_id)
    temas:   'temas'          // temas de palestras
  },

  // Função RPC opcional que retorna true se o usuário logado é admin ('' = não verificar)
  adminCheckRpc: '',

  whatsapp: '5584987700764',
  siteUrl: 'modelo.html',
  adminUrl: 'admin.html',

  // Qualidade das fotos enviadas (redimensionadas no navegador antes do upload)
  fotoMaxPx: 1920,
  fotoQualidade: 0.82
};
