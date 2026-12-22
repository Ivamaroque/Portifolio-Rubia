/**
 * Configuração global — compartilhada entre o site (modelo.html) e o painel (admin.html).
 *
 * Sem supabaseUrl/supabaseAnonKey o projeto roda em MODO DEMONSTRAÇÃO:
 * os dados ficam salvos apenas no navegador (localStorage).
 *
 * Para ativar o banco:
 *  1. Crie o projeto em https://supabase.com
 *  2. Rode supabase/schema.sql no SQL Editor
 *  3. Copie "Project URL" e "anon public key" (Project Settings > API) abaixo
 */
window.SITE_CONFIG = {
  supabaseUrl: '',          // ex.: 'https://abcdxyz.supabase.co'
  supabaseAnonKey: '',      // chave pública (anon) — pode ficar no front-end
  storageBucket: 'momentos',
  whatsapp: '5584987700764',
  siteUrl: 'modelo.html',
  adminUrl: 'admin.html',

  // Qualidade das fotos enviadas (redimensionadas no navegador antes do upload)
  fotoMaxPx: 1920,
  fotoQualidade: 0.82
};
