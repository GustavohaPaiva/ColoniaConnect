# Publicação

Atualizado em 21/12/2026, depois da publicação e da validação autenticada em produção. O código desta rodada está no commit `915aeb9` da `main`. A interface, a API e o banco oficial já estão nesse estado.

A publicação anterior, de 18/12/2026, registrou o commit `11eecb6`, a migração de encerramento e o ajuste da edição 2027. Esse ajuste permanece no banco oficial: a turma "5 anos" ficou na faixa 5–5, a equipe Financeiro saiu e as 53 matrículas permaneceram.

## Onde o sistema está hospedado

- A interface publicada sai do GitHub Actions em `.github/workflows/pages.yml`. O fluxo dispara no push da branch `main` e grava o endereço da API em `VITE_API_ORIGIN`: `https://coloniaconnect-api.onrender.com`. O endereço publicado é `https://gustavohapaiva.github.io/ColoniaConnect/`.
- A API está no Render, nesse endereço. O repositório não tem `render.yaml`. O serviço foi criado no painel do Render e publica a `main`.
- O banco usado pela API publicada e pelo comando de conta é o projeto Supabase `colonia-connect-dev`, em `sa-east-1`. É o único banco da colônia visível na conta. Não há um segundo projeto de produção separado. As tabelas são do papel `postgres`. `anon` e `authenticated` não leem o schema `colonia`.

A API nova lê `volunteer_notes` e `volunteer_note_revisions`. Sem essas tabelas, a ficha do voluntário e a exclusão protegida falham. Por isso as migrações entram antes do processo novo da API, e a API nova responde antes de a interface nova passar a ser a versão usada. Essa ordem foi seguida em 21/12/2026.

## Estado publicado em 21/12/2026

- Commit `915aeb9bd529f5477dfcdcacb7dee9162d4bb9ab` na `main`, igual a `origin/main`.
- GitHub Actions `50849005553` concluiu com sucesso. A interface no ar serve `assets/index-GUZ37xXC.js` e `assets/index-D8u0muuS.css`.
- `GET /api/v1/health` responde `{"status":"ok"}`.
- As 16 migrações do Prisma estão registradas e concluídas, inclusive `20261221120000_volunteer_notes_and_history` e `20261221130000_staff_attendance_change_fks`.
- `colonia.volunteer_notes` e `colonia.volunteer_note_revisions` existem e estão vazias.
- `staff_attendance_changes` tem as chaves estrangeiras de `edition_id` e `volunteer_id`, ambas em `RESTRICT`.

O plano gratuito do Supabase não oferece backup físico. Antes da migração foi gerado um dump lógico em `backups/colonia-connect-dev-2026-12-21T134051-schema.sql`, `-data.sql` e `-prisma-migrations.sql`. Não use `prisma migrate reset` nem `seed` nesse banco.

## Migrations

O Prisma já registrou, no banco remoto, as 16 migrações até `20261221130000_staff_attendance_change_fks`.

A migração `20261221120000_volunteer_notes_and_history` cria `volunteer_notes` e `volunteer_note_revisions`, com tipos `OBSERVATION` e `OCCURRENCE`, índices de histórico, edição e autor, chaves estrangeiras `RESTRICT` e gatilhos que recusam exclusão física.

A migração `20261221130000_staff_attendance_change_fks` completa as chaves estrangeiras de `staff_attendance_changes` com `editions` e `volunteers`, também em `RESTRICT`.

`npx prisma migrate deploy` aplica só o que falta. Não reaplica as migrações já registradas.

## Conferência dos dados, sem gravação

Leitura de 21/12/2026, só com SELECT, repetida depois da validação autenticada:

- Edição 2026, rascunho, sem turmas, sem equipes, sem matrículas e sem dias, com um acesso de coordenação ativo.
- Edição 2027, ativa, de 09/01/2027 a 24/01/2027, data de referência 09/01/2027. Nove turmas, três equipes, 53 matrículas, três acessos de coordenação ativos e seis dias oficiais, todos sábado ou domingo: 09, 10, 16, 17, 23 e 24/01/2027.
- Turmas de 2027, todas ativas: 5 a 12 anos em faixas individuais e Estágio 13–15. Equipes ativas: Cozinha, Compras e Recreação.
- Três contas, todas com cargo permanente de coordenação geral. 41 voluntários, 53 crianças e uma ocorrência de criança. `participations`, `edition_permissions`, `volunteer_notes` e `staff_attendance_changes` continuam vazias no banco oficial. Há quatro acessos ativos: três na edição 2027 e um na edição 2026.
- `anon` e `authenticated` não têm USAGE no schema `colonia`. A conta de execução continua sendo `postgres`, dona das tabelas.

Os dias úteis de preparação ainda não estão no calendário oficial de 2027. A coordenação pode incluí-los. Relatórios, chamada, cozinha, diário e cardápio continuam só nos sábados e domingos cadastrados.

## Ordem usada nesta publicação

1. Dump lógico concluído.
2. Conferência do host de `MIGRATION_DATABASE_URL` no pooler do projeto `colonia-connect-dev`, com TLS. A migração usou o mesmo `sslmode=verify-full` da `DATABASE_URL`.
3. Com a API antiga ainda no ar, `npx prisma migrate deploy` aplicou as duas migrações aditivas.
4. Conferência, só com SELECT, de que `public._prisma_migrations` contém as duas migrações novas, que `colonia.volunteer_notes` existe e que as duas chaves novas de `staff_attendance_changes` existem.
5. Publicação da API nova no Render e espera de `GET /api/v1/health`. Em seguida a interface nova entrou no ar pelo workflow da `main`.
6. Não houve carga local, `seed` nem `scripts/ajustar-edicao-2027.ts` no banco oficial.

## Validação local, antes do envio

