// Marcador dos checks de regressão de bugs ABERTOS (Sprint 2) que rodam fora do Jest.
//
// - Modo padrão: `bugAberto` espera que o check FALHE (o bug existe). Fica verde enquanto o bug
//   existir e fica VERMELHO quando o bug for corrigido ("bug corrigido, remova o marcador").
// - Modo estrito (`node scripts/qa/regressao.mjs --estrito` ou QA_REGRESSAO_ESTRITO=1): roda o check
//   normalmente. Fica VERMELHO enquanto o bug existir e verde depois da correção.
import test from "node:test";

export const MODO_ESTRITO = process.env.QA_REGRESSAO_ESTRITO === "1";

export function bugAberto(nome, fn) {
  if (MODO_ESTRITO) {
    return test(nome, fn);
  }
  return test(`[BUG ABERTO] ${nome}`, async () => {
    let falhou = false;
    try {
      await fn();
    } catch {
      falhou = true;
    }
    if (!falhou) {
      throw new Error(
        `O comportamento esperado já passa: o bug foi corrigido. Troque bugAberto por test em "${nome}".`,
      );
    }
  });
}
