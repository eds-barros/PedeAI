/**
 * Marcador dos testes de regressão de bugs ABERTOS (Sprint 2).
 *
 * - Modo padrão (`npm run test:qa`, CI): `bugAberto` = `it.failing`. A asserção do
 *   comportamento ESPERADO falha hoje (o bug existe), então o teste fica verde. Quando o bug
 *   for corrigido, o teste passa de verdade e o Jest o marca como FALHA ("failing test passed"):
 *   é o sinal para trocar `bugAberto` por `it` (ou apagar o marcador) naquele caso.
 * - Modo estrito (`npm run test:regressao:estrito`, ou QA_REGRESSAO_ESTRITO=1): `bugAberto` = `it`.
 *   Fica VERMELHO enquanto o bug existir e VERDE depois da correção. Use para ver a falha real.
 */
export const MODO_ESTRITO = process.env.QA_REGRESSAO_ESTRITO === '1';

export const bugAberto: jest.It = MODO_ESTRITO ? it : it.failing;
