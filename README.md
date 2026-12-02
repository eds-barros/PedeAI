# PedeAI

SaaS multi-empresa para lanchonetes e restaurantes (PDV, KDS e painel).

Monorepo pnpm (Node.js 22 ou mais, pnpm 10.33.4):

- `apps/web` — frontend Next.js desta sprint. Detalhe em [apps/web/README.md](apps/web/README.md).
- `apps/api` — API NestJS (Fastify, Prisma, PostgreSQL). Detalhe em [apps/api/README.md](apps/api/README.md).

Contrato que o frontend usa: [docs/api-contract-frontend.md](docs/api-contract-frontend.md). Tokens visuais (Praça): [docs/design-system-praca.md](docs/design-system-praca.md). Arquitetura, status e Swagger: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md), [docs/STATUS.md](docs/STATUS.md), [docs/API.md](docs/API.md).

## Subir só a API

Na raiz, o arquivo é `docker-compose.yml`. Sem profile, sobem o Postgres e a API. O serviço `web` fica de fora.

```bash
docker compose up --build
```

| Serviço | O que faz |
| --- | --- |
| `postgres` | Postgres 16. Usuário, senha e banco `pedeai`. Porta 5432. |
| `api` | Build de `./apps/api`. Na subida: `prisma migrate deploy`, depois `prisma db seed` porque `SEED_ON_START=true`, depois a API na porta 3000. |

