import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { bugAberto } from "./bug";

// BUG-006: apps/web/.env.development é versionado e fixa NEXT_PUBLIC_API_URL em
// http://localhost:3000/api/v1. Na ordem de carga do Next (.env.development.local > .env.local >
// .env.development > .env) ele VENCE o apps/web/.env, então quem precisa de outra porta (por
// exemplo, a 3000 ocupada ou reservada no Windows) não consegue trocar via .env.
// Esperado: o arquivo não fixa a URL/porta 3000 (apagar o arquivo ou deixar a linha comentada);
// o padrão documentado fica em .env.example.
const raizWeb = path.resolve(__dirname, "../..");
const caminho = path.join(raizWeb, ".env.development");

function atribuicoesAtivas(texto: string): Map<string, string> {
  const mapa = new Map<string, string>();
  for (const linha of texto.split(/\r?\n/)) {
    const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/.exec(linha);
    if (m && !linha.trim().startsWith("#")) mapa.set(m[1], m[2]);
  }
  return mapa;
}

describe("QA Sprint 2 — regressão BUG-006: .env.development do web fixa a porta 3000", () => {
  it("REG-006 (guarda) — .env.example continua documentando o padrão http://localhost:3000/api/v1", () => {
    const exemplo = atribuicoesAtivas(readFileSync(path.join(raizWeb, ".env.example"), "utf8"));
    expect(exemplo.get("NEXT_PUBLIC_API_URL")).toBe("http://localhost:3000/api/v1");
  });

  bugAberto("REG-006a — .env.development não fixa NEXT_PUBLIC_API_URL na porta 3000", () => {
    const ativas = existsSync(caminho) ? atribuicoesAtivas(readFileSync(caminho, "utf8")) : new Map();
    const url = ativas.get("NEXT_PUBLIC_API_URL") ?? "";
    expect(url).not.toMatch(/:3000(\/|$)/);
  });

  bugAberto("REG-006b — .env.development não impede o override por apps/web/.env", () => {
    const ativas = existsSync(caminho) ? atribuicoesAtivas(readFileSync(caminho, "utf8")) : new Map();
    expect([...ativas.keys()]).not.toContain("NEXT_PUBLIC_API_URL");
  });
});
