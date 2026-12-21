# Permissões

O catálogo vigente está em `packages/shared/src/permissions.ts`. O cargo identifica a função e o vínculo original (turma ou equipe). Ele não concede, por si, o acesso aos módulos. Cada concessão é individual, vale para uma edição e é conferida no servidor a cada requisição.

Quem entra no sistema: coordenação geral, coordenador de turma, cozinha, compras, recreação e financeiro. Monitor e os demais voluntários continuam cadastrados sem login. Coordenador novo recebe senha temporária e troca obrigatória no primeiro acesso, e só enxerga as concessões gravadas. A coordenação geral recebe o catálogo inteiro por cálculo; essas concessões não são gravadas e não podem ser editadas.

A abrangência separa a ação dos dados: a própria turma ou equipe, turmas específicas, equipes específicas, ou todas as da edição. Um acesso extra não altera o vínculo original. Quem administra permissões não concede mais do que possui, não amplia as próprias e não altera a coordenação geral. A mudança fica em `audit_logs.details`.

A migração `20261216210000_edition_permissions` copia, uma única vez, o acesso que cada papel já tinha, exceto a coordenação geral. Nessa cópia, `presentations:read` fica com a abrangência da edição inteira, porque o quadro de apresentações era visível por completo para quem podia lê-lo. `schedule:read` permanece na própria turma ou equipe. A coordenação geral não recebe linhas: o catálogo dela continua calculado.

Quem já tem qualquer concessão gravada permanece com essa seleção se o arquivo de migração for encontrado de novo. O Prisma registra a migração e não executa o arquivo outra vez. O INSERT manual, depois de gravar ou revogar acessos, devolveria a matriz antiga a todo vínculo que estivesse com zero linhas, inclusive a uma revogação completa.

Voluntário criado depois da migração começa sem concessões de módulo. A coordenação geral segue com o catálogo calculado. Coordenador de turma, cozinha, compras, recreação e financeiro criados depois da migração também entram sem módulos, até uma concessão ser gravada. Os vínculos desses papéis que já existiam na hora da migração conservam a cópia.

A matriz antiga só entra quando a consulta às concessões devolve o erro P2021 nomeando `edition_permissions` ou `EditionPermission`, e `SELECT to_regclass('colonia.edition_permissions')` confirma que a tabela não existe. Erro nas tabelas de turma ou equipe, erro genérico, falha dessa confirmação e tabela já existente seguem sem a matriz antiga. Lista gravada vazia significa nenhum módulo. Na ausência confirmada da tabela, a listagem de edições de quem não é coordenação fica vazia, e o aviso a destinatários extras fica sem esses destinatários. A coordenação continua avisada pelo cargo.

`access:manage` continua no catálogo e vale para a edição inteira. A tela e as rotas que escolhiam o coordenador da turma e gravavam a matriz foram removidas. O teto de quem administra permanece nas regras de concessão: não concede o que não possui e não amplia as próprias permissões.

Coordenação geral com vínculo ativo em qualquer edição administra o catálogo de edições. Um delegado administra a edição em que a permissão foi gravada. Delegado não redefine senha de coordenação, não desativa essa conta e não cria outra coordenação geral. O cargo permanente `users.general_coordination` permanece depois do encerramento e permite criar a próxima edição. Ele não abre módulos, turmas nem organização de outra edição, nem de uma edição encerrada. O acesso operacional continua exigindo `edition_access` ativo naquela edição. Uma linha revogada não volta a valer por causa do cargo.

Pedido de tarefa para outra turma ou equipe, feito por quem tem `tasks:write`, nasce aguardando aprovação. Concluir e reabrir continuam dentro da abrangência gravada.

Ocorrências de criança exigem `occurrences:read` e a abrangência da turma. `children:read` sozinha abre a ficha e não devolve o histórico de ocorrências. O relatório operacional inclui ocorrências só quando essa leitura existe; o rótulo da tela acompanha essa regra.

Observações da ficha do voluntário usam `volunteers:read` para ler e `volunteers:write` para registrar. Ocorrências de voluntário não entram na matriz: só a coordenação geral com `edition_access.kind = COORDINATION` ativo naquela edição lê e registra. A listagem do cadastro e o histórico da ficha ficam restritos às edições em que a pessoa tem acesso ativo e `volunteers:read`. Contagem, prévia de exclusão e auditoria não devolvem título nem texto confidencial.

A cópia de permissões replica só o que o ator pode conceder, na edição de destino, e só a partir de um acesso ativo. Delegado não amplia as próprias concessões, não altera a coordenação geral e não atravessa outra edição. A gravação das permissões trava o acesso da pessoa na mesma transação.

## Validação em 17/12/2026

O banco usado foi o descartável `colonia_permissoes`, em `127.0.0.1:55432`. Naquela data, o banco remoto ainda não tinha esta migração. Em 18/12/2026 a leitura do projeto Supabase `colonia-connect-dev` mostrou a migração já registrada. O detalhe está em [Publicação](publicacao.md).

