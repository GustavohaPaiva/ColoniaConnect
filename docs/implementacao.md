# Implementação do ColôniaConnect

Atualizado em 21/12/2026. Este arquivo descreve o que o código faz hoje. Uma tela no Figma não comprova funcionamento.

## Requisito confirmado

As decisões D-13 a D-77 do registro e as regras deste pedido estão refletidas abaixo quando marcadas como implementadas. Gestão de mandato, perfil da enfermeira, retirada formal, alçadas de compra, doações não monetárias, provedor de IA, domínio e hospedagem continuam adiados.

## Funcionalidade implementada

- Login e logout por usuário e senha, sessão de 8 horas, identificação em `/api/v1/auth/me` e troca de senha. O botão Sair fica no rodapé da navegação.
- Redefinição pela coordenação geral na tela Equipe. A senha temporária aparece uma vez, todas as sessões da conta são apagadas e o próximo login exige troca antes de qualquer outra função.
- Pessoa e conta são registros diferentes. Monitor não recebe usuário. Os acessos são coordenação geral, coordenador de turma, cozinha, compras, recreação e financeiro.
- Criança permanente, inscrição por edição, idade em `age_reference_date` (16/01/2027 na edição de referência), turmas de 4–5 até Estágio 13–15, limite de 20, fila pela ordem original, reserva manual e recusa que cancela só a inscrição da edição.
- Chamada individual, sem transformar não marcado em ausente, reabertura com justificativa, presença da equipe por pessoa e visitantes numéricos.
- Cozinha vê apenas presentes, restrições alimentares, alergias alimentares e cardápio. Não recebe medicação, ficha nem responsáveis.
- Catálogo único administrado pela coordenação. Outros fica na criança. A assistência de escrita responde indisponível e não chama serviço externo.
- Ocorrências com cor manual e aviso separado para a coordenação.
- Cronograma geral prevalece, avisa e não altera o horário local. Grupos independentes no mesmo horário seguem livres.
- Tarefa entre setores nasce aguardando aprovação. Cancelar não conclui. A reabertura é da coordenação ou de quem executa.
- Compra gera uma saída. Estorno cria lançamento oposto e preserva o original. Apoio prometido não entra no saldo.
- Relatórios em planilha e PDF. Encerramento com justificativa, sem reabertura.
- Permissões individuais por edição, conferidas no servidor a cada requisição. A coordenação geral com acesso ativo na edição tem o catálogo completo sem registro editável. Os demais recebem só o que foi gravado. O cargo permanente `general_coordination` não abre outra edição nem uma edição encerrada; ele permite criar a próxima. O detalhe está em [Permissões](permissoes.md) e a ordem de publicação em [Publicação](publicacao.md).
- Dias da edição: qualquer dia da semana pode entrar no calendário. Segunda a sexta são preparação e aceitam cronograma. Sábado e domingo têm a operação completa. Chamada, presença da equipe, visitantes, diário, cardápio, cozinha, apresentações e relatórios operacionais recusam dia útil. A leitura histórica de uma chamada antiga em dia útil continua disponível.
- Organização da edição em seções recolhíveis. A lista operacional mostra só turmas e equipes ativas. Turma ou equipe com matrícula, participação ou histórico não é excluída; pode ser desativada e reativada. A exclusão da edição vazia remove o acesso de coordenação criado com ela e recusa qualquer vínculo restante, inclusive participação, permissão e nota de voluntário.
- Distribuição pelos cards da turma ou da equipe. O salvamento em lote aceita funções diferentes, exige substituição explícita do coordenador e usa revisão para recusar alteração simultânea. A distribuição não cria conta nem permissão.
- Contas e permissões por edição: criar acesso, copiar concessões só de acesso ativo, respeitar o teto do delegado e isolar cada edição. A gravação das permissões trava o acesso e registra a auditoria na mesma transação.
- Ficha da criança: histórico de ocorrências só sai com `occurrences:read` na turma e na edição. Sem essa permissão, a API nem lê o texto da ocorrência.
- Ficha do voluntário: observações usam `volunteers:read` e `volunteers:write`. Ocorrências de voluntário ficam só com a coordenação geral que tenha acesso `COORDINATION` na edição. Os dois tipos compartilham `volunteer_notes` e permanecem separados na leitura. A auditoria guarda identificadores, sem título nem texto.
- Exclusão de voluntário só ocorre sem conta, vínculo ou histórico. Observação, ocorrência, presença, participação e auditoria impedem a exclusão e permanecem no banco.

## Funcionalidade verificada

No Postgres local isolado, em 12/11/2026:

- `apps/api/src/app.test.ts`: troca obrigatória, isolamento de edição, uma vaga sob concorrência, consulta após encerramento e redefinição que derruba a sessão sem gravar a senha na auditoria.
- `apps/api/src/flows.test.ts`: idade na data da edição, duplicidade que avisa e deixa continuar, ordem da fila, reserva sem ocupar a vaga duas vezes, cozinha sem medicação nem telefone, chamada incompleta, reabertura com justificativa, presença da equipe sem duplicar pessoa, prioridade do cronograma, aprovação intersetorial, compra idempotente, estorno e bloqueio de alteração na edição encerrada.
- Testes de domínio e de permissão, `tsc` e build do Vite.

A verificação visual no navegador está registrada na entrega da conversa. O banco remoto de desenvolvimento não recebeu migração nem reset nesta etapa.

