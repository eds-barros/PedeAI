// Regressão (Sprint 2) de bugs do monorepo que dependem só de arquivos do repositório.
// Rodar: `pnpm run test:regressao` (padrão) ou `pnpm run test:regressao:estrito` (vermelho com o bug).
import assert from "node:assert/strict";
import { readdirSync, readFileSync, existsSync, statSync } from "node:fs";
import { builtinModules } from "node:module";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { bugAberto } from "./bug.mjs";

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const ler = (...partes) => readFileSync(path.join(raiz, ...partes), "utf8");

function arquivosTs(dir) {
  const saida = [];
  for (const nome of readdirSync(dir)) {
    const completo = path.join(dir, nome);
    if (nome === "node_modules" || nome === "dist" || nome === "coverage") continue;
    if (statSync(completo).isDirectory()) saida.push(...arquivosTs(completo));
    else if (/\.(ts|mts|cts|js|mjs|cjs)$/.test(nome)) saida.push(completo);
  }
  return saida;
}

/** Pacotes importados por nome (não relativos) em src/ da API: `from 'x'`, `import('x')`, `require('x')`. */
function pacotesImportados(dir) {
  const achados = new Map();
  const re = /(?:from\s+|import\s*\(\s*|require\s*\(\s*)['"]([^'".][^'"]*)['"]/g;
  for (const arquivo of arquivosTs(dir)) {
    for (const [, spec] of ler(path.relative(raiz, arquivo)).matchAll(re)) {
      if (spec.startsWith("node:") || builtinModules.includes(spec)) continue;
      const nome = spec.startsWith("@") ? spec.split("/").slice(0, 2).join("/") : spec.split("/")[0];
      if (!achados.has(nome)) achados.set(nome, []);
      achados.get(nome).push(path.relative(raiz, arquivo));
    }
  }
  return achados;
}

// ---------------------------------------------------------------- BUG-003
// apps/api/README.md diz que o serviço web está comentado e que apps/web não está na main.
test("REG-003 (guarda) — a realidade: apps/web existe e o compose define o serviço web com profile", () => {
  assert.ok(existsSync(path.join(raiz, "apps", "web", "package.json")), "apps/web deveria existir na main");
  const compose = ler("docker-compose.yml");
  assert.match(compose, /^\s{2}web:\s*$/m, "o serviço web deveria existir no docker-compose.yml");
  assert.doesNotMatch(compose, /^\s*#\s*web:/m, "o serviço web não deveria estar comentado no compose");
  assert.match(compose, /^\s{2}web:\s*\n\s+profiles:\s*\[\s*web\s*\]/m, "o serviço web deveria usar o profile web");
});

bugAberto('REG-003a — apps/api/README.md não diz que o serviço "web" está comentado', () => {
  const readme = ler("apps", "api", "README.md");
  assert.doesNotMatch(readme, /serviço\s+`?web`?\s+está\s+comentado/i);
  assert.doesNotMatch(readme, /\bcomentad[oa]\b/i);
});

bugAberto('REG-003b — apps/api/README.md não diz que "apps/web" não está na main', () => {
  const readme = ler("apps", "api", "README.md");
  assert.doesNotMatch(readme, /não\s+está\s+na\s+main/i);
  assert.doesNotMatch(readme, /ainda\s+não\s+está/i);
});

// ---------------------------------------------------------------- BUG-005
// A API importa 'fastify' em src/, mas o pacote não o declara. Com pnpm (node_modules estrito)
// o `nest build` falha com TS2307 "Cannot find module 'fastify'".
const pkgApi = () => JSON.parse(ler("apps", "api", "package.json"));

test("REG-005 (guarda) — o código da API realmente importa 'fastify' em src/", () => {
  const usos = pacotesImportados(path.join(raiz, "apps", "api", "src")).get("fastify") ?? [];
  assert.ok(usos.length > 0, "se ninguém importa 'fastify', o BUG-005 deixou de se aplicar");
});

bugAberto("REG-005a — 'fastify' está em dependencies do @pedeai/api (importado em src/)", () => {
  const pkg = pkgApi();
  assert.ok(
    pkg.dependencies && pkg.dependencies.fastify,
    "fastify é importado em apps/api/src mas não está em dependencies de apps/api/package.json",
  );
});

bugAberto("REG-005b — todo pacote importado em apps/api/src está declarado em dependencies", () => {
  const pkg = pkgApi();
  const declarados = new Set(Object.keys(pkg.dependencies ?? {}));
  const faltando = [...pacotesImportados(path.join(raiz, "apps", "api", "src")).keys()].filter(
    (nome) => !declarados.has(nome),
  );
  assert.deepEqual(faltando, [], `importados em src/ sem estar em dependencies: ${faltando.join(", ")}`);
});
