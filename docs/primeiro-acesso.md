# Primeiro acesso

Após migrar o banco, no editor SQL de um **banco de desenvolvimento** ou no `psql`, revise nome e datas da edição e execute o exemplo. Os nomes são ilustrativos. Guarde o UUID retornado de `volunteer_id`.

```sql
WITH edition AS (
  INSERT INTO colonia.editions (id, year, name, start_date, end_date, status)
  VALUES (gen_random_uuid(), 2027, 'Edição de teste', DATE '2027-01-10', DATE '2027-01-15', 'ACTIVE')
  RETURNING id
), volunteer AS (
  INSERT INTO colonia.volunteers (id, full_name)
  VALUES (gen_random_uuid(), 'Coordenação de teste')
  RETURNING id
)
INSERT INTO colonia.edition_assignments (edition_id, volunteer_id, role)
SELECT edition.id, volunteer.id, 'COORDINATION' FROM edition CROSS JOIN volunteer
RETURNING edition_id, volunteer_id;
```

Na raiz do projeto, escolha um usuário e substitua os marcadores abaixo. O exemplo usa zsh. Digite uma senha temporária de pelo menos 15 caracteres no prompt, que oculta a entrada.

```sh
read -rs 'senha_colonia?Senha temporária: '
printf '\n'
printf '%s' "$senha_colonia" | npm run account -- create USUARIO UUID_DO_VOLUNTARIO
unset senha_colonia
```

Entre com a conta criada, troque a senha temporária e entre novamente. O painel deve exibir a edição vinculada. A conta tem acesso apenas às edições ativas em que possui vínculo ativo.

## Redefinição na tela

A coordenação geral, já autenticada, redefine a senha na tela Equipe. A senha temporária aparece uma vez, as sessões da conta são encerradas e o próximo login exige a troca. O comando abaixo continua sendo o caminho para criar a primeira conta e para recuperação quando ninguém da coordenação consegue entrar. Ele só aceita o projeto DEV já configurado e não deve ser apontado para outro banco só para fazer teste passar.

## Recuperação pela coordenação

Após verificar a identidade da pessoa pelo procedimento interno, um operador autorizado executa o mesmo fluxo de entrada oculta com `npm run account -- reset USUARIO`. O comando atualiza a senha, revoga todas as sessões e exige a troca no próximo login. A auditoria registra a conta alvo, a ação e o horário. Até existir um fluxo administrativo autenticado, a identificação nominal do operador depende dos controles de acesso ao terminal.

## Conta DEV existente: diagnóstico e login seguro

A conta `coordenacao.geral` já existe para o voluntário
`b9f3d13c-ba0d-4ef0-bd00-53f801e835ff`. Não repita `create` e não redefina
sua senha apenas para testar o acesso. O comando agora retorna `ACCOUNT_EXISTS`
antes de consumir uma senha quando o nome já está cadastrado.

Para validar UUID, conta ativa e vínculo com uma edição ativa sem ler credenciais:

```sh
npm run account -- status coordenacao.geral b9f3d13c-ba0d-4ef0-bd00-53f801e835ff
```

Para testar o login real usando a senha atual, execute em seu terminal:

```sh
npm run account:verify
```

A entrada fica oculta. A senha é enviada ao processo por stdin, nunca por argumento,
arquivo ou variável de ambiente. O verificador usa os endpoints reais da aplicação
com o banco configurado, confirma a barreira de troca obrigatória e encerra a
sessão criada. Ele não altera a senha. Para concluir a troca, execute `npm run dev`,
abra `http://localhost:5173`, entre, defina uma senha diferente e entre novamente.

Os diagnósticos exibem apenas códigos permitidos; nunca mensagens completas de
Prisma/Postgres, metadados, hashes, URLs ou pilhas. `P2002` indica conflito de
unicidade, `P2003` vínculo inválido e `P2025` registro inexistente. Não há registro
do erro original que permita atribuir um código à tentativa antiga com certeza.

### Origem do formulário local

O frontend fixou a porta 5173. `APP_ORIGIN` deve ser exatamente
`http://localhost:5173`; a configuração local anterior em 5177 bloqueava o POST de
login com 403 antes de validar credenciais. Após alterar `.env`, reinicie a API.
O teste de origem usa payload vazio: 400 na origem correta e 403 em outra origem.
Isso valida o encaminhamento e a proteção, mas não substitui testar credenciais.
