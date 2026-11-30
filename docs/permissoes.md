# Permissões

A matriz vigente está no código em `apps/api/src/permissions.ts` e no registro `docs/implementacao.md`. O servidor consulta o papel no banco. Ocultar botão não autoriza a operação.

Papéis com acesso: coordenação geral, coordenador de turma, cozinha, compras, recreação e financeiro. `MONITOR` e o papel antigo `REGISTRATION` não têm permissões operacionais.

Coordenador de turma fica na própria turma. Cozinha não lê ficha, medicação, responsáveis nem ocorrências. Financeiro e coordenação estornam. Compras registra a compra, que já é a saída. Tarefa entre setores só executa depois da aprovação da coordenação.

# Histórico da matriz inicial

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

## Revisão da administração inicial

Apenas uma conta e um vínculo ativo de coordenação foram encontrados no DEV em
11/11/2026. Isso é o estado dos dados, não uma garantia de administrador único no
código. `COORDINATION` é um papel por edição; não equivale a administrador global.
Não há endpoint que crie contas ou promova coordenadores pela interface.

A criação e a recuperação de contas continuam restritas ao operador do terminal.
Antes de implementar gestão administrativa, definir uma identidade administrativa
explícita e impedir que gestão de matrículas permita promover contas ou mudar
vínculos. A identidade de banco atualmente usada no DEV é `postgres`; separar
operação, rotina administrativa e migração antes de liberar outros ambientes.
A consulta anterior confirmou ausência de USAGE em `colonia` e SELECT em
`colonia.users` para `anon` e `authenticated`; manter o schema fora da Data API.
