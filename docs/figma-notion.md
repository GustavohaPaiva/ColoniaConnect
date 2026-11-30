# Planejamento Figma e Notion

## Figma

Começar em paralelo com o banco pelo Design System e pelas jornadas de acesso. O primeiro conjunto deve cobrir login, senha temporária, painel por papel, seletor de edição e ausência de vínculo. Criar versões mobile e desktop e variantes para carregamento, erro, vazio, sessão expirada e acesso bloqueado.

- **00 Design System**, **01 Autenticação** e **02 Layout Base**. Variáveis, componentes e estados, navegação, cabeçalho e layout responsivo.
- **03 Dashboard** e **04 Crianças e Turmas**. Painel por papel, ficha, responsáveis, matrícula, espera, turma, capacidade e frequência.
- **05 Operação** e **06 Equipes**. Cronograma, tarefas, ocorrências, recreação, cozinha e compras.
- **07 Financeiro**, **08 Administração**, **09 Relatórios** e **10 Fluxos**. Movimentações, edições, contas, patrocinadores, relatórios e jornadas completas.

Paleta aprovada, também aplicada em `apps/web/src/styles/estilos.css`:

- Azul principal `#2678C8`, escuro `#174F89`, claro `#DCEEFF` e suave `#EFF7FF`.
- Fundo `#F8FAFD`, texto `#243447`, fonte Inter e bordas arredondadas de 12 a 16 px.

Definir os componentes de formulário, botão, card, tabela e diálogo com os mesmos nomes semânticos usados no código. Validar foco, contraste, navegação por teclado e mensagens de erro na revisão de cada fluxo.

## Notion

Organizar uma página central com decisões, matriz de permissões e índice de módulos. Cada ficha relaciona objetivo, regras e campos, rotas, papéis e escopos, links para quadros Figma, estados de tela e critérios de aceite. Usar os estados Proposto, Aprovado, Em implementação e Validado.

- **CC-01 Acessos**. Login, recuperação e troca obrigatória. Validar revogação e estado de senha temporária.
- **CC-02 Edições e equipes**. Vínculo por edição e painel. Validar encerramento e isolamento.
- **CC-03 Crianças, matrículas e turmas**. Cadastro permanente, responsáveis, ordem de espera e última vaga. Validar limites, duplicidade e acesso por turma.
- **CC-04 em diante**. Frequência, agenda, tarefas, ocorrências, alimentação, compras, finanças, comunicação e relatórios.

Usar o mesmo ID do módulo na ficha, no quadro do Figma e na entrega de código. Atualizar os três quando campos, regras ou estados mudarem.
