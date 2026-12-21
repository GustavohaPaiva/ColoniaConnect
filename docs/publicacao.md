# Publicação

Atualizado em 21/12/2026, depois da auditoria local desta rodada. O banco oficial não foi alterado nesta auditoria. A leitura só com SELECT no projeto Supabase `colonia-connect-dev` mostrou as 14 migrações até `20261218180000_edition_close_and_access_authority` já registradas. Faltam duas migrações aditivas desta rodada.

A publicação anterior, de 18/12/2026, registrou o commit `11eecb6`, a migração de encerramento e o ajuste da edição 2027. Esse ajuste já está no banco oficial: a turma "5 anos" ficou na faixa 5–5, a equipe Financeiro saiu e as 53 matrículas permaneceram.

## Onde o sistema está hospedado

- A interface publicada sai do GitHub Actions em `.github/workflows/pages.yml`. O fluxo dispara no push da branch `main` e grava o endereço da API em `VITE_API_ORIGIN`: `https://coloniaconnect-api.onrender.com`.
- A API está no Render, nesse endereço. O repositório não tem `render.yaml`. O serviço foi criado no painel do Render. Antes do push, confira se o Render publica sozinho a `main`. Se publicar, a interface e a API saem juntas e a interface pode ficar no ar alguns minutos antes da API.
- O banco usado pela API publicada e pelo comando de conta é o projeto Supabase `colonia-connect-dev`, em `sa-east-1`. É o único banco da colônia visível na conta. Não há um segundo projeto de produção separado. As tabelas são do papel `postgres`. `anon` e `authenticated` não leem o schema `colonia`.

A API nova lê `volunteer_notes` e `volunteer_note_revisions`. Sem essas tabelas, a ficha do voluntário e a exclusão protegida falham. Por isso as migrações entram antes do processo novo da API, e a API nova responde antes de a interface nova passar a ser a versão usada.

## Migrations

O Prisma já registrou, no banco remoto, todas as migrações até `20261218180000_edition_close_and_access_authority`.

As migrações pendentes, nesta ordem, são:

1. `20261221120000_volunteer_notes_and_history`
2. `20261221130000_staff_attendance_change_fks`

A primeira cria `volunteer_notes` e `volunteer_note_revisions`, com tipos `OBSERVATION` e `OCCURRENCE`, índices de histórico, edição e autor, chaves estrangeiras `RESTRICT` e gatilhos que recusam exclusão física. Não há dado antigo para copiar: as tabelas nascem vazias.

A segunda completa as chaves estrangeiras de `staff_attendance_changes` com `editions` e `volunteers`, também em `RESTRICT`. Na leitura de 21/12/2026 não havia linha órfã de edição nem de voluntário.

`npx prisma migrate deploy` aplica só o que falta. Não reaplica as 14 anteriores.

## Conferência dos dados, sem gravação

Leitura de 21/12/2026, só com SELECT:

- Edição 2026, rascunho, sem turmas, sem equipes, sem matrículas, sem dias e sem auditoria, com um acesso de coordenação ativo.
- Edição 2027, ativa, de 09/01/2027 a 24/01/2027, data de referência 09/01/2027. Nove turmas, três equipes, 53 matrículas, três acessos de coordenação ativos e seis dias oficiais, todos sábado ou domingo: 09, 10, 16, 17, 23 e 24/01/2027.
- Turmas de 2027, todas ativas: 5 a 12 anos em faixas individuais e Estágio 13–15. Equipes ativas: Cozinha, Compras e Recreação.
- Três contas, todas com cargo permanente de coordenação geral. 41 voluntários, 53 crianças e uma ocorrência de criança. `participations` e `edition_permissions` continuam vazias no banco oficial.
- `colonia.volunteer_notes` e `colonia.volunteer_note_revisions` ainda não existem no banco oficial.
- `anon` e `authenticated` não têm USAGE no schema `colonia` nem SELECT nas tabelas. A conta de execução continua sendo `postgres`, dona das tabelas.

Os dias úteis de preparação ainda não estão no calendário oficial de 2027. Depois da publicação, a coordenação pode incluí-los. Relatórios, chamada, cozinha, diário e cardápio continuam só nos sábados e domingos cadastrados.

## Backup

