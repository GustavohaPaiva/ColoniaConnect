# Arquitetura e segurança

O monorepo usa npm workspaces. `apps/web` concentra a interface React, Vite, Tailwind e a base shadcn/ui. `apps/api` contém o Fastify. `packages/shared` fornece contratos TypeScript e validação Zod. A pasta `prisma` mantém o schema e as migrações.

No frontend, pastas, arquivos, componentes, funções e variáveis do projeto usam português brasileiro. Permanecem em inglês os nomes exigidos por bibliotecas, configuração, protocolo e contratos externos: campos e rotas da API, enums e tipos de `@colonia/shared`, o cliente Prisma e o componente `Button`. Os identificadores internos de módulo (`home`, `children`, `enrollment`, `attendance`, `kitchen`, `occurrences`, `schedule`, `tasks`, `finance`, `sponsors`, `people`, `reports`, `password`) são o contrato da navegação por estado.

## Interface

```text
apps/web/src/
├── components/
│   ├── layout/
│   │   ├── BarraLateral.tsx
│   │   ├── Cabecalho.tsx
│   │   └── LayoutPrincipal.tsx
│   └── ui/
│       ├── AcessoNegado.tsx
│       ├── Alerta.tsx
│       ├── Aviso.tsx
│       ├── Campo.tsx
│       ├── CampoDia.tsx
│       ├── Entrada.tsx
│       ├── Seletor.tsx
│       ├── SeletorData.tsx
│       ├── SecaoRecolhivel.tsx
│       ├── PortalMenu.tsx
│       ├── Carregando.tsx
│       ├── EstadoConsulta.tsx
│       ├── Vazio.tsx
│       └── button.tsx
├── pages/
│   ├── Painel/Painel.tsx, painel.api.ts
│   ├── Criancas/Criancas.tsx, criancas.api.ts, criancas.types.ts, components/, hooks/useCriancas.ts
│   ├── Inscricoes/Inscricoes.tsx, inscricoes.api.ts
│   ├── Chamada/Chamada.tsx, chamada.api.ts, chamada.types.ts
│   ├── Cozinha/Cozinha.tsx, cozinha.api.ts, cozinha.types.ts
│   ├── Ocorrencias/Ocorrencias.tsx, ocorrencias.api.ts
│   ├── Cronograma/Cronograma.tsx, cronograma.api.ts, cronograma.types.ts
│   ├── Tarefas/Tarefas.tsx, tarefas.api.ts
│   ├── Financeiro/Financeiro.tsx, financeiro.api.ts, financeiro.types.ts
│   ├── Patrocinadores/Patrocinadores.tsx, patrocinadores.api.ts
│   ├── Equipe/Equipe.tsx, equipe.api.ts
│   ├── Voluntarios/Voluntarios.tsx, voluntarios.api.ts
│   ├── Edicoes/Edicoes.tsx
│   └── Relatorios/Relatorios.tsx, relatorios.api.ts
├── hooks/
│   ├── usePosicaoMenu.ts
│   └── useRecurso.ts
├── services/
│   └── api.ts
├── types/
│   ├── notificacao.ts
│   └── pagina.ts
├── styles/
│   └── estilos.css
├── lib/
│   ├── busca.ts
│   ├── datas.ts
│   ├── erros.ts
│   ├── formulario.ts
│   ├── navegacao.ts
│   ├── rotulos.ts
│   └── utils.ts
├── App.tsx
└── main.tsx
```

A navegação continua em estado local, sem roteador. `App.tsx` guarda autenticação, edição selecionada, dia operacional e o módulo ativo. Cada página recebe `edicao`, `dia` e `definirDia`.

Cada módulo fala com o backend pela própria pasta: a página chama funções de `<modulo>.api.ts`, e essas funções usam o cliente único `services/api.ts`. Não há `fetch` nas páginas nem acesso direto ao banco. Consultas reutilizam o hook global `useRecurso`. Tipos de resposta que já existem em `@colonia/shared` são reutilizados, como `EnrollmentPage` em Inscrições. A listagem de crianças usada em Ocorrências vem de `criancas.api.ts`.

`components/` e `hooks/` dentro do módulo só existem quando o trecho é exclusivo dele. Isso acontece em Crianças, Edições, Voluntários, Chamada, Diário, Cronograma, Inscrições e Painel.

Não há pasta `assets/` porque o frontend ainda não tem arquivos estáticos próprios. A folha global entra em `main.tsx` depois das fontes, em `styles/estilos.css`.

Tailwind diretamente no `className` do `.tsx` é o padrão obrigatório do ColôniaConnect. Cada página e cada componente reutilizável carregam os próprios utilitários, no arquivo em que o elemento está. Botões, campos, seletores, calendário, avisos e o shell seguem essa regra e as páginas reutilizam esses componentes em vez de copiar o estilo deles.

`styles/estilos.css` fica restrito à importação do Tailwind, aos tokens de cor e raio, à fonte e à base de `body`, botão, campo e foco. Não se recria uma folha com seletores de tela, nem um arquivo auxiliar só para guardar strings de classe. Um CSS novo, ou `@apply` no lugar de um utilitário, é exceção justificada: token, fonte, animação ou regra que o Tailwind não expressa sem perder o comportamento. Essa exceção precisa ser aprovada antes de entrar.

