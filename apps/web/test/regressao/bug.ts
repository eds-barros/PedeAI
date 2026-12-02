import { it } from "vitest";

/**
 * Marcador dos testes de regressão de bugs ABERTOS (Sprint 2) no web.
 *
 * - Modo padrão (`pnpm test`): `bugAberto` = `it.fails`. O comportamento ESPERADO falha hoje (o bug
 *   existe), então o teste fica verde. Quando o bug for corrigido o teste passa de verdade e o
 *   Vitest o marca como FALHA: troque `bugAberto` por `it` naquele caso.
 * - Modo estrito (`pnpm --filter web test:regressao:estrito` ou QA_REGRESSAO_ESTRITO=1):
 *   `bugAberto` = `it`. Fica VERMELHO enquanto o bug existir e verde depois da correção.
 */
export const MODO_ESTRITO = process.env.QA_REGRESSAO_ESTRITO === "1";

export const bugAberto = MODO_ESTRITO ? it : it.fails;
