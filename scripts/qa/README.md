# Regressão de bugs abertos (QA, Sprint 2)

Testes automatizados para os bugs abertos BUG-001 a BUG-006. Cada caso descreve o comportamento **esperado**, então ele **falha enquanto o bug existe** e passa depois da correção.

| Bug | Onde fica o teste | Como detecta |
| --- | --- | --- |
| BUG-001 fallback da API no web (3333 x 3000) | `apps/web/test/regressao/bug-001-fallback-api.test.ts` | importa `src/lib/env.ts` sem `NEXT_PUBLIC_API_URL` e compara com o padrão dos READMEs |
| BUG-002 `DELETE /users/:id` em inglês | `apps/api/test/qa/regressao/bug-002-delete-usuarios.qa-e2e.ts` | sobe a API (Postgres de teste) e lê o corpo do 404 |
| BUG-003 `apps/api/README.md` desatualizado | `scripts/qa/regressao-monorepo.test.mjs` | busca as frases obsoletas no README e confere o `docker-compose.yml` |
| BUG-004 alias absoluto do msw no Turbopack | `apps/web/test/regressao/bug-004-alias-msw-turbopack.test.ts` | importa `next.config.ts` e rejeita valores absolutos (POSIX ou Windows) em `turbopack.resolveAlias` |
| BUG-005 `fastify` não declarado na API | `scripts/qa/regressao-monorepo.test.mjs` | cruza os imports de `apps/api/src` com `dependencies` do `package.json` |
| BUG-006 `.env.development` fixa a porta 3000 | `apps/web/test/regressao/bug-006-env-development.test.ts` | lê as atribuições ativas do arquivo |

## Dois modos

- **Padrão** (`pnpm test`, `npm run test:qa`, CI): cada caso de bug aberto usa um marcador "falha esperada" (`it.failing` no Jest, `it.fails` no Vitest, wrapper no `node:test`). Fica verde enquanto o bug existe. Quando o bug é corrigido, o caso passa de verdade e o runner o marca como **falha** com a dica de trocar o marcador por um teste normal. Assim o conserto não passa despercebido.
- **Estrito**: o mesmo caso roda como teste normal. Fica **vermelho enquanto o bug existir** e verde depois da correção.

```bash
# monorepo + web (sem banco), na raiz
pnpm run test:regressao            # padrão
pnpm run test:regressao:estrito    # vermelho com os bugs abertos

# API (precisa do Postgres de teste, como o test:qa)
cd apps/api
npm run test:regressao
npm run test:regressao:estrito
```

Os casos "(guarda)" não são de bug: travam fatos de que a regressão depende (por exemplo, o compose define o serviço `web`) e rodam como testes normais nos dois modos.
