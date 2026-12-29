-- Ideias: três perguntas revelam a foto. Biblioteca: o que ficou da leitura e o tipo do link.
--
-- As respostas ficam na própria ideia. Quando ela vira projeto, viram a descrição, uma dúvida em
-- Decisões e a primeira tarefa; por isso cabem no tamanho de uma pergunta e de um título.
--
-- A etapa passa a sair das respostas, na hora de mostrar. A coluna `stage` guarda só até onde a pessoa já
-- tinha levado a ideia antes disto: nenhuma volta para trás.

alter table public.ideas
  add column for_whom text not null default '' check (char_length(for_whom) <= 300),
  add column to_find_out text not null default '' check (char_length(to_find_out) <= 300),
  add column first_step text not null default '' check (char_length(first_step) <= 300);

comment on column public.ideas.for_whom is 'Para quem é? Vira a descrição do projeto.';
comment on column public.ideas.to_find_out is 'O que falta descobrir? Vira uma dúvida em Decisões.';
comment on column public.ideas.first_step is 'Qual é o primeiro passo? Vira a primeira tarefa.';
comment on column public.ideas.stage is
  'Etapa mínima. A que se mostra é a maior entre esta e a das respostas: 1 ou 2, avaliando; 3, planejada.';

alter table public.saved_links
  add column takeaway text not null default '' check (char_length(takeaway) <= 600),
  add column medium text check (medium in ('read', 'watch', 'listen'));

comment on column public.saved_links.takeaway is 'O que ficou: uma linha opcional, escrita depois de ler.';
comment on column public.saved_links.medium is
  'Ler, ver ou ouvir, quando a pessoa escolheu. Nulo: o app tira do endereço.';
