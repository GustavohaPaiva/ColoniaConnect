# Publicação

Atualizado em 18/12/2026, depois da publicação do commit `11eecb6`. A migration `20261218180000_edition_close_and_access_authority` já estava registrada no banco oficial às 19:54:40 UTC. `prisma migrate deploy`, com `sslmode=verify-full`, confirmou que não havia outra migration pendente. O backup lógico do schema `colonia` foi restaurado num Postgres local e o ajuste da edição 2027 foi ensaiado nele. Em seguida, a mesma alteração foi confirmada no banco oficial, só na edição 2027: a turma "5 anos" ficou na faixa 5–5, a equipe Financeiro foi removida sem dependências e as 53 matrículas permaneceram. O módulo financeiro, os lançamentos, as crianças e os acessos não foram apagados.

## Onde o sistema está hospedado

- A interface publicada sai do GitHub Actions em `.github/workflows/pages.yml`. O fluxo dispara no push da branch `main` e grava o endereço da API em `VITE_API_ORIGIN`: `https://coloniaconnect-api.onrender.com`.
- A API está no Render, nesse endereço. O repositório não tem `render.yaml`. O serviço foi criado no painel do Render. Antes do push, confira se o Render publica sozinho a `main`. Se publicar, a interface e a API saem juntas e a interface pode ficar no ar alguns minutos antes da API.
- O banco usado pela API local e pelo comando de conta é o projeto Supabase `colonia-connect-dev`, em `sa-east-1`. É o único banco da colônia visível na conta. Não há um segundo projeto de produção separado. As tabelas são do papel `postgres`. `anon` e `authenticated` não leem o schema `colonia`.

A interface nova depende do identificador de sessão novo: `permissions` em cada edição e `generalCoordination` na conta. A API que está no ar hoje não envia esses campos. Por isso a API nova precisa responder antes de a interface nova passar a ser a versão usada.

## Migrations

O Prisma já registrou, no banco remoto, todas as migrações até `20261217203000_classroom_team_active`. Isso inclui:

1. `20261216210000_edition_permissions`
2. `20261217190000_participations_and_edition_access`
3. `20261217203000_classroom_team_active`

A única migração pendente é:

4. `20261218180000_edition_close_and_access_authority`

Ela adiciona `users.general_coordination`, com valor inicial falso. Em seguida copia, uma vez, vínculos de `edition_assignments` que ainda não tenham linha em `edition_access`. Não altera linha existente e não reativa acesso revogado. No fim, marca o cargo permanente nas contas ativas que já tenham coordenação ativa.

Na leitura de 18/12/2026 não havia vínculo sem linha de acesso, não havia coordenação revogada e a tabela `edition_permissions` estava vazia. O vazio é compatível com os dados: os quatro vínculos são `COORDINATION`, e a coordenação não recebe linhas de permissão. O efeito real da migração pendente, nesses dados, é criar a coluna e marcar o cargo nas contas de coordenação ativas.

`npx prisma migrate deploy` aplica só o que falta. Não reaplica as três anteriores.

## Conferência dos dados, sem gravação

- Edição 2026, rascunho, sem turmas, sem equipes e sem matrículas, com um acesso de coordenação ativo.
- Edição 2027, ativa, de 09/01/2027 a 24/01/2027, data de referência 09/01/2027. Nove turmas, quatro equipes, 53 matrículas e três acessos de coordenação ativos.
- Turmas de 2027: 5 anos (faixa ainda 4–5), 6 a 12 anos em faixas individuais, Estágio 13–15. Equipes: Cozinha, Compras, Recreação e Financeiro.
- Nenhuma faixa ativa se sobrepõe. Nenhum destino tem dois coordenadores ativos.
- A matrícula ligada à turma "5 anos" é de uma criança com 5 anos na data de referência. Não há criança de 4 anos nessa turma.
- A equipe Financeiro de 2027 não tem linhas em atribuição, presença, atividade, tarefa, permissão nem participação.
- Três contas, todas ativas, nenhuma em troca obrigatória de senha. Quatro acessos, todos de coordenação e ativos.

## Backup

No painel do Supabase do projeto `colonia-connect-dev`, crie um backup físico imediatamente antes da migração. Anote o horário e o identificador. Confira que o backup terminou antes de continuar. Não use `prisma migrate reset` nem `seed` nesse banco.

## Ordem

1. Backup concluído.
2. Confira o host de `MIGRATION_DATABASE_URL`. Ele precisa ser o pooler do projeto `colonia-connect-dev`, com TLS. A URL de migração local estava sem `sslmode`; use o mesmo `sslmode=verify-full` da `DATABASE_URL` antes de migrar.
3. Com a API antiga ainda no ar, rode `npx prisma migrate deploy`. A API antiga não lê a coluna nova, então o site atual continua. A migração é aditiva.
4. Confira, só com SELECT, que `public._prisma_migrations` contém `20261218180000_edition_close_and_access_authority` e que `colonia.users.general_coordination` existe.
5. Publique a API nova no Render e espere `GET /api/v1/health` responder. Só então deixe a interface nova no ar. Se o push da `main` dispara os dois, acompanhe o Render e não considere a publicação concluída enquanto a API nova não estiver saudável.
6. Não rode `scripts/ajustar-edicao-2027.ts` neste momento. Ele recusa host que não seja local.