Em 21/12/2026, com a API e o Vite apontando só para Postgres em `127.0.0.1:55432`:

- `npm test`: 56 arquivos e 202 testes aprovados, incluindo as suítes de integridade e as de integração no banco local.
- `npm run build`: verificação de tipos e build de produção da interface concluídos. A API continua executando por `tsx`; o build do backend é essa verificação de tipos.
- A migração `20261221130000_staff_attendance_change_fks` foi aplicada só no banco local descartável.

## Validação autenticada em produção

Em 21/12/2026, depois do login manual da conta `coordenacao.geral`, a interface publicada foi percorrida só em leitura. Nenhum registro real foi criado, alterado ou excluído. O calendário de 2027 não foi alterado.

- A sessão abre a edição 2027. O seletor operacional mostra só essa edição ativa.
- Painel, Controle de Edição, Dias da Colônia, Organização, Voluntários, Crianças, Turmas, Chamada, Cozinha, Ocorrências, Cronograma, Tarefas, Financeiro, Patrocinadores e Relatórios carregam os dados oficiais.
- Os seletores de dia do Painel, da Chamada, do Cronograma e dos Relatórios mostram só os seis fins de semana.
- A Organização de 2027 mostra nove turmas, três equipes, ocupação coerente com as três matrículas confirmadas, 0 voluntários distribuídos, 41 não distribuídos e 12 turmas ou equipes sem coordenador. As seções recolhíveis fecham e abrem. O painel de membros e o de acesso da coordenação abriram e foram cancelados sem gravar.
- A ficha do voluntário carrega observações e ocorrências vazias. A ficha da criança com ocorrência mostra o histórico para a coordenação.
- A edição 2026 em rascunho abre com zero dias, sem turmas e sem equipes.
- Em 390×844, Painel, Controle de Edição, Organização, fichas e Chamada cabem na largura, sem rolagem horizontal da página. O menu móvel abre os módulos.
- As requisições da aplicação observadas responderam 200. Não houve erro de console da aplicação nas navegações acompanhadas.
- `GET` de cozinha e de relatório de chamada em 11/01/2027, dia útil fora do calendário, responde 400. `GET` de chamadas nesse dia responde 200, porque a leitura histórica continua permitida.

A validação encontrou um problema de interface: o detalhe de uma edição que não está no seletor da sessão, como o rascunho 2026, abre em somente leitura. O calendário fica desabilitado e a Organização omite criar turma, criar equipe e a seção de usuários. A API da mesma edição responde 200 para detalhe, organização e acessos. A causa está em `DetalheEdicao`, que lê as permissões só nas edições da sessão.

A sessão usada foi só de coordenação. Contas de outros papéis não foram exercitadas. O modal de exclusão de voluntário com conta não foi aberto, para não chegar perto de uma exclusão real. A prévia de exclusão de um voluntário sem conta e sem histórico já tinha respondido permitida.

## Validação depois de uma publicação futura

- `GET /api/v1/health` responde.
- Uma conta de coordenação entra, vê a edição 2027 e abre Painel, Turmas e Controle de Edição.
- Os dias oficiais de 2027 continuam os cadastrados. Incluir um dia útil não libera chamada, cozinha nem relatório operacional nesse dia.
- A ficha da criança só mostra ocorrência para quem tem `occurrences:read` na turma. A ficha do voluntário só mostra ocorrência para a coordenação geral com acesso `COORDINATION` naquela edição.
- Uma edição encerrada, se houver, não aparece no seletor operacional.
- Confira no banco, só com SELECT, que as 53 matrículas, as nove turmas e os acessos continuam.

## Recuperação

- Se `migrate deploy` falhar, o Prisma deixa essa migração de fora. A API antiga segue. Leia a mensagem, restaure o dump se alguma gravação parcial tiver ficado, e não publique a API nova.
- Se a API nova subir antes das migrações, a ficha do voluntário falha porque `volunteer_notes` não existe. Volte o serviço do Render para o deploy anterior. A interface antiga volta junto se o Pages também tiver mudado: reverta o commit da `main` ou rode de novo o workflow no commit anterior.
- Se a interface nova estiver no ar com a API antiga, observações, ocorrências de voluntário e a distribuição pelos cards somem ou quebram. Publique a API nova ou volte a interface para o build anterior.
- As tabelas novas não apagam histórico. Restaurar o dump desfaz as duas migrações e qualquer nota gravada depois delas.

## Riscos que permanecem

- O papel da API é o dono do schema. Operação, migração e rotina de conta ainda usam a mesma identidade `postgres`. Separar esses papéis continua recomendado, e não é bloqueio desta publicação.
- `MIGRATION_DATABASE_URL` sem `sslmode` pode falhar ou negociar TLS de um jeito diferente da URL de execução. Acerte isso antes de um `migrate deploy` futuro.
- Push na `main` publica a interface sozinho. A API no Render também acompanha a `main`. Uma publicação futura ainda precisa da migração antes da API nova.
- Cozinha, compras, recreação, financeiro e coordenador de turma criados depois das migrações de permissão continuam sem módulos até alguém gravar as concessões.
- O cargo permanente lista o catálogo e cria edição. Não concede chamada, criança, financeiro nem organização de uma edição sem acesso ativo.
- O detalhe de edição fora da sessão, inclusive o rascunho 2026, abre em somente leitura na interface, embora a API autorize a coordenação.
- O advisor do Supabase aponta `search_path` mutável em nove funções de `colonia`, inclusive `volunteer_notes_reject_delete`, e RLS desligado em `public._prisma_migrations`.
- Recarregar a interface publicada espera alguns segundos em `Carregando…` enquanto `/auth/me` responde. Nas navegações desta validação essa chamada levou cerca de 2 a 8 segundos.
