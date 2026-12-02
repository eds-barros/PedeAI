# PedeAI — API

API NestJS (Fastify) no pacote `apps/api` (`@pedeai/api`). O contrato da Sprint 1 está em [docs/decisoes-sprint1.md](docs/decisoes-sprint1.md). A documentação do monorepo está no [README da raiz](../../README.md). Para subir sem Docker no Windows, use [docs/windows-sem-docker.md](../../docs/windows-sem-docker.md).

O schema Prisma está em `apps/api/prisma` (schema, migrations e seed).

## Stack

NestJS 11, Fastify, Prisma 6.19, PostgreSQL, JWT de acesso (15 min) e refresh opaco (7 dias, hash SHA-256). Nest 12 é só ESM e o Jest deste repositório carrega CommonJS.

O CI e o Dockerfile instalam este pacote com `npm ci` a partir de `package-lock.json`. O web, na raiz, usa pnpm.

## Módulos

Registrados em `src/app.module.ts`. O prefixo global é `api/v1` (`src/app.setup.ts`).

| Módulo | Pasta | Rotas |
| --- | --- | --- |
| Saúde | `src/health` | `GET /api/v1/health` devolve `{"status":"ok"}` |
| Auth | `src/modules/auth` | `POST /api/v1/auth/login`, `refresh`, `logout`, `forgot-password`, `reset-password`; `PATCH /api/v1/auth/change-password`; `POST /api/v1/auth/switch-company`; `GET /api/v1/me` |
| Empresas | `src/modules/empresas` | `GET` e `PATCH /api/v1/companies/current` |
| Usuários | `src/modules/usuarios` | `GET` e `POST /api/v1/users`; `GET` e `PATCH /api/v1/users/:id`; `PATCH /api/v1/users/:id/status` |
| Papéis | `src/modules/papeis` | `GET /api/v1/roles` |

Não há módulo HTTP de categoria, produto, adicional, mesa, cliente, fornecedor, forma de pagamento ou setor. A revisão do Swagger desses cadastros e o formato do CSV de produtos estão pendentes em [docs/sprint2-pendencias.md](../../docs/sprint2-pendencias.md).

## Porta, Swagger e saúde

`src/main.ts` lê `PORT` do `ConfigService` e, se faltar, usa 3000. O processo escuta em `0.0.0.0` (`app.listen(porta, '0.0.0.0')`).

| Caminho | O que é |
| --- | --- |
| `/api/v1` | Prefixo das rotas |
| `/api/docs` | Swagger UI. A UI não sobe quando `NODE_ENV=test` |
| `GET /api/v1/health` | Saúde. Corpo `{"status":"ok"}` |

No Compose, o host publica a porta 3000. Swagger: `http://localhost:3000/api/docs`.

## Variáveis

`ConfigModule` carrega `.env.test` quando `NODE_ENV=test` e `.env` nos outros casos. `validarAmbiente` (`src/config/ambiente.ts`) recusa a subida se faltar alguma destas:

| Variável | Regra no código |
| --- | --- |
| `DATABASE_URL` | Obrigatória, sem padrão |
| `JWT_ACCESS_SECRET` | Obrigatória, 16 caracteres ou mais |
| `CORS_ORIGIN` | Obrigatória, sem padrão. String vazia aborta a subida |

As demais têm padrão em `validarAmbiente` quando o processo não as define:

| Variável | Padrão no código | No `.env.example` e no Compose |
| --- | --- | --- |
| `PORT` | `3000` | `3000` |
| `JWT_ACCESS_TTL` | `15m` | `15m` |
| `JWT_REFRESH_TTL_DAYS` | `7` | `7` |
| `LOG_LEVEL` | `info` | `info` |
| `APP_URL` | `http://localhost:3001` | `http://localhost:3001` |
| `NODE_ENV` | `development` | `development` no exemplo; `test` em `.env.test` |
| `LOGIN_MAX_FALHAS_EMAIL` | `5` | `50` no exemplo e no Compose |
| `LOGIN_MAX_FALHAS_IP` | `20` | `200` no exemplo e no Compose |
| `LOGIN_JANELA_MIN` | `15` | `15` |