No Postgres local isolado `colonia_permissoes` (`127.0.0.1:55432`), em 17/12/2026:

- `scripts/validar-migracao-permissoes.ts` conferiu a cópia da matriz antiga, a coordenação sem linhas, o vínculo novo sem módulos e a seleção parcial preservada.
- `npm test` com `TEST_DATABASE_URL` aprovou 35 arquivos. O TypeScript da raiz e de `apps/web` compilou sem erro.
- A prova visual da matriz na turma referia-se à tela de coordenação removida em seguida e não descreve a interface atual. Em 18/12/2026, a leitura do banco remoto mostrou as migrações até `20261217203000_classroom_team_active` já registradas. A pendente é a do encerramento.

No Postgres local isolado (`127.0.0.1:55432`), em 21/12/2026:

- `npm test` com `TEST_DATABASE_URL` aprovou 56 arquivos e 202 testes, inclusive dias preparatórios, distribuição, permissões e a etapa de ocorrências e voluntários.
- `npm run build` concluiu a verificação de tipos e o build de produção da interface.
- A leitura do banco remoto, só com SELECT, mostrou as migrações até `20261218180000_edition_close_and_access_authority`. Pendentes naquele momento: `20261221120000_volunteer_notes_and_history` e `20261221130000_staff_attendance_change_fks`.

Em produção, em 21/12/2026, depois do commit `915aeb9` e das duas migrações no banco oficial:

- A interface em `https://gustavohapaiva.github.io/ColoniaConnect/` e a API em `https://coloniaconnect-api.onrender.com` responderam. `GET /api/v1/health` devolveu `{"status":"ok"}`.
- A validação autenticada da coordenação, só em leitura, abriu Painel, Controle de Edição, Organização, fichas de voluntário e de criança, Chamada, Cozinha, Ocorrências, Cronograma, Relatórios e os demais módulos da edição 2027. Os seletores de dia mostraram só os seis fins de semana. A contagem oficial permaneceu em 41 voluntários, 53 crianças e 53 matrículas.
- Em 390×844, Painel, Controle de Edição, Organização, fichas e Chamada couberam na largura da tela.
- O detalhe do rascunho 2026 abriu, mas a interface o tratou como somente leitura porque essa edição não está no seletor da sessão. A API da mesma edição respondeu 200.

Correções desta validação: a compatibilidade com a matriz antiga só vale para a ausência confirmada de `colonia.edition_permissions`; a cópia da migração não amplia quem já tem seleção; pedido de tarefa entre setores nasce pendente e a execução continua no alcance gravado; delegado não altera conta de coordenação nem cria outra coordenação; matrícula fora da turma responde 403; o relatório de ocorrências recorta as turmas de `occurrences:read`. A tela e as rotas que escolhiam o coordenador da turma foram removidas depois dessa validação.

## Pendência

- O detalhe de uma edição fora do seletor da sessão, como o rascunho 2026, abre em somente leitura na interface. `DetalheEdicao` lê as permissões só em `usuarioAtual.editions`.
- Provedor de IA, quando houver decisão de contratação. O endpoint de assistência já existe e hoje informa indisponibilidade.
- Critério automático entre cor e gravidade. O aviso é um campo próprio, marcado por quem registra.
- Conflito entre dois setores no mesmo recurso é só sinalizado. Não há precedência inventada.
- Comprovante e logo são opcionais na API. A tela atual ainda não envia o arquivo.
- O ajuste da edição 2027 já foi confirmado no banco oficial em 18/12/2026. O script local permanece só para ensaio em Postgres local.

## Decisão adiada

Mandato de quatro anos, enfermeira e administração de medicamento, retirada da criança, alçadas e aprovação de compras, doações de bens, domínio, hospedagem e orçamento.

## Como testar localmente

Não use o `DATABASE_URL` remoto para esta carga. Suba um Postgres local, aplique as migrações com `MIGRATION_DATABASE_URL` apontando para ele e rode a API com esse mesmo endereço. Usuários da carga local, senha `colonia-local-2027`: `coordenacao`, `sala6`, `cozinha`, `compras`, `recreacao`, `financeiro`. `troca.obrigatoria` entra e fica preso na troca de senha. O comando é `npx tsx scripts/seed-local.ts` com `DATABASE_URL` local. Ele recusa host que não seja localhost. Rodar a carga de novo regrava, nesses usuários, a matriz antiga do papel.

Para repetir a validação das permissões: `node scripts/local-postgres.mjs`, um banco em `127.0.0.1`, `npx prisma migrate deploy` com `MIGRATION_DATABASE_URL` local, `npx tsx scripts/validar-migracao-permissoes.ts` e `TEST_DATABASE_URL` apontando para esse banco em `npm test`. Se a API local usar outra porta, `LOCAL_API_PORT` faz o Vite encaminhar `/api` para ela. O padrão continua `3001`.

A criação do primeiro acesso no banco remoto continua pelo comando `npm run account`, restrito ao projeto DEV já configurado. A senha temporária não vai para o terminal de log da API.

## Sessões

- Duração de 8 horas, cookie HttpOnly.
- Logout apaga só a sessão atual.
- Troca de senha apaga todas as sessões da conta. É preciso entrar de novo.
- Redefinição pela coordenação faz o mesmo e liga a troca obrigatória.
- Sessão expirada responde como não autenticada.
- Com troca obrigatória, só entram identificação, troca de senha e logout.