## Ajuste da edição 2027, depois

O script `scripts/ajustar-edicao-2027.ts` chama `aplicarAjusteEdicao2027` e só aceita `localhost` ou `127.0.0.1`, na URL e no endereço que o Postgres informa. Não há caminho neste repositório para apontá-lo ao banco remoto.

Quando for a hora, o caminho seguro é:

1. Restaure o backup num Postgres local.
2. Rode o script contra essa cópia: `npx tsx scripts/ajustar-edicao-2027.ts`, com `DATABASE_URL` local.
3. Confira a saída. Com os dados lidos em 18/12/2026, o esperado na cópia é ajustar a turma "5 anos" para a faixa 5–5 e remover a equipe Financeiro, porque a matrícula cabe na faixa e não há dependências.
4. Se a cópia local corresponder, repita a operação no remoto dentro de uma transação, com o mesmo critério do script: só o ano 2027, só a turma cujo nome é "5 anos", só se as matrículas vigentes tiverem 5 anos, e só apague Financeiro se as seis contagens continuarem zero. Confira o resultado antes do `COMMIT`. Um `ROLLBACK` desfaz o ajuste inteiro.
5. Não apague matrícula, criança, acesso nem lançamento. O ajuste não cria turma nem equipe que esteja faltando. A estrutura esperada, depois dele, é: turmas individuais de 5 a 12, Estágio de 13 a 15, Cozinha, Recreação e Compras.

Se aparecer uma matrícula fora da faixa 5–5, ou qualquer dependência da equipe Financeiro, o script mantém o registro. Não force a alteração.

## Validação local, antes do envio

Em 18/12/2026, com a API e o Vite apontando só para Postgres em `127.0.0.1`:

- `npm test`: 49 arquivos e 184 testes aprovados, incluindo as suítes de integridade e as de integração no banco local.
- `npm run build`: verificação de tipos e build de produção da interface concluídos. A API continua executando por `tsx`; o build do backend é essa verificação de tipos.
- No navegador local: entrada da coordenação, Crianças, Turmas, detalhe da edição, organização e o formulário de encerramento. Em 390 px o menu vira o botão "Abrir menu" e a página não extrapola a largura. A captura de imagem não saiu porque a janela do editor estava recolhida; a estrutura da página foi conferida.
- Conta financeira local: financeiro responde e crianças recusam. Coordenador de turma local: crianças respondem, financeiro e o catálogo de edições recusam. Senha errada responde 401.

## Validação depois da publicação

- `GET /api/v1/health` responde.
- Uma conta de coordenação entra, vê a edição 2027 e abre Painel, Turmas e Controle de Edição.
- Uma edição encerrada, se houver, não aparece no seletor operacional.
- Criar um rascunho vazio e excluí-lo, se a exclusão continuar vazia, confirma o catálogo. Não encerre a edição 2027 como teste.
- Confira no banco, só com SELECT, que as 53 matrículas, as nove turmas e os quatro acessos continuam.

## Recuperação

- Se `migrate deploy` falhar, o Prisma deixa essa migração de fora. A API antiga segue. Leia a mensagem, restaure o backup se alguma gravação parcial tiver ficado, e não publique a API nova.
- Se a API nova subir antes da migração, `/api/v1/auth/me` falha porque a coluna não existe. Volte o serviço do Render para o deploy anterior. A interface antiga volta junto se o Pages também tiver mudado: reverta o commit da `main` ou rode de novo o workflow no commit anterior.
- Se a interface nova estiver no ar com a API antiga, os módulos somem ou quebram porque a sessão não traz `permissions`. Publique a API nova ou volte a interface para o build anterior.
- O ajuste de 2027, se tiver sido confirmado por engano, volta com o backup ou com `ROLLBACK` se a transação ainda estiver aberta. Não há migração que refaça a faixa 4–5 nem recrie a equipe Financeiro.

## Riscos que permanecem

- O papel da API é o dono do schema. Operação, migração e rotina de conta ainda usam a mesma identidade `postgres`. Separar esses papéis continua recomendado, e não é bloqueio desta publicação.
- `MIGRATION_DATABASE_URL` sem `sslmode` pode falhar ou negociar TLS de um jeito diferente da URL de execução. Acerte isso antes do `migrate deploy`.
- Push na `main` publica a interface sozinho. Não faça esse push antes da migração e sem um plano para a API no Render.
- Cozinha, compras, recreação, financeiro e coordenador de turma criados depois das migrações continuam sem módulos até alguém gravar as concessões.
- O cargo permanente lista o catálogo e cria edição. Não concede chamada, criança, financeiro nem organização de uma edição sem acesso ativo.
