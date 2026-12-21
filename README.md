# ColôniaConnect

Base do sistema de gestão da colônia por edição. A interface inicial inclui login, troca de senha temporária e lista de edições ativas. A API já verifica vínculos para consultar turmas e confirmar matrículas. As telas operacionais entram nos próximos módulos.

## Rodar localmente

Use Node.js 24, npm e um PostgreSQL local ou um banco de desenvolvimento autorizado. A instalação usa o arquivo de versões do projeto.

```sh
npm ci
cp .env.example .env
```

Preencha `DATABASE_URL` com a conexão do banco de desenvolvimento. Use `MIGRATION_DATABASE_URL` se o usuário de migração tiver uma conexão separada. As duas variáveis são exclusivas do servidor.

```sh
npm run db:deploy
npm run check
npm run dev
```

A interface abre em `http://localhost:5173`. O Vite encaminha `/api` para o Fastify, que escuta em `127.0.0.1:3001` por padrão. Em desenvolvimento, se alterar a origem do frontend, atualize `APP_ORIGIN` para a origem exata.

Para criar os primeiros vínculos e a conta de coordenação, siga [Primeiro acesso](docs/primeiro-acesso.md). O projeto começa com o banco vazio.

## Verificação

- `npm run build` gera o cliente Prisma, verifica o TypeScript e compila a interface.
- `npm test` executa os testes da matriz. Com `TEST_DATABASE_URL` apontando para um PostgreSQL **descartável e já migrado**, também verifica sessão, isolamento de edição, disputa pela última vaga e as concessões por edição. O teste cria dados sintéticos e deixa os registros nesse banco.
- `GET /api/v1/health` verifica se o processo responde. A integração com PostgreSQL é exercitada pelo teste de API.

O banco remoto já recebeu as migrações até `20261218180000_edition_close_and_access_authority`. As pendentes são `20261221120000_volunteer_notes_and_history` e `20261221130000_staff_attendance_change_fks`, e elas entram antes da API nova. A ordem, o backup e a recuperação estão em [Publicação](docs/publicacao.md). `npm run db:deploy` aplica as migrações pendentes do `DATABASE_URL` ou de `MIGRATION_DATABASE_URL` que estiverem no ambiente. Não aponte esse comando ao banco oficial sem o backup e a ordem descritos nesse documento.

## Documentação

- [Arquitetura e segurança](docs/arquitetura.md)
- [Matriz de permissões](docs/permissoes.md)
- [Primeiro acesso e recuperação](docs/primeiro-acesso.md)
- [Planejamento Figma e Notion](docs/figma-notion.md)
- [O que está implementado](docs/implementacao.md)
- [Publicação](docs/publicacao.md)
