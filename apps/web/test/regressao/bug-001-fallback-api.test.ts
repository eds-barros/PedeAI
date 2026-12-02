import { readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { bugAberto } from "./bug";

// BUG-001: sem NEXT_PUBLIC_API_URL (sem apps/web/.env) o web cai em http://localhost:3333/api/v1,
// mas a API escuta na 3000 e os READMEs documentam http://localhost:3000/api/v1 como padrão.
const raizRepo = path.resolve(__dirname, "../../../..");

function urlPadraoDocumentada(readme: string): string {
  const linha = readme.split("\n").find((l) => l.startsWith("| `NEXT_PUBLIC_API_URL`"));
  if (!linha) throw new Error("README sem a linha da tabela de NEXT_PUBLIC_API_URL");
  const colunas = linha.split("|").map((c) => c.trim());
  return colunas[2].replaceAll("`", "");
}

async function carregarEnvSemVariavel() {
  vi.resetModules();
  delete process.env.NEXT_PUBLIC_API_URL;
  return (await import("@/lib/env")).env;
}

describe("QA Sprint 2 — regressão BUG-001: fallback da URL da API no web", () => {
  const original = process.env.NEXT_PUBLIC_API_URL;

  beforeEach(() => {
    vi.resetModules();
  });

  afterEach(() => {
    if (original === undefined) delete process.env.NEXT_PUBLIC_API_URL;
    else process.env.NEXT_PUBLIC_API_URL = original;
  });

  it("REG-001 (guarda) — com a variável definida, usa o valor e tira a barra final", async () => {
    process.env.NEXT_PUBLIC_API_URL = "http://exemplo.local:4000/api/v1/";
    const { env } = await import("@/lib/env");
    expect(env.apiUrl).toBe("http://exemplo.local:4000/api/v1");
  });

  it("REG-001 (guarda) — os dois READMEs documentam http://localhost:3000/api/v1 como padrão", () => {
    for (const arquivo of ["README.md", "apps/web/README.md"]) {
      const readme = readFileSync(path.join(raizRepo, arquivo), "utf8");
      expect(urlPadraoDocumentada(readme), arquivo).toBe("http://localhost:3000/api/v1");
    }
  });

  bugAberto("REG-001a — sem NEXT_PUBLIC_API_URL, env.apiUrl usa a porta 3000 da API", async () => {
    const env = await carregarEnvSemVariavel();
    expect(env.apiUrl).toBe("http://localhost:3000/api/v1");
  });

  bugAberto("REG-001b — o fallback é o mesmo padrão que o README documenta", async () => {
    const env = await carregarEnvSemVariavel();
    const readme = readFileSync(path.join(raizRepo, "README.md"), "utf8");
    expect(env.apiUrl).toBe(urlPadraoDocumentada(readme));
  });

  bugAberto("REG-001c — o README não precisa admitir um fallback diferente (3333) do padrão", () => {
    const readme = readFileSync(path.join(raizRepo, "README.md"), "utf8");
    expect(readme).not.toMatch(/localhost:3333/);
  });
});
