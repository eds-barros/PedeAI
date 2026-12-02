# PedeAI Web

Frontend da Sprint 1 (Next.js App Router, TypeScript, Tailwind CSS). A interface está em português do Brasil.

A API NestJS fica em `apps/api` e não faz parte deste pacote. O workspace pnpm lista `apps/*`, então `apps/api` entra junto sem uma segunda entrada.

## Rodar em modo mock

Na raiz do repositório:

```bash
pnpm install
pnpm --filter web dev
```

O `pnpm --filter web dev` sobe em [http://localhost:3001](http://localhost:3001). O mock só liga se `NEXT_PUBLIC_API_MOCK=true`.

| Variável | Exemplo | Função |
| --- | --- | --- |
| `NEXT_PUBLIC_API_URL` | `http://localhost:3000/api/v1` | Base da API **com** o prefixo `/api/v1`, sem barra no final. Se faltar, `src/lib/env.ts` usa `http://localhost:3000/api/v1`. |
| `NEXT_PUBLIC_API_MOCK` | `false` | `true` inicia o MSW no navegador e dispensa a API. O padrão é a API real. |

O `pnpm --filter web dev` sobe na porta **3001**. A API ocupa a 3000 e o `CORS_ORIGIN` dela é `http://localhost:3001`. Swagger: `http://localhost:3000/api/docs`. A autenticação vai no header `Authorization`, não em cookie.

## Trocar a porta da API

O `.env.development` versionado não define `NEXT_PUBLIC_API_URL`. Esse arquivo tem prioridade sobre o `.env`: uma URL fixa nele fazia o web ignorar a porta de quem sobe a API em outro lugar, e a tela respondia «Não foi possível falar com o servidor.».

Para outra porta, crie um arquivo local. O `apps/web/.gitignore` ignora `.env*.local`:

```bash
# apps/web/.env.local
# ou, só no next dev, apps/web/.env.development.local
NEXT_PUBLIC_API_URL=http://localhost:4000/api/v1
```

O Next procura a variável nesta ordem e para na primeira que existir. No `next dev`, `NODE_ENV` é `development`. No `next build` e no `next start`, é `production` (aí `.env.development` e `.env.development.local` não entram; valem `.env.production.local`, `.env.local`, `.env.production` e `.env`).

1. `process.env` (já exportada no shell)
2. `.env.$(NODE_ENV).local` — por exemplo `.env.development.local`
3. `.env.local` (não entra quando `NODE_ENV` é `test`)
4. `.env.$(NODE_ENV)` — por exemplo `.env.development`
5. `.env`

`.env.development.local` e `.env.local` ganham do `.env` e do `.env.development`. Reinicie o `next dev` depois de mudar `NEXT_PUBLIC_*`: o valor entra no bundle do browser na subida. O modelo comentado está em [`.env.example`](.env.example).

## Contas

São as do seed da API (`apps/api/prisma/seed.ts`). A API real escuta em `http://localhost:3000` e o CORS dela libera `http://localhost:3001`, então o web sobe nessa porta:

```bash
pnpm --filter web dev
```

`NEXT_PUBLIC_API_MOCK` fica `false` por padrão. O `.env.development` versionado também grava `false`, então um `true` no `.env` não liga o mock. Para o modo sem backend, exporte `NEXT_PUBLIC_API_MOCK=true` no shell ou grave em `.env.local` / `.env.development.local`.

| E-mail | Senha | Papel |
| --- | --- | --- |
| `admin.pizzaria@pedeai.local` | `PizzariaAdmin1` | Admin da Pizzaria Bella Napoli |
| `gerente.pizzaria@pedeai.local` | `PizzariaGerente1` | Gerente da pizzaria |
| `caixa.pizzaria@pedeai.local` | `PizzariaCaixa1` | Caixa da pizzaria |
| `garcom.pizzaria@pedeai.local` | `PizzariaGarcom1` | Garçom da pizzaria |
| `cozinha.pizzaria@pedeai.local` | `PizzariaCozinha1` | Cozinha da pizzaria |
| `multi@pedeai.local` | `MultiEmpresa1` | Garçom na pizzaria e gerente na Lanchonete do Zé |

A lanchonete tem o mesmo conjunto (`admin.lanchonete@pedeai.local` / `LanchoneteAdmin1`, e os outros papéis no mesmo formato).

A senha precisa ter de 8 a 72 caracteres, com letra e número (só ASCII, como a API).

PDV, KDS, cardápio, pedidos e relatórios existem no catálogo, mas ficam fora do menu enquanto `UNRELEASED_MODULES_VISIBLE` em `src/lib/permissions.ts` for `false`.

No mock, o token `demo-reset` redefine a senha do admin da pizzaria: [http://localhost:3001/redefinir-senha?token=demo-reset](http://localhost:3001/redefinir-senha?token=demo-reset). Na API real o link sai no log do processo em `apps/api` (`APP_URL` + `/redefinir-senha?token=`). O “esqueci minha senha” sempre mostra a mesma frase.

## Scripts

```bash
pnpm --filter web dev
pnpm --filter web lint
pnpm --filter web typecheck
pnpm --filter web test
pnpm --filter web build
```

## Onde mexer

- Tokens e tema: `src/app/globals.css` e `docs/design-system-praca.md`.
- Permissões (menu e proxy): `src/lib/permissions.ts`.
- Cliente HTTP, guarda de tokens e refresh único em voo: `src/lib/api`.
- Mock: `src/mocks`.
- Contrato combinado com o backend: `docs/api-contract-frontend.md`.

Os tokens de acesso ficam só em memória. O refresh fica em `sessionStorage` porque o contrato desta sprint manda o refresh no corpo, sem cookie `HttpOnly`. O cookie `pedeai_session` guarda só o papel e a empresa para o `src/proxy.ts` proteger a rota; ele não autoriza a API.
