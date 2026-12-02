// Runner multiplataforma (sem cross-env) das regressões de bugs abertos que NÃO precisam de banco:
//   1. checks do monorepo (scripts/qa/regressao-monorepo.test.mjs, node:test)
//   2. checks do web (apps/web/test/regressao, Vitest)
// Os testes da API (precisam de Postgres) ficam em apps/api: `npm run test:regressao`.
//
// Uso: node scripts/qa/regressao.mjs            -> modo padrão (bug aberto = verde; corrigido = vermelho)
//      node scripts/qa/regressao.mjs --estrito  -> vermelho enquanto o bug existir
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const aqui = path.dirname(fileURLToPath(import.meta.url));
const raiz = path.resolve(aqui, "..", "..");
const estrito = process.argv.includes("--estrito");
const env = { ...process.env, ...(estrito ? { QA_REGRESSAO_ESTRITO: "1" } : {}) };
const windows = process.platform === "win32";

const etapas = [
  [process.execPath, ["--test", path.join(aqui, "regressao-monorepo.test.mjs")], false],
  ["pnpm", ["--filter", "web", "exec", "vitest", "run", "test/regressao"], windows],
];

let codigo = 0;
for (const [cmd, args, shell] of etapas) {
  const r = spawnSync(cmd, args, { stdio: "inherit", env, cwd: raiz, shell });
  if ((r.status ?? 1) !== 0) codigo = 1;
}
process.exit(codigo);