`NODE_ENV` não é obrigatória: se ausente, o validador grava `development`. O seed recusa só o valor `production`. O adaptador de e-mail usa memória em `test`, SMTP em `production` e log nos outros valores.

`CORS_ORIGIN` aceita várias origens separadas por vírgula (`app.setup.ts` faz split, trim e descarta vazios). Se a lista contém `*`, o CORS fica aberto (`origin: true`) em qualquer `NODE_ENV`. O comentário de `.env.example` pede para usar `*` só em desenvolvimento; o código não impõe isso.

`APP_URL` entra no link do e-mail de redefinição: `${APP_URL}/redefinir-senha?token=...` (`auth.service.ts`). O padrão do código é `http://localhost:3001`.

`SEED_ON_START` não é lida pelo Nest. O `CMD` do Dockerfile roda `prisma db seed` só quando o valor é `true`. O Compose define `true`.

SMTP (`SMTP_HOST`, `SMTP_PORT` padrão 587, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` padrão `nao-responda@pedeai.local`) só é usado com `NODE_ENV=production`. Sem `SMTP_HOST`, o adaptador registra um aviso e não envia.

O exemplo versionado é [`.env.example`](.env.example). A linha do banco nesse arquivo é:

```text
DATABASE_URL=postgresql://usuario:senha@localhost:5432/pedeai?schema=public
```

`usuario` e `senha` são placeholders. O Compose, `.env.test` e o README da raiz usam usuário `pedeai`, senha `pedeai` e banco `pedeai` (o e2e usa `pedeai_test`).

### Outra porta

Se a 3000 estiver ocupada, altere `PORT` no `.env` (ou exporte `PORT` no processo antes do `start:dev`). O navegador continua em `http://localhost:3001`, então `CORS_ORIGIN` permanece `http://localhost:3001`. Quem muda é `NEXT_PUBLIC_API_URL` no web. O jeito de gravar isso (shell, `.env.local` ou `.env.development.local`) está em [apps/web/README.md](../web/README.md) e depende do [PR #5](https://github.com/eds-barros/PedeAI/pull/5), ainda fora da main. No Windows, os comandos estão em [docs/windows-sem-docker.md](../../docs/windows-sem-docker.md).

`CORS_ORIGIN` muda quando a origem do navegador muda. O script `dev` do web fixa a porta 3001 (`next dev --port 3001`). Se essa porta mudar, atualize `CORS_ORIGIN` e também `APP_URL`, porque o link de redefinição usa `APP_URL`.

## Subir com Docker

Na raiz do repositório:

```bash
docker compose up --build
```

Sobe o Postgres 16 e a API. O serviço `web` só entra com o profile `web` (a pasta `apps/web` já está na main):

```bash
docker compose --profile web up --build
```

A API fica em `http://localhost:3000`. Com o profile, o web fica em `http://localhost:3001` e a imagem recebe `NEXT_PUBLIC_API_URL=http://localhost:3000/api/v1`.

O container roda `prisma migrate deploy`. O seed roda porque `SEED_ON_START=true` e recusa `NODE_ENV=production`.

## Sem Docker

Na máquina, com o Postgres acessível:

```bash
cd apps/api
cp .env.example .env
```

Aponte `DATABASE_URL` para o Postgres. Contra o Postgres do Compose, a partir do host:

```text
postgresql://pedeai:pedeai@localhost:5432/pedeai?schema=public
```

`JWT_ACCESS_SECRET` precisa ter pelo menos 16 caracteres. `CORS_ORIGIN` não pode ficar vazio. O exemplo traz os dois preenchidos.

```bash
npm ci
npx prisma migrate deploy
npx prisma db seed
npm run start:dev
```

`npm run seed` é o mesmo `prisma db seed` (`tsx prisma/seed.ts`). O seed é idempotente e aborta com `Seed abortado: NODE_ENV=production.`

No Windows, os comandos de PowerShell (Postgres portátil, corepack, `.env` e a porta alternativa) estão em [docs/windows-sem-docker.md](../../docs/windows-sem-docker.md).

## Testes

Scripts de `package.json`:

```bash
cd apps/api
npm run lint
npm test
npm run test:cov
npm run test:e2e
npm run test:qa
npm run build
```

| Script | O que faz |
| --- | --- |
| `lint` | ESLint em `src/**/*.ts`, `test/**/*.ts` e `prisma/seed.ts`, com `--max-warnings 0` |
| `test` | Jest unitário (`jest.config.cjs`) |
| `test:cov` | O mesmo, com cobertura mínima de 70% em `src/modules/auth`, `empresas`, `usuarios`, `papeis` e `src/common/tenant` |
| `test:e2e` | Jest em `test/jest-e2e.json`, `--runInBand` |
| `test:qa` | Jest em `test/qa/jest-qa.json`, `--runInBand` |
| `build` | `prebuild` roda `prisma generate`; `nest build` |
| `prisma:migrate` | `prisma migrate deploy` |
| `seed` | `prisma db seed` |

O e2e e a suíte de QA usam `DATABASE_URL` de `.env.test`: Postgres em `127.0.0.1:5432`, usuário e senha `pedeai`, banco `pedeai_test`. O `globalSetup` (`test/global-setup.ts`) cria o banco se faltar e só executa `prisma migrate reset --force` quando o nome termina em `_test`. Qualquer outro nome aborta com `Recusando prisma migrate reset`. Cada arquivo trunca as tabelas antes de rodar.

`npm run test:qa` cobre auth, isolamento, permissões e seed. O processo de QA fixa `LOGIN_MAX_FALHAS_EMAIL=5`, `LOGIN_MAX_FALHAS_IP=20` e `LOGIN_JANELA_MIN=15`, para o 429 não depender dos tetos do `.env.example`.

## Credenciais do seed

Copiadas de `prisma/seed.ts`. Senhas com letra e número. A empresa ativa inicial de `multi@pedeai.local` é a pizzaria (`ultimaEmpresaId`).

| E-mail | Senha | Empresa | Papel |
| --- | --- | --- | --- |
| admin.pizzaria@pedeai.local | PizzariaAdmin1 | Pizzaria Bella Napoli | ADMIN |
| gerente.pizzaria@pedeai.local | PizzariaGerente1 | Pizzaria Bella Napoli | GERENTE |
| caixa.pizzaria@pedeai.local | PizzariaCaixa1 | Pizzaria Bella Napoli | CAIXA |
| garcom.pizzaria@pedeai.local | PizzariaGarcom1 | Pizzaria Bella Napoli | GARCOM |
| cozinha.pizzaria@pedeai.local | PizzariaCozinha1 | Pizzaria Bella Napoli | COZINHA |
| admin.lanchonete@pedeai.local | LanchoneteAdmin1 | Lanchonete do Zé | ADMIN |
| gerente.lanchonete@pedeai.local | LanchoneteGerente1 | Lanchonete do Zé | GERENTE |
| caixa.lanchonete@pedeai.local | LanchoneteCaixa1 | Lanchonete do Zé | CAIXA |
| garcom.lanchonete@pedeai.local | LanchoneteGarcom1 | Lanchonete do Zé | GARCOM |
| cozinha.lanchonete@pedeai.local | LanchoneteCozinha1 | Lanchonete do Zé | COZINHA |
| multi@pedeai.local | MultiEmpresa1 | Pizzaria (garçom) e Lanchonete (gerente) | os dois |

O seed também grava categorias e produtos (tabela na raiz do README). Não há rota HTTP para lê-los.

Quem tenta mudar o próprio papel ou desativar o próprio vínculo recebe 403, inclusive o último Admin. Essa checagem vem antes da regra do último Admin. O 409 fica como defesa: só quando outro ator fosse desativar ou rebaixar o último Admin ativo.

O rate limit do login conta só falhas. O contador fica em memória nesta instância.

## Modelo

Tabelas em `prisma/schema.prisma`: `Empresa`, `Usuario` (`senhaHash`, `ativo`, `ultimaEmpresaId`), `UsuarioEmpresa`, `Sessao` (`empresaAtivaId`), `RefreshToken`, `TokenRedefinicaoSenha`, `Categoria`, `Produto`, `Pedido`, `ItemPedido`, `Caixa`, `MovimentoCaixa`. Papéis: `ADMIN`, `GERENTE`, `CAIXA`, `GARCOM`, `COZINHA`. `FormaPagamento` é enum de `MovimentoCaixa`, sem cadastro próprio.
