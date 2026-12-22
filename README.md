# Portfólio de Rúbia Dantas

Site de apresentação profissional e acadêmica com conteúdo publicado no Supabase. A página pública usa o visual de `modelo.html` e tem `index.html` como entrada.

## Executar localmente

Sirva a raiz do repositório por HTTP. Com Python instalado, rode:

```sh
python -m http.server 8000 --bind 127.0.0.1
```

Abra [o portfólio local](http://localhost:8000). O site consulta a Data API do projeto `rubia-portifolio` usando a URL e a chave publicável em `portfolio-dados.js`.

Para publicar, sirva `index.html`, `portfolio.js`, `portfolio-dados.js` e `assets/`. A pasta `supabase/` contém migrações e a carga inicial destinada ao banco.

## Dados no Supabase

| Tabela | Conteúdo |
| --- | --- |
| `portfolio_secoes` | Seções editoriais e controle de publicação |
| `portfolio_campos` | Textos, endereços de links e imagens, metadados e rótulos, agrupados pela seção |
| `portfolio_eixos` | Eixos temáticos exibidos no filtro |
| `temas` | Palestras, workshops, formações e assessorias, com ordenação, destaque e palestra principal |
| `momentos` | Galeria, legendas, categorias, datas e endereços das imagens |

O esquema está em `supabase/migrations/`. A carga inicial está em `supabase/seed.sql` e preserva edições existentes ao ser reexecutada. As seções marcadas como `arquivo-*` guardam textos da versão anterior e notas do anexo, com publicação desativada. As imagens originais estão em `assets/`.

O Supabase Table Editor permite revisar e alterar esses dados. Em `portfolio_campos`, preserve `chave` para manter a ligação entre o campo e o layout. A posição dos campos editoriais é definida pelo HTML. Os cards de temas e galeria seguem a coluna `ordem` e aceitam novos registros publicados. O acesso pelo navegador é somente de leitura e sujeito às políticas de RLS.

O formulário monta uma mensagem e abre o WhatsApp. Os dados preenchidos pelo visitante seguem no próprio link. A área administrativa está reservada para uma implementação futura.
