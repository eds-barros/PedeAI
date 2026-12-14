import { hashToken, gerarTokenOpaco, novoId } from './tokens';
import { ipDaRequisicao } from './ip';
import { assertPodeRodarSeed } from '../../../prisma/seed';

describe('tokens e ip', () => {
  it('gera token opaco e hash estável', () => {
    const token = gerarTokenOpaco();
    expect(token.length).toBeGreaterThan(20);
    expect(hashToken(token)).toHaveLength(64);
    expect(hashToken(token)).toBe(hashToken(token));
    expect(novoId()).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('usa o req.ip resolvido pelo Fastify, nunca o header cru', () => {
    expect(ipDaRequisicao({ ip: '127.0.0.1' })).toBe('127.0.0.1');
    const comHeader = { ip: '127.0.0.1', headers: { 'x-forwarded-for': '10.0.0.8' } };
    expect(ipDaRequisicao(comHeader)).toBe('127.0.0.1');
    expect(ipDaRequisicao({})).toBe('desconhecido');
  });

  it('recusa seed em produção', () => {
    expect(() => assertPodeRodarSeed('production')).toThrow(/production/);
    expect(() => assertPodeRodarSeed('test')).not.toThrow();
  });
});
