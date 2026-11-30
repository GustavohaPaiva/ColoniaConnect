# Implementação do ColôniaConnect

Atualizado em 12/11/2026. Este arquivo descreve o que o código faz hoje. Uma tela no Figma não comprova funcionamento.

## Requisito confirmado

As decisões D-13 a D-77 do registro e as regras deste pedido estão refletidas abaixo quando marcadas como implementadas. Gestão de mandato, perfil da enfermeira, retirada formal, alçadas de compra, doações não monetárias, provedor de IA, domínio e hospedagem continuam adiados.

## Funcionalidade implementada

- Login e logout por usuário e senha, sessão de 8 horas, identificação em `/api/v1/auth/me` e troca de senha.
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

## Funcionalidade verificada

No Postgres local isolado, em 12/11/2026:

- `apps/api/src/app.test.ts`: troca obrigatória, isolamento de edição, uma vaga sob concorrência, consulta após encerramento e redefinição que derruba a sessão sem gravar a senha na auditoria.
- `apps/api/src/flows.test.ts`: idade na data da edição, duplicidade que avisa e deixa continuar, ordem da fila, reserva sem ocupar a vaga duas vezes, cozinha sem medicação nem telefone, chamada incompleta, reabertura com justificativa, presença da equipe sem duplicar pessoa, prioridade do cronograma, aprovação intersetorial, compra idempotente, estorno e bloqueio de alteração na edição encerrada.
- Testes de domínio e de permissão, `tsc` e build do Vite.

A verificação visual no navegador está registrada na entrega da conversa. O banco remoto de desenvolvimento não recebeu migração nem reset nesta etapa.

## Pendência

- Provedor de IA, quando houver decisão de contratação. O endpoint de assistência já existe e hoje informa indisponibilidade.
- Critério automático entre cor e gravidade. O aviso é um campo próprio, marcado por quem registra.
- Conflito entre dois setores no mesmo recurso é só sinalizado. Não há precedência inventada.
- Comprovante e logo são opcionais na API. A tela atual ainda não envia o arquivo.
- A edição 2027 já existente no banco remoto, se a migração for aplicada, recebe a data de referência igual à data inicial. A coordenação precisa conferir e salvar 16/01/2027 se a data inicial for outra.

## Decisão adiada

Mandato de quatro anos, enfermeira e administração de medicamento, retirada da criança, alçadas e aprovação de compras, doações de bens, domínio, hospedagem e orçamento.

## Como testar localmente

Não use o `DATABASE_URL` remoto para esta carga. Suba um Postgres local, aplique as migrações com `MIGRATION_DATABASE_URL` apontando para ele e rode a API com esse mesmo endereço. Usuários da carga local, senha `colonia-local-2027`: `coordenacao`, `sala6`, `cozinha`, `compras`, `recreacao`, `financeiro`. `troca.obrigatoria` entra e fica preso na troca de senha. O comando é `npx tsx scripts/seed-local.ts` com `DATABASE_URL` local. Ele recusa host que não seja localhost.

A criação do primeiro acesso no banco remoto continua pelo comando `npm run account`, restrito ao projeto DEV já configurado. A senha temporária não vai para o terminal de log da API.

## Sessões

- Duração de 8 horas, cookie HttpOnly.
- Logout apaga só a sessão atual.
- Troca de senha apaga todas as sessões da conta. É preciso entrar de novo.
- Redefinição pela coordenação faz o mesmo e liga a troca obrigatória.
- Sessão expirada responde como não autenticada.
- Com troca obrigatória, só entram identificação, troca de senha e logout.
