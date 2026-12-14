import { AddressInfo } from 'net';
import { ConfiancaProxy, criarAdaptadorFastify, lerConfiancaProxy } from './request-id';

async function ipVisto(trustProxy: ConfiancaProxy, encaminhado?: string): Promise<string> {
  const fastify = criarAdaptadorFastify(trustProxy).getInstance();
  fastify.get('/ip', async (req) => ({ ip: req.ip }));
  // Conexão real por 127.0.0.1. Não usa inject(): ele carrega o pacote cookie,
  // que em algumas versões é só ESM e o Jest não carrega no Node 22.
  await fastify.listen({ port: 0, host: '127.0.0.1' });
  try {
    const { port } = fastify.server.address() as AddressInfo;
    const resposta = await fetch(`http://127.0.0.1:${port}/ip`, {
      headers: encaminhado ? { 'x-forwarded-for': encaminhado } : {},
    });
    return ((await resposta.json()) as { ip: string }).ip;
  } finally {
    await fastify.close();
  }
}

describe('confiança em proxy', () => {
  it('lê TRUST_PROXY', () => {
    expect(lerConfiancaProxy(undefined)).toBe(false);
    expect(lerConfiancaProxy('')).toBe(false);
    expect(lerConfiancaProxy('false')).toBe(false);
    expect(lerConfiancaProxy('TRUE')).toBe(true);
    expect(lerConfiancaProxy('loopback, 10.0.0.0/8')).toEqual(['loopback', '10.0.0.0/8']);
  });

  it('com número, confia só nos N saltos mais próximos', async () => {
    const umSalto = lerConfiancaProxy('1');
    expect(typeof umSalto).toBe('function');
    // O proxy (127.0.0.1) é confiável; o cliente forjou 1.2.3.4 e o proxy anotou 203.0.113.10.
    await expect(ipVisto(umSalto, '1.2.3.4, 203.0.113.10')).resolves.toBe('203.0.113.10');
  });

  it('ignora X-Forwarded-For forjado quando não há proxy confiável', async () => {
    await expect(ipVisto(false, '203.0.113.99')).resolves.toBe('127.0.0.1');
  });

  it('aceita X-Forwarded-For só do salto confiável', async () => {
    await expect(ipVisto(['loopback'], '203.0.113.10')).resolves.toBe('203.0.113.10');
    // O cliente pôs um IP falso à esquerda; o proxy confiável acrescentou o real à direita.
    await expect(ipVisto(['loopback'], '1.2.3.4, 203.0.113.10')).resolves.toBe('203.0.113.10');
    await expect(ipVisto(['loopback'])).resolves.toBe('127.0.0.1');
  });
});
