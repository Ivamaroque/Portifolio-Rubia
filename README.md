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
| `admin.html` e `modelo.html` | Entradas do painel conectado e da página de demonstração |
| `assets/templates/portfolio/` | HTML do cabeçalho, conteúdo e rodapé do portfólio público |
| `assets/css/` | Estilos das três páginas |
| `assets/js/portfolio.js` e `assets/js/portfolio-view.js` | Interações e montagem da página pública |
| `assets/js/portfolio-api.js` | Consultas de leitura à Data API e configuração publicável do portfólio |
| `assets/js/admin.js` e `assets/js/modelo.js` | Interações do painel administrativo e da página de demonstração |
| `assets/js/admin-api.js` | Autenticação, escrita administrativa e upload de fotos |
| `assets/js/data-service.js` e `assets/js/config.js` | Serviço local de demonstração e utilitários de imagem |

Para publicar, sirva `index.html`, `admin.html` e a pasta `assets/` completa. Inclua `modelo.html` se quiser disponibilizar a página de demonstração.

## Backend no Supabase

| Tabela | Conteúdo |
| --- | --- |
| `portfolio_secoes` | Seções editoriais e controle de publicação |
| `portfolio_campos` | Textos, endereços de links e imagens, metadados e rótulos, agrupados pela seção |
| `portfolio_eixos` | Eixos temáticos exibidos no filtro |
| `temas` | Palestras, workshops e formações, com ordenação, destaque e palestra principal |
| `momentos` | Galeria, legendas, categorias, datas e endereços das imagens |
| `evento_fotos` | Fotos dos álbuns, legendas, dimensões e ordem |

O Supabase Table Editor permite revisar e alterar esses dados. Em `portfolio_campos`, preserve `chave` para manter a ligação entre o campo e o template. Os cards de temas e galeria seguem a coluna `ordem` e aceitam novos registros publicados. A página pública usa uma chave publicável para consultas de leitura, com acesso definido pelas políticas de RLS do projeto.

O formulário monta uma mensagem e abre o WhatsApp. Os dados preenchidos pelo visitante seguem no próprio link.

## Área administrativa

Abra **Área administrativa** no rodapé do portfólio. No primeiro acesso, selecione **Primeiro acesso**, use o e-mail autorizado, escolha a senha e confirme o e-mail enviado pelo Supabase. Depois entre com e-mail e senha.

O painel edita momentos e álbuns, temas, eixos e os textos de cada seção. As fotos são redimensionadas e convertidas para WebP no envio. Os rascunhos ficam disponíveis apenas para a administração. A galeria pública recebe links de fotos com validade limitada.

As permissões, o bucket privado e as funções de gravação estão em `supabase/migrations/`. A lista de e-mails autorizados fica na tabela privada `portfolio_privado.administradores` do projeto. Mantenha a confirmação por e-mail ativada no Supabase Auth.

Em **Authentication → URL Configuration** no Supabase, defina a **Site URL** como `https://rubiadantas.com.br`. Em **Redirect URLs**, autorize `https://rubiadantas.com.br/admin.html` para confirmação e `https://rubiadantas.com.br/admin.html?recuperar=1` para recuperação de senha. Solicite um novo link após alterar a configuração.

Para entregar e-mails fora da equipe do projeto, configure [SMTP personalizado](https://supabase.com/docs/guides/auth/auth-smtp). Sem SMTP, um responsável pelo projeto pode criar o usuário confirmado em **Authentication → Users → Add user → Create new user** e definir a senha diretamente no painel do Supabase.