No painel do Supabase do projeto `colonia-connect-dev`, crie um backup físico imediatamente antes da migração. Anote o horário e o identificador. Confira que o backup terminou antes de continuar. Não use `prisma migrate reset` nem `seed` nesse banco.

## Ordem

1. Backup concluído.
2. Confira o host de `MIGRATION_DATABASE_URL`. Ele precisa ser o pooler do projeto `colonia-connect-dev`, com TLS. Use o mesmo `sslmode=verify-full` da `DATABASE_URL` antes de migrar.
3. Com a API antiga ainda no ar, rode `npx prisma migrate deploy`. As duas migrações são aditivas. A API antiga não lê as tabelas novas, então o site atual continua.
4. Confira, só com SELECT, que `public._prisma_migrations` contém `20261221120000_volunteer_notes_and_history` e `20261221130000_staff_attendance_change_fks`, que `colonia.volunteer_notes` existe e que as duas chaves novas de `staff_attendance_changes` existem.
5. Publique a API nova no Render e espere `GET /api/v1/health` responder. Só então deixe a interface nova no ar. Se o push da `main` dispara os dois, acompanhe o Render e não considere a publicação concluída enquanto a API nova não estiver saudável.
6. Não rode carga local, `seed` nem `scripts/ajustar-edicao-2027.ts` no banco oficial.

O código desta rodada ainda não está commitado nem enviado. Não faça o push da `main` antes do commit, da migração e do plano da API no Render.

## Validação local, antes do envio

Em 21/12/2026, com a API e o Vite apontando só para Postgres em `127.0.0.1:55432`:

- `npm test`: 56 arquivos e 202 testes aprovados, incluindo as suítes de integridade e as de integração no banco local.
- `npm run build`: verificação de tipos e build de produção da interface concluídos. A API continua executando por `tsx`; o build do backend é essa verificação de tipos.
- A migração `20261221130000_staff_attendance_change_fks` foi aplicada só no banco local descartável.

## Validação depois da publicação

- `GET /api/v1/health` responde.
- Uma conta de coordenação entra, vê a edição 2027 e abre Painel, Turmas e Controle de Edição.
- Os dias oficiais de 2027 continuam os seis fins de semana. Incluir um dia útil não libera chamada, cozinha nem relatório operacional nesse dia.
- A ficha da criança só mostra ocorrência para quem tem `occurrences:read` na turma. A ficha do voluntário só mostra ocorrência para a coordenação geral com acesso `COORDINATION` naquela edição.
- Uma edição encerrada, se houver, não aparece no seletor operacional.
- Confira no banco, só com SELECT, que as 53 matrículas, as nove turmas e os acessos continuam.

## Recuperação

- Se `migrate deploy` falhar, o Prisma deixa essa migração de fora. A API antiga segue. Leia a mensagem, restaure o backup se alguma gravação parcial tiver ficado, e não publique a API nova.
- Se a API nova subir antes das migrações, a ficha do voluntário falha porque `volunteer_notes` não existe. Volte o serviço do Render para o deploy anterior. A interface antiga volta junto se o Pages também tiver mudado: reverta o commit da `main` ou rode de novo o workflow no commit anterior.
- Se a interface nova estiver no ar com a API antiga, observações, ocorrências de voluntário e a distribuição pelos cards somem ou quebram. Publique a API nova ou volte a interface para o build anterior.
- As tabelas novas não apagam histórico. Restaurar o backup desfaz as duas migrações e qualquer nota gravada depois delas.

## Riscos que permanecem

- O papel da API é o dono do schema. Operação, migração e rotina de conta ainda usam a mesma identidade `postgres`. Separar esses papéis continua recomendado, e não é bloqueio desta publicação.
- `MIGRATION_DATABASE_URL` sem `sslmode` pode falhar ou negociar TLS de um jeito diferente da URL de execução. Acerte isso antes do `migrate deploy`.
- Push na `main` publica a interface sozinho. Não faça esse push antes da migração e sem um plano para a API no Render.
- Cozinha, compras, recreação, financeiro e coordenador de turma criados depois das migrações continuam sem módulos até alguém gravar as concessões.
- O cargo permanente lista o catálogo e cria edição. Não concede chamada, criança, financeiro nem organização de uma edição sem acesso ativo.
- Esta rodada ainda está só no diretório de trabalho. Sem commit, o remoto continua no estado anterior.