- `npx tsx scripts/validar-migracao-permissoes.ts` confirmou a cópia dos sete papéis, zero linhas para a coordenação, vínculo criado depois da cópia sem concessões, e seleção parcial que um segundo INSERT não amplia.
- `npm test`, com `TEST_DATABASE_URL` nesse banco, aprovou 35 arquivos. O TypeScript da raiz e de `apps/web` compilou sem erro.
- A suíte cobre voluntário novo sem módulos, teto do delegado, proteção da conta de coordenação, recorte de turma na ficha, nas apresentações e no relatório de ocorrências, e resumo financeiro conforme a concessão.
- A prova no navegador da matriz dentro da turma referia-se à tela de coordenação removida em seguida. Ela não descreve a interface atual.

## Publicação

A ordem antiga, que publicava o código antes da migração de permissões, não vale mais. A API atual lê `users.general_coordination`, `edition_access` e `edition_permissions`. Sem essas estruturas, a identificação da sessão falha. O banco remoto já tem as migrações até `20261218180000_edition_close_and_access_authority`. Faltam `20261221120000_volunteer_notes_and_history` e `20261221130000_staff_attendance_change_fks`, e elas precisam entrar antes do processo novo da API. O procedimento, o backup e a recuperação estão em [Publicação](publicacao.md).

A conta de execução é a dona das tabelas no banco remoto atual, o papel `postgres`. `anon` e `authenticated` não têm SELECT em `colonia.users` nem nas tabelas novas. A escrita em `audit_logs.details` já existe.

## Pendências desta entrega

- Cozinha, compras, recreação, financeiro e coordenador de turma novos ficam sem módulos até as concessões serem gravadas.
- `access:manage` alcança a edição inteira. O limite prático é o teto de quem administra.
- Coordenação geral com vínculo ativo administra o catálogo de edições e as operações de conta que o código marca como globais. O cargo permanente, sozinho, cria a próxima edição e não opera outra edição nem uma edição encerrada. A conta de outra coordenação continua protegida contra delegados.
- Consulta de matrícula fora das turmas do acesso responde 403. A mensagem antiga, que revelava vínculo com outra turma, saiu.
- `GET /teams`, para quem tem `tasks:read`, devolve os nomes de todas as equipes da edição.
- Quem lê a criança da própria turma ainda vê os campos de cuidado dessa ficha. O histórico de outras edições exige `children:registry`. O histórico de ocorrências exige `occurrences:read` na turma correspondente.
- Ocorrências de voluntário não aparecem para quem só tem `volunteers:read`.
- Rodar de novo a carga local (`npx tsx scripts/seed-local.ts`) regrava, nos usuários locais, a matriz antiga do papel.

## Contas

A coordenação geral cria voluntários e, entre eles, outra coordenação geral. Um delegado com `people:write` cria os demais papéis e recebe 403 ao tentar criar coordenação. Conta nova nasce sem concessões de módulo. Monitor continua sem usuário. Redefinir senha e desativar conta de quem tem vínculo ativo de coordenação exigem um ator que também seja coordenação geral.

A identidade de banco usada no desenvolvimento é `postgres`. Separe operação, rotina administrativa e migração antes de liberar outros ambientes. Mantenha o schema `colonia` fora da Data API, sem USAGE nem SELECT em `colonia.users` para `anon` e `authenticated`.

# Histórico da matriz inicial

O texto abaixo registra a matriz antiga, substituída pelas concessões individuais. Ele não descreve mais o comportamento em execução.

As rotas operacionais exigem sessão válida, senha definitiva, edição ativa e vínculo ativo com a edição solicitada. O servidor consulta o papel no banco. A interface usa os papéis apenas para apresentação.

## Implementado

- **Coordenação** (`COORDINATION`) e **Matrículas** (`REGISTRATION`) podem listar as turmas, consultar as matrículas da edição em páginas de 25 registros e confirmar matrículas em espera nessa edição. A listagem retorna apenas nome da criança, estado da matrícula, turma e data de inscrição. O cursor deve pertencer à edição autorizada.
- **Recreação** (`RECREATION`) pode listar apenas a própria turma. Sem turma atribuída, recebe uma lista vazia.
- **Cozinha** (`KITCHEN`), **Compras** (`PURCHASING`) e **Financeiro** (`FINANCE`) podem visualizar seus vínculos ativos no painel. As rotas atuais de turmas e matrículas recusam esses papéis.
- Edições encerradas preservam os vínculos históricos e encerram o acesso operacional. A ausência de permissão explícita resulta em bloqueio.

## Em especificação

- Coordenação gerencia edições, equipes, vínculos e contas. A gestão inicial de contas acontece pelo operador autorizado, via terminal. O histórico e a auditoria terão acesso específico.
- Matrículas gerencia cadastros, responsáveis, fila e enturmação no escopo da edição. A confirmação já está disponível na API.
- Recreação registra frequência e ocorrências na própria turma. Campos de ficha e ocorrências precisam de projeções distintas, com acesso adicional por necessidade.
- Cozinha gerencia cardápios e refeições, com informações estritamente necessárias à preparação. Compras gerencia solicitações e pedidos. Financeiro gerencia movimentações e categorias. Escopos de aprovação, relatórios, exportação e eventuais exceções ficam para revisão por módulo.
