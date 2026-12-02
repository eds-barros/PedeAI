import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import nextConfig from "../../next.config";
import { bugAberto } from "./bug";

// BUG-004: `turbopack.resolveAlias["msw/browser"]` em next.config.ts é um caminho ABSOLUTO
// (path.join(<pasta do arquivo>, "node_modules/msw/...")). No Windows isso vira `C:\...\index.js`
// e o Turbopack trata o valor como nome de pacote em vez de arquivo, quebrando o build/dev.
// Esperado: valor relativo à raiz do app, no formato "./node_modules/msw/lib/browser/index.js".
const raizWeb = path.resolve(__dirname, "../..");

/** Absoluto em qualquer SO: `/x`, `\x`, `C:\x`, `C:/x`, `\\servidor\x`. */
function ehAbsolutoEmQualquerSo(valor: string): boolean {
  return path.posix.isAbsolute(valor) || path.win32.isAbsolute(valor) || /^[A-Za-z]:[\\/]/.test(valor);
}

function valoresDeAlias(): [string, string][] {
  const alias = nextConfig.turbopack?.resolveAlias ?? {};
  const saida: [string, string][] = [];
  const visitar = (chave: string, valor: unknown) => {
    if (typeof valor === "string") saida.push([chave, valor]);
    else if (Array.isArray(valor)) valor.forEach((v) => visitar(chave, v));
    else if (valor && typeof valor === "object") Object.values(valor).forEach((v) => visitar(chave, v));
  };
  for (const [chave, valor] of Object.entries(alias)) visitar(chave, valor);
  return saida;
}

describe("QA Sprint 2 — regressão BUG-004: alias absoluto do msw no Turbopack", () => {
  it("REG-004 (guarda) — next.config.ts ainda define o alias msw/browser", () => {
    expect(valoresDeAlias().map(([chave]) => chave)).toContain("msw/browser");
  });

  it("REG-004 (guarda) — o arquivo alvo do msw existe no node_modules do web", () => {
    const [, alvo] = valoresDeAlias().find(([chave]) => chave === "msw/browser")!;
    const caminho = path.isAbsolute(alvo) ? alvo : path.join(raizWeb, alvo);
    expect(existsSync(caminho), caminho).toBe(true);
  });

  it("REG-004 (guarda) — tsconfig.json paths não usa caminho absoluto", () => {
    const tsconfig = JSON.parse(readFileSync(path.join(raizWeb, "tsconfig.json"), "utf8")) as {
      compilerOptions?: { paths?: Record<string, string[]> };
    };
    const alvos = Object.values(tsconfig.compilerOptions?.paths ?? {}).flat();
    expect(alvos.filter(ehAbsolutoEmQualquerSo)).toEqual([]);
  });

  bugAberto("REG-004a — nenhum turbopack.resolveAlias de next.config.ts é caminho absoluto", () => {
    const absolutos = valoresDeAlias().filter(([, valor]) => ehAbsolutoEmQualquerSo(valor));
    expect(absolutos, "alias absolutos quebram o Turbopack no Windows; use './node_modules/...'").toEqual([]);
  });

  bugAberto("REG-004b — o alias msw/browser é relativo e começa com './'", () => {
    const [, alvo] = valoresDeAlias().find(([chave]) => chave === "msw/browser")!;
    expect(alvo).toMatch(/^\.\/node_modules\/msw\//);
  });

  bugAberto("REG-004c — next.config.ts não monta alias com path.join/resolve da pasta do arquivo", () => {
    const fonte = readFileSync(path.join(raizWeb, "next.config.ts"), "utf8");
    expect(fonte).not.toMatch(/resolveAlias[\s\S]*?path\.(join|resolve)\(\s*root/);
  });
});
