# Portfólio de Rúbia Dantas

Site de apresentação profissional e acadêmica. A página pública é servida como um frontend estático e consulta o conteúdo publicado no Supabase.

## Executar localmente

Sirva a raiz do repositório por HTTP. Com Python instalado, rode:

```sh
python -m http.server 8000 --bind 127.0.0.1
```

Abra [o portfólio local](http://localhost:8000) ou [o painel administrativo](http://localhost:8000/admin.html). O portfólio usa a Data API do projeto `rubia-portifolio` e precisa de internet para carregar os dados publicados.

## Estrutura do projeto

| Caminho | Responsabilidade |
| --- | --- |
| `index.html` | Entrada do portfólio público e metadados da página |
| `admin.html` e `modelo.html` | Entradas do painel administrativo e da página de demonstração |
| `assets/templates/portfolio/` | HTML do cabeçalho, conteúdo e rodapé do portfólio público |
| `assets/css/` | Estilos das três páginas |
| `assets/js/portfolio.js` e `assets/js/portfolio-view.js` | Interações e montagem da página pública |
| `assets/js/portfolio-api.js` | Consultas de leitura à Data API e configuração publicável do portfólio |
| `assets/js/admin.js` e `assets/js/modelo.js` | Interações do painel administrativo e da página de demonstração |
| `assets/js/data-service.js` e `assets/js/config.js` | Adaptadores de dados e configuração compartilhados pelo painel e pela demonstração |

Para publicar, sirva `index.html`, `admin.html` e a pasta `assets/` completa. Inclua `modelo.html` se quiser disponibilizar a página de demonstração.

## Backend no Supabase

| Tabela | Conteúdo |
| --- | --- |
| `portfolio_secoes` | Seções editoriais e controle de publicação |
| `portfolio_campos` | Textos, endereços de links e imagens, metadados e rótulos, agrupados pela seção |
| `portfolio_eixos` | Eixos temáticos exibidos no filtro |
| `temas` | Palestras, workshops, formações e assessorias, com ordenação, destaque e palestra principal |
| `momentos` | Galeria, legendas, categorias, datas e endereços das imagens |

O Supabase Table Editor permite revisar e alterar esses dados. Em `portfolio_campos`, preserve `chave` para manter a ligação entre o campo e o template. Os cards de temas e galeria seguem a coluna `ordem` e aceitam novos registros publicados. A página pública usa uma chave publicável para consultas de leitura, com acesso definido pelas políticas de RLS do projeto.

O formulário monta uma mensagem e abre o WhatsApp. Os dados preenchidos pelo visitante seguem no próprio link.

O link **Área administrativa**, no rodapé, abre `admin.html`. Clique em **Abrir demonstração** para testar o painel. As alterações feitas na demonstração ficam no navegador. A edição dos dados publicados continua disponível pelo Supabase Table Editor.