Swagger: [http://localhost:3000/api/docs](http://localhost:3000/api/docs)

Saúde: `GET http://localhost:3000/api/v1/health` devolve `{"status":"ok"}`.

## Subir API e web

O profile `web` inclui o serviço `web` (build de `./apps/web`). O container escuta na porta 3000 e o Compose publica no host em **3001**. `NEXT_PUBLIC_API_URL` é gravado na imagem como `http://localhost:3000/api/v1`.

```bash
docker compose --profile web up --build
```

O navegador abre [http://localhost:3001](http://localhost:3001). A API continua em [http://localhost:3000](http://localhost:3000).

## Web em desenvolvimento, sem o container do frontend

Na raiz:

```bash
pnpm install
pnpm --filter web dev
```

O `dev` sobe o web em [http://localhost:3001](http://localhost:3001) falando com a API em `http://localhost:3000/api/v1`. O `CORS_ORIGIN` da API é `http://localhost:3001`. Para rodar sem a API, defina `NEXT_PUBLIC_API_MOCK=true` (o MSW no navegador). O padrão é a API real.

Variáveis do web, em [apps/web/.env.example](apps/web/.env.example):

| Variável | Exemplo | Função |
| --- | --- | --- |
| `NEXT_PUBLIC_API_URL` | `http://localhost:3000/api/v1` | Base da API com o prefixo `/api/v1`, sem barra no final. Se a variável faltar, `apps/web/src/lib/env.ts` usa `http://localhost:3000/api/v1`. |
| `NEXT_PUBLIC_API_MOCK` | `false` | `true` liga o mock e dispensa a API. |

PDV, KDS, cardápio, pedidos e relatórios têm página, mas ficam fora do menu enquanto `UNRELEASED_MODULES_VISIBLE` em `apps/web/src/lib/permissions.ts` for `false`. Essas páginas são placeholder. Não há rota HTTP de pedido, caixa ou KDS na API.

## API sem o container

Com o Postgres no ar:

```bash
cd apps/api
cp .env.example .env
```

Contra o Postgres do Compose, na máquina host, `DATABASE_URL` fica:

```text
postgresql://pedeai:pedeai@localhost:5432/pedeai?schema=public
```

`JWT_ACCESS_SECRET` precisa ter pelo menos 16 caracteres. `CORS_ORIGIN` não pode ficar vazio.

```bash
npm ci
npx prisma migrate deploy
npm run seed
npm run start:dev
```

O seed recusa `NODE_ENV=production`. É idempotente.

O arquivo que o Nest lê é `apps/api/.env`. [apps/api/.env.example](apps/api/.env.example) é a lista que prevalece (inclui `SEED_ON_START`, lida só pelo CMD do Dockerfile). Não há `.env.example` na raiz: seria cópia desse arquivo. O Compose não lê o exemplo; ele injeta as variáveis do serviço `api`.

## Credenciais do seed

Copiadas de `apps/api/prisma/seed.ts`. Cada papel existe nas duas empresas. `multi@pedeai.local` entra como garçom na pizzaria (empresa ativa) e gerente na lanchonete.

| Empresa | Papel | E-mail | Senha |
| --- | --- | --- | --- |
| Pizzaria Bella Napoli | ADMIN | admin.pizzaria@pedeai.local | PizzariaAdmin1 |
| Pizzaria Bella Napoli | GERENTE | gerente.pizzaria@pedeai.local | PizzariaGerente1 |
| Pizzaria Bella Napoli | CAIXA | caixa.pizzaria@pedeai.local | PizzariaCaixa1 |
| Pizzaria Bella Napoli | GARCOM | garcom.pizzaria@pedeai.local | PizzariaGarcom1 |
| Pizzaria Bella Napoli | COZINHA | cozinha.pizzaria@pedeai.local | PizzariaCozinha1 |
| Lanchonete do Zé | ADMIN | admin.lanchonete@pedeai.local | LanchoneteAdmin1 |
| Lanchonete do Zé | GERENTE | gerente.lanchonete@pedeai.local | LanchoneteGerente1 |
| Lanchonete do Zé | CAIXA | caixa.lanchonete@pedeai.local | LanchoneteCaixa1 |
| Lanchonete do Zé | GARCOM | garcom.lanchonete@pedeai.local | LanchoneteGarcom1 |
| Lanchonete do Zé | COZINHA | cozinha.lanchonete@pedeai.local | LanchoneteCozinha1 |
| Pizzaria (GARCOM) e Lanchonete (GERENTE) | os dois | multi@pedeai.local | MultiEmpresa1 |

### Login

```bash
curl -sS -X POST http://localhost:3000/api/v1/auth/login \
  -H 'content-type: application/json' \
  -d '{"email":"admin.pizzaria@pedeai.local","password":"PizzariaAdmin1"}'
```

A resposta traz `accessToken`, `refreshToken`, `user`, `companies` e `activeCompanyId`. Senha errada devolve 401 com a mensagem «E-mail ou senha inválidos.»

No mock do web, o token `demo-reset` redefine a senha do admin da pizzaria em [http://localhost:3001/redefinir-senha?token=demo-reset](http://localhost:3001/redefinir-senha?token=demo-reset). Na API real o link sai no log do processo (`APP_URL` + `/redefinir-senha?token=`).

## Testes

API, dentro de `apps/api`:

```bash
cd apps/api
npm test
npm run test:cov
npm run test:e2e
npm run test:qa
npm run build
```

`npm test` são os unitários. `test:cov` exige 70% em `src/modules/auth`, `empresas`, `usuarios`, `papeis` e `src/common/tenant`.

`npm run test:e2e` e `npm run test:qa` usam o `globalSetup` de `apps/api/test/global-setup.ts`. Ele lê `apps/api/.env.test` (banco `pedeai_test` em `127.0.0.1:5432`, usuário e senha `pedeai`), cria o banco se faltar e só então roda `prisma migrate reset --force`. O reset é recusado se o nome do banco não terminar em `_test`. Cada arquivo trunca as tabelas antes de rodar. O QA está em `apps/api/test/qa` e não substitui `npm test` nem `npm run test:e2e`. O processo de QA fixa `LOGIN_MAX_FALHAS_EMAIL=5`, `LOGIN_MAX_FALHAS_IP=20` e `LOGIN_JANELA_MIN=15`. Passo a passo: [apps/api/test/qa/README.md](apps/api/test/qa/README.md).

Web, na raiz:

```bash
pnpm --filter web lint
pnpm --filter web typecheck
pnpm --filter web test
pnpm --filter web build
```

## Stack

API: NestJS 11, Fastify, Prisma 6.19, PostgreSQL 16, JWT, bcrypt. Pacote `@pedeai/api`.

Web: Next.js 16, React 19, TypeScript, Tailwind CSS 4. Pacote `web`.

## Estrutura

```
.
├── CONTRIBUTING.md
├── README.md
├── docker-compose.yml
├── package.json
├── pnpm-workspace.yaml      # apps/*
├── apps/api/                # API, Prisma, seed, testes e QA
├── apps/web/                # frontend
└── docs/
    ├── API.md
    ├── ARCHITECTURE.md
    ├── STATUS.md
    ├── api-contract-frontend.md
    └── design-system-praca.md
```

## Contribuição

[CONTRIBUTING.md](CONTRIBUTING.md).

## Licença

Não há arquivo `LICENSE`.
