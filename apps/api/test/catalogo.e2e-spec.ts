import { INestApplication } from '@nestjs/common';
import { NestFastifyApplication } from '@nestjs/platform-fastify';
import { Test } from '@nestjs/testing';
import { Papel, PrismaClient } from '@prisma/client';
import bcrypt from 'bcrypt';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configurarApp } from '../src/app.setup';
import { criarAdaptadorFastify } from '../src/common/correlation/request-id';
import { LimitadorAuth } from '../src/modules/auth/limitador-auth';

const PIZZARIA = '11111111-1111-4111-8111-111111111111';
const LANCHONETE = '22222222-2222-4222-8222-222222222222';

describe('Catálogo (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaClient;
  const tokens: Record<string, string> = {};

  beforeAll(async () => {
    prisma = new PrismaClient();
    await prisma.empresa.createMany({
      data: [
        { id: PIZZARIA, razaoSocial: 'Pizzaria Ltda', nomeFantasia: 'Pizzaria', slug: 'pizzaria' },
        { id: LANCHONETE, razaoSocial: 'Lanchonete Ltda', nomeFantasia: 'Lanchonete', slug: 'lanchonete' },
      ],
    });
    const usuarios: [string, string, Papel][] = [
      ['admin', PIZZARIA, Papel.ADMIN],
      ['gerente', PIZZARIA, Papel.GERENTE],
      ['garcom', PIZZARIA, Papel.GARCOM],
      ['outra', LANCHONETE, Papel.ADMIN],
    ];
    const senhaHash = await bcrypt.hash('Catalogo123', 4);
    for (const [apelido, empresaId, papel] of usuarios) {
      await prisma.usuario.create({
        data: {
          nome: apelido,
          email: `${apelido}@catalogo.local`,
          senhaHash,
          vinculos: { create: { empresaId, papel } },
        },
      });
    }

    const modulo = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = modulo.createNestApplication<NestFastifyApplication>(criarAdaptadorFastify(), { rawBody: true });
    configurarApp(app);
    await app.init();
    await app.getHttpAdapter().getInstance().ready();

    for (const [apelido] of usuarios) {
      app.get(LimitadorAuth).limpar();
      const resposta = await request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .send({ email: `${apelido}@catalogo.local`, password: 'Catalogo123' });
      expect(resposta.status).toBe(200);
      tokens[apelido] = resposta.body.accessToken;
    }
  });

  afterAll(async () => {
    await app.close();
    await prisma.$disconnect();
  });

  const como = (apelido: string) => ({
    get: (url: string) => request(app.getHttpServer()).get(`/api/v1${url}`).set('Authorization', `Bearer ${tokens[apelido]}`),
    post: (url: string, corpo: object) =>
      request(app.getHttpServer()).post(`/api/v1${url}`).set('Authorization', `Bearer ${tokens[apelido]}`).send(corpo),
    patch: (url: string, corpo: object) =>
      request(app.getHttpServer()).patch(`/api/v1${url}`).set('Authorization', `Bearer ${tokens[apelido]}`).send(corpo),
  });

  let pizzas = '';
  let forno = '';
  let margherita = '';

  it('Admin e Gerente montam o catálogo; nome repetido dá 409 sem diferenciar maiúsculas', async () => {
    const categoria = await como('admin').post('/categories', { name: ' Pizzas ', sortOrder: 1 });
    expect(categoria.status).toBe(201);
    expect(categoria.body).toMatchObject({ name: 'Pizzas', sortOrder: 1, active: true });
    pizzas = categoria.body.id;

    const repetida = await como('gerente').post('/categories', { name: 'PIZZAS' });
    expect(repetida.status).toBe(409);
    expect(repetida.body.message).toBe('Já existe uma categoria com este nome.');

    const setor = await como('gerente').post('/production-sectors', { name: 'Forno', printerName: '' });
    expect(setor.status).toBe(201);
    expect(setor.body.printerName).toBeNull();
    forno = setor.body.id;

    const produto = await como('gerente').post('/products', {
      name: 'Margherita',
      code: 'PZ-1',
      categoryId: pizzas,
      productionSectorId: forno,
      unit: 'UN',
      price: '49.9',
      ncm: '21069090',
    });
    expect(produto.status).toBe(201);
    expect(produto.body).toMatchObject({
      price: '49.90',
      code: 'PZ-1',
      unit: 'UN',
      ncm: '21069090',
      cfop: null,
      category: { id: pizzas, name: 'Pizzas' },
      productionSector: { id: forno, name: 'Forno' },
    });
    margherita = produto.body.id;

    const codigoRepetido = await como('admin').post('/products', {
      name: 'Outra',
      code: 'pz-1',
      categoryId: pizzas,
      unit: 'UN',
      price: '10',
    });
    expect(codigoRepetido.status).toBe(409);
    expect(codigoRepetido.body.message).toBe('Já existe um produto com este código.');
  });

  it('Garçom lê o catálogo mas não escreve', async () => {
    const lista = await como('garcom').get('/products');
    expect(lista.status).toBe(200);
    expect(lista.body.meta).toEqual({ page: 1, pageSize: 20, total: 1, totalPages: 1 });
    expect((await como('garcom').get(`/categories/${pizzas}`)).status).toBe(200);

    for (const resposta of [
      await como('garcom').post('/categories', { name: 'Bebidas' }),
      await como('garcom').patch(`/products/${margherita}`, { price: '1' }),
      await como('garcom').patch(`/production-sectors/${forno}/status`, { active: false }),
    ]) {
      expect(resposta.status).toBe(403);
    }
  });

  it('outra empresa não vê nem usa o catálogo da pizzaria', async () => {
    expect((await como('outra').get(`/products/${margherita}`)).status).toBe(404);
    expect((await como('outra').get(`/categories/${pizzas}`)).status).toBe(404);
    expect((await como('outra').patch(`/production-sectors/${forno}`, { name: 'Meu' })).status).toBe(404);
    expect((await como('outra').get('/products')).body.data).toEqual([]);

    const comCategoriaAlheia = await como('outra').post('/products', {
      name: 'X-Burguer',
      categoryId: pizzas,
      productionSectorId: forno,
      unit: 'UN',
      price: '22',
    });
    expect(comCategoriaAlheia.status).toBe(400);
    expect(comCategoriaAlheia.body.errors).toEqual([
      { field: 'categoryId', message: 'Categoria não encontrada.' },
      { field: 'productionSectorId', message: 'Setor de produção não encontrado.' },
    ]);

    // Nome e código são únicos por empresa, não no sistema todo.
    const categoria = await como('outra').post('/categories', { name: 'Pizzas' });
    expect(categoria.status).toBe(201);
    const produto = await como('outra').post('/products', {
      name: 'Margherita',
      code: 'PZ-1',
      categoryId: categoria.body.id,
      unit: 'UN',
      price: '30',
    });
    expect(produto.status).toBe(201);
  });

  it('filtra por situação, busca por código e valida sort e pageSize', async () => {
    const desativado = await como('admin').patch(`/products/${margherita}/status`, { active: false });
    expect(desativado.status).toBe(200);
    expect(desativado.body.active).toBe(false);

    expect((await como('admin').get('/products')).body.data).toEqual([]);
    expect((await como('admin').get('/products?active=false')).body.data).toHaveLength(1);
    expect((await como('admin').get('/products?active=all&search=pz-')).body.data).toHaveLength(1);
    expect((await como('admin').get(`/products/${margherita}`)).body.active).toBe(false);

    const sort = await como('admin').get('/products?sort=senha');
    expect(sort.status).toBe(400);
    expect(sort.body.errors).toEqual([
      { field: 'sort', message: 'Ordenação inválida. Use: name, code, price, createdAt.' },
    ]);
    expect((await como('admin').get('/categories?pageSize=101')).status).toBe(400);
    expect((await como('admin').get('/categories?active=sim')).status).toBe(400);

    await como('admin').patch(`/products/${margherita}/status`, { active: true });
  });

  it('valida preço, NCM, CFOP e campos obrigatórios; null apaga opcionais', async () => {
    const invalido = await como('admin').post('/products', {
      name: '',
      categoryId: 'nao-e-uuid',
      unit: 'CAIXA',
      price: '39,90',
      ncm: '123',
      cfop: '51020',
      active: false,
    });
    expect(invalido.status).toBe(400);
    const campos = (invalido.body.errors as { field: string }[]).map((erro) => erro.field).sort();
    expect(campos).toEqual(['active', 'categoryId', 'cfop', 'name', 'ncm', 'price', 'unit']);

    const nulo = await como('admin').patch(`/products/${margherita}`, { name: null });
    expect(nulo.status).toBe(400);
    expect(nulo.body.errors).toEqual([{ field: 'name', message: 'Este campo não pode ficar vazio.' }]);

    const limpo = await como('admin').patch(`/products/${margherita}`, {
      code: null,
      productionSectorId: null,
      ncm: '',
      price: '52',
    });
    expect(limpo.status).toBe(200);
    expect(limpo.body).toMatchObject({ code: null, productionSector: null, ncm: null, price: '52.00' });
  });

  it('não move produto para categoria inativa, mas mantém o que já estava nela', async () => {
    const bebidas = await como('admin').post('/categories', { name: 'Bebidas' });
    await como('admin').patch(`/categories/${bebidas.body.id}/status`, { active: false });

    const mover = await como('admin').patch(`/products/${margherita}`, { categoryId: bebidas.body.id });
    expect(mover.status).toBe(400);
    expect(mover.body.errors).toEqual([{ field: 'categoryId', message: 'Esta categoria está inativa.' }]);

    await como('admin').patch(`/categories/${pizzas}/status`, { active: false });
    const editar = await como('admin').patch(`/products/${margherita}`, { categoryId: pizzas, price: '55' });
    expect(editar.status).toBe(200);
    expect(editar.body.price).toBe('55.00');
  });
});
