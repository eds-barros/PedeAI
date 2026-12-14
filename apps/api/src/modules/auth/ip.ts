/**
 * IP do cliente para o rate limit. Usa o `req.ip` do Fastify, que só considera
 * o X-Forwarded-For quando o proxy está em TRUST_PROXY. Ler o header direto
 * deixaria o cliente escolher o próprio IP e driblar o bloqueio.
 */
export function ipDaRequisicao(req: { ip?: string }): string {
  return req.ip || 'desconhecido';
}
