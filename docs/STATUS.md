# Status de implementação

Inventário do código na `main` depois dos PRs #2 (frontend), #3 (API) e #4 (QA), conferido em 2 de dezembro de 2026. A API está em `apps/api`. O frontend está em `apps/web`.

| Capacidade | No código | Sobe na máquina local | Serviço ou credencial externa | Mock ou simulação |
| --- | --- | --- | --- | --- |
| API HTTP NestJS 11 + Fastify | Sim, pacote `@pedeai/api` em `apps/api` | Sim, com Docker Compose na raiz | Não | Não |
| Docker Compose (`docker-compose.yml` na raiz) | Sim. Serviços `postgres` e `api`. `web` só no profile `web` | Conferido: `docker compose up --build` | Imagem `postgres:16-alpine` e `node:22-alpine` | Não |
| PostgreSQL, Prisma 6, migration `20261124210000_init` | Sim | O container da API roda `prisma migrate deploy` | Banco do Compose (usuário, senha e banco `pedeai`) | Não |
| Seed com duas empresas e um usuário por papel | Sim, `prisma/seed.ts` | Roda no container quando `SEED_ON_START=true` | Não | Não |
| Autenticação (login, refresh, logout, senha, troca de empresa) | Sim, prefixo `/api/v1/auth` e `GET /api/v1/me` | Local, segredo JWT do Compose | Não | Não |
| Empresa ativa (`GET` e `PATCH /api/v1/companies/current`) | Sim | Local | Não | Não |
| Usuários da empresa (`/api/v1/users`) | Sim. Admin escreve; Gerente lista e consulta | Local | Não | Não |
| Papéis (`GET /api/v1/roles`) | Sim | Local | Não | Não |
| Isolamento por empresa | Sim. Consultas usam o `empresaId` do token | Coberto por testes do pacote | Não | Não |
| Swagger em `/api/docs` | Sim (`@nestjs/swagger`) | UI ligada fora de `NODE_ENV=test` | Não | Não |
| Testes unitários | Sim, `npm test` no pacote | 12 suítes, 66 testes, na conferência de 2/12/2026 | Não | Não |
| Testes e2e | Sim, `npm run test:e2e` em `apps/api` | O `globalSetup` só aceita `prisma migrate reset` se o banco terminar em `_test` (`.env.test` usa `pedeai_test`) | Não | Não |
| Testes de QA | Sim, `npm run test:qa` em `apps/api` (`apps/api/test/qa`) | Na conferência o `globalSetup` chegou a criar a intenção de reset em `pedeai_test` e o Prisma interrompeu o comando (agente, sem consentimento) antes de apagar dados. A suíte não rodou aqui. O CI da API executa `npm run test:qa` | Não | Não |
| Cobertura | Script `npm run test:cov` | Limite de 70% nos módulos de auth, empresas, usuários, papéis e tenant | Não | Não |
| Frontend `apps/web` | Sim. Next.js: login, seleção de empresa, usuários, troca de senha | `pnpm --filter web dev` na porta 3001, ou `docker compose --profile web up --build` | Não | MSW no navegador quando `NEXT_PUBLIC_API_MOCK=true` |
| KDS, PDV, cardápio, pedidos, relatórios | Páginas placeholder em `apps/web`. Fora do menu enquanto `UNRELEASED_MODULES_VISIBLE` for `false`. Sem rota HTTP na API | Sem o cookie de sessão, `/kds` responde 307 para `/login?from=/kds` | — | Não |
| NFC-e / SEFAZ | Ausente | Não | — | Não |
| SAT | Ausente | Não | — | Não |
| TEF | Ausente | Não | — | Não |
| Gateway de pagamento | Ausente. O enum `FormaPagamento` existe no schema, sem cliente de pagamento | Não | — | Não |
| Impressora | Ausente | Não | — | Não |
| E-mail | Código sim. `development` grava no log. `test` guarda em memória. `production` usa SMTP | Log local, sem servidor SMTP | `SMTP_HOST` e credenciais só em production | Log em development; memória em test |
| Pedido, caixa, produto, categoria | Tabelas e seed de cardápio. Sem rotas HTTP. Sem importador de CSV | Dados entram pelo seed | Não | Não |
| Adicional, mesa, cliente, fornecedor, forma de pagamento, setor | Ausente. `FormaPagamento` é enum de `MovimentoCaixa`, sem cadastro | Não | — | Não |