## Banco

- Crianças, responsáveis, voluntários e contas são permanentes. Edições delimitam equipes, atribuições, turmas e matrículas.
- A participação na edição fica em `participations`: a mesma pessoa pode atuar em mais de uma turma ou equipe, com funções diferentes. O papel antigo em `edition_assignments` permanece só como histórico. O acesso aos módulos fica nas concessões da edição, em `edition_permissions`, com as turmas e equipes nas tabelas ligadas. A coordenação geral recebe o catálogo por cálculo e não grava essas linhas.
- As chaves compostas impedem vincular uma matrícula ou atribuição a uma turma de outra edição. O mesmo vale para a equipe da atribuição.
- Uma matrícula por criança e edição. A lista de espera usa o estado `WAITLISTED` e ordenação por `registered_at, id`. A política de promoção automática fica para a especificação do módulo.
- A turma comporta de 1 a 20 matrículas. A confirmação pela API bloqueia a linha da turma durante a transação, conta as vagas e registra a auditoria antes de confirmar. Toda futura operação que confirme ou transfira matrículas ou reduza a capacidade deve seguir o mesmo protocolo de bloqueio e validação.
- Frequência tem um registro por matrícula e data. Ocorrências de criança têm autor, gravidade e marca de arquivamento. O fluxo de arquivamento e sua auditoria ficam para o módulo de registros.
- Dias oficiais da edição distinguem preparação, de segunda a sexta, e operação, no sábado e no domingo. Relatório operacional, chamada, cozinha e cardápio usam só os fins de semana cadastrados.
- Observações e ocorrências de voluntário ficam em `volunteer_notes`, com revisão em `volunteer_note_revisions`. A exclusão física é recusada. A ficha permanente do voluntário lê só a edição pedida e só o tipo autorizado. A listagem do cadastro exige `volunteers:read` na edição da consulta, e o histórico da ficha omite edições sem acesso ativo.
- `staff_attendance_changes` referencia edição e voluntário com `ON DELETE RESTRICT`.
- Documentos, dados de saúde e anexos entram quando houver finalidade, acesso e retenção definidos. Movimentações futuras usarão `numeric` e terão edição, data, tipo, responsável e valor.

## Conexão Supabase

Mantenha `colonia` fora dos schemas expostos pela Data API. A migração revoga acesso ao schema e às tabelas para os papéis da Data API quando existirem. O controle por edição e turma acontece no Fastify. O navegador usa somente `/api`.

Em um ambiente Supabase autorizado, use TLS com verificação do certificado e uma conexão direta se a rede suportar, ou o pooler em modo sessão. Separe a identidade de migração, que pode criar objetos, da identidade de execução, com permissões estritas. O pool da API usa até cinco conexões por processo. Consulte o [guia Prisma no Supabase](https://supabase.com/docs/guides/database/prisma) para as opções de conexão.

A conta de execução precisa de `USAGE` no schema, leitura das tabelas usadas pelas rotas, escrita em sessões, atualização do hash e do indicador de troca em usuários, atualização de turma e estado em matrículas, inserção na auditoria e uso de `edition_permissions`, `edition_permission_classrooms`, `edition_permission_teams`, `edition_access`, `participations`, `volunteer_notes`, `volunteer_note_revisions` e da coluna `audit_logs.details`. Também precisa ler e atualizar `users.general_coordination` e as colunas de encerramento da edição. As operações `FOR UPDATE` exigem também permissão de atualização em pelo menos uma coluna de cada tabela bloqueada. No banco remoto conferido em 21/12/2026, a conta de execução é a dona das tabelas e `anon` e `authenticated` não leem o schema. A rotina administrativa precisa de permissões próprias para criar ou recuperar contas. Configure e valide os privilégios antes de liberar outro ambiente.

## Sessões e operação

- Senhas em Argon2id. Token opaco aleatório, digest SHA-256 no banco, expiração fixa de oito horas, cookie HttpOnly e SameSite=Lax, com Secure em HTTPS. A API valida origem exata e JSON em solicitações POST.
- O limite de tentativas de login e troca é por IP e processo. Antes de usar proxy ou múltiplas réplicas, configure a identificação do cliente para a topologia real e planeje limite compartilhado quando aplicável.
- Trocas e recuperações revogam as sessões anteriores. Contas com senha temporária só podem consultar o estado da sessão, trocar a senha e sair.
- Use uma origem pública única com encaminhamento de `/api` em eventual hospedagem. A proposta anterior de Vercel e Render fica sujeita a validação de custo e configuração.
- Antes de usar dados reais, configure backups e ensaie a restauração. Defina retenção de dados e auditoria, limpeza periódica das sessões vencidas e trilha nominal do operador administrativo.
- Para reduzir o custo inicial, desenvolvimento local com dados sintéticos. Notificações internas vêm antes de push. A revisão ortográfica continua em avaliação, com acionamento explícito e prévia, sem envio automático de dados pessoais.
