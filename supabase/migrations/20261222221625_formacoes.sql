-- Consolida a oferta de formações e atualiza os textos publicados.
update public.temas
set categoria = 'formacao',
    titulo = case when slug = 'assessoria-para-redes-e-secretarias-de-educacao'
      then 'Formação para redes e secretarias de educação' else titulo end,
    resumo = case when slug = 'assessoria-para-redes-e-secretarias-de-educacao'
      then 'Formação para planejar e implementar ações de educação especial inclusiva em redes, secretarias e instituições.'
      else resumo end
where categoria = 'assessoria';

update public.momentos set tipo = 'formacao', categoria = 'Formação' where tipo = 'assessoria';

update public.portfolio_campos c set valor = textos.valor
from (values
  ('seo-og-description', 'Palestras, workshops e formações em Educação Especial, Comunicação Alternativa e Tecnologia Assistiva.'),
  ('interface-mensagem-whatsapp', 'Olá, Rúbia! Conheci seu trabalho pelo site e gostaria de conversar sobre uma palestra, um workshop ou uma formação em educação especial inclusiva.'),
  ('inicio-hero-lead-p', 'Palestras, workshops e formações que transformam redes de ensino em espaços de acesso, participação e pertencimento — com a experiência de quem vive a escola pública há mais de 25 anos.'),
  ('temas-section-desc-p', 'Palestras, workshops, cursos e formações adaptados à realidade de cada secretaria, escola ou equipe profissional.'),
  ('interface-categoria-assessoria', ''),
  ('temas-tab-button-5', ''),
  ('contato-f-tipo-option-4', '')
) as textos(chave, valor)
where c.chave = textos.chave;

alter table public.temas
  drop constraint temas_categoria_check,
  add constraint temas_categoria_check check (categoria in ('palestra', 'workshop', 'formacao'));

alter table public.momentos
  drop constraint momentos_tipo_check,
  add constraint momentos_tipo_check check (tipo in ('palestra', 'formacao', 'workshop', 'evento', 'outro'));
