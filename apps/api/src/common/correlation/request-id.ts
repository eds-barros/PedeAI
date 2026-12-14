import { randomUUID } from 'crypto';
import { FastifyAdapter, NestFastifyApplication } from '@nestjs/platform-fastify';
import { IncomingMessage } from 'http';

export function gerarRequestId(req: IncomingMessage): string {
  const header = req.headers['x-request-id'];
  const valor = Array.isArray(header) ? header[0] : header;
  if (typeof valor === 'string' && valor.trim()) {
    return valor.trim();
  }
  return randomUUID();
}

export type ConfiancaProxy = boolean | string[] | ((endereco: string, salto: number) => boolean);

/**
 * Lê TRUST_PROXY, que diz de quais proxies o X-Forwarded-For é aceito.
 * Vazio ou "false": nenhum; o IP é o do socket (padrão seguro, sem proxy na frente).
 * Número: quantos saltos de proxy confiar. Lista separada por vírgula: IPs, CIDRs
 * ou os nomes loopback, linklocal e uniquelocal. "true" confia em qualquer origem
 * e deixa o cliente escolher o próprio IP: só use atrás de um proxy que sobrescreva o header.
 */
export function lerConfiancaProxy(valor: string | undefined = process.env.TRUST_PROXY): ConfiancaProxy {
  const bruto = (valor ?? '').trim();
  if (!bruto || bruto.toLowerCase() === 'false') return false;
  if (bruto.toLowerCase() === 'true') return true;
  if (/^\d+$/.test(bruto)) {
    // Mesmo efeito de trustProxy numérico no Fastify: confia nos N saltos mais próximos.
    const saltos = Number(bruto);
    return (_endereco: string, salto: number) => salto < saltos;
  }
  return bruto
    .split(',')
    .map((parte) => parte.trim())
    .filter(Boolean);
}

export function criarAdaptadorFastify(trustProxy: ConfiancaProxy = lerConfiancaProxy()): FastifyAdapter {
  return new FastifyAdapter({
    trustProxy,
    logger: false,
    genReqId: gerarRequestId,
  });
}

export function registrarCorrelacao(app: NestFastifyApplication): void {
  const fastify = app.getHttpAdapter().getInstance();
  fastify.addHook('onRequest', (req, reply, done) => {
    reply.header('X-Request-Id', String(req.id));
    done();
  });
}
