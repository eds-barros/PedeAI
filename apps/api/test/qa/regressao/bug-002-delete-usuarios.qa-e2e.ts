import { INestApplication } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import request from 'supertest';
import { LimitadorAuth } from '../../../src/modules/auth/limitador-auth';
import { MAIL_PORT, MailPort } from '../../../src/modules/auth/mail.port';
import {
  EMAILS,
  SENHAS,
  UUID_INEXISTENTE,
  bearer,
  idPorEmail,
  login,
  montarApp,
  popularCenario,
} from '../helpers';
import { bugAberto } from './bug';

/**
 * BUG-002 (Baixa): `DELETE /api/v1/users/:id` não existe na API (só GET, POST, PATCH).
 * Hoje a resposta é 404 com a mensagem em inglês do roteador: "Cannot DELETE /api/v1/users/<id>".
 * Esperado: o corpo de erro segue o padrão do produto (mensagem em português, sem texto cru do
 * framework). Pode ser 404 ("Registro não encontrado.") ou 405, mas sempre em português.
 */
describe('QA Sprint 2 — regressão BUG-002: DELETE /users/:id em inglês', () => {
  let app: INestApplication;
  let prisma: PrismaClient;
  let admin: string;
  let idCaixa: string;

  beforeAll(async () => {
    prisma = new PrismaClient();
    await popularCenario(prisma);
    app = await montarApp();
    admin = (await login(app, EMAILS.adminA, SENHAS.adminA, '203.0.113.90')).accessToken;
    idCaixa = await idPorEmail(prisma, EMAILS.caixaA);
  });

  afterAll(async () => {
    await app.close();
    await prisma.$disconnect();
  });

  beforeEach(() => {
    app.get(LimitadorAuth).limpar();
    app.get<MailPort>(MAIL_PORT).limpar();
  });

  it('REG-002a — DELETE não apaga nada (o usuário continua existindo, sem vazar dados)', async () => {
    const resposta = await request(app.getHttpServer()).delete(`/api/v1/users/${idCaixa}`).set(bearer(admin));
    expect([404, 405]).toContain(resposta.status);
    const depois = await request(app.getHttpServer()).get(`/api/v1/users/${idCaixa}`).set(bearer(admin));
    expect(depois.status).toBe(200);
  });

  bugAberto('REG-002b — DELETE /users/:id (admin) devolve mensagem em português, não "Cannot DELETE"', async () => {
    const resposta = await request(app.getHttpServer()).delete(`/api/v1/users/${idCaixa}`).set(bearer(admin));
    expect([404, 405]).toContain(resposta.status);
    const { message } = resposta.body as { statusCode: number; message: string };
    expect(message).not.toMatch(/^Cannot\s/i);
    expect(message).toMatch(/Registro não encontrado\.|não (é )?(permitid|suportad|encontrad)/i);
  });

  bugAberto('REG-002c — DELETE /users/:id com UUID inexistente também em português', async () => {
    const resposta = await request(app.getHttpServer())
      .delete(`/api/v1/users/${UUID_INEXISTENTE}`)
      .set(bearer(admin));
    expect([404, 405]).toContain(resposta.status);
    expect((resposta.body as { message: string }).message).not.toMatch(/^Cannot\s/i);
  });

  bugAberto('REG-002d — DELETE /users/:id sem token: 401 em português (não vaza o texto do framework)', async () => {
    const resposta = await request(app.getHttpServer()).delete(`/api/v1/users/${idCaixa}`);
    const { message } = resposta.body as { message: string };
    expect(message).not.toMatch(/^Cannot\s/i);
  });

  bugAberto('REG-002e — rota inexistente (GET) usa a mesma mensagem em português', async () => {
    const resposta = await request(app.getHttpServer()).get('/api/v1/rota-que-nao-existe').set(bearer(admin));
    expect(resposta.status).toBe(404);
    expect((resposta.body as { message: string }).message).toBe('Registro não encontrado.');
  });
});
