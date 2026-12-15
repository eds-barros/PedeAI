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

  describe('grupos de adicionais', () => {
    const borda = {
      name: 'Borda',
      minSelect: 0,
      maxSelect: 1,
      sortOrder: 2,
      active: true,
      options: [
        { name: 'Catupiry', price: '8.00', sortOrder: 0, active: true },
        { name: 'Cheddar', price: '8', sortOrder: 1, active: true },
      ],
    };
    let grupo = '';

    it('cria do jeito que o formulário do produto manda e aparece no detalhe do produto', async () => {
      const criado = await como('gerente').post('/product-option-groups', { productId: margherita, ...borda });
      expect(criado.status).toBe(201);
      expect(criado.body).toMatchObject({
        productId: margherita,
        name: 'Borda',
        minSelect: 0,
        maxSelect: 1,
        active: true,
        options: [
          { name: 'Catupiry', price: '8.00', sortOrder: 0, active: true },
          { name: 'Cheddar', price: '8.00', sortOrder: 1, active: true },
        ],
      });
      grupo = criado.body.id;

      const tamanho = await como('admin').post('/product-option-groups', {
        productId: margherita,
        name: 'Tamanho',
        minSelect: 1,
        maxSelect: 1,
        sortOrder: 1,
        options: [
          { name: 'Média', price: '0' },
          { name: 'Grande', price: '10' },
        ],
      });
      expect(tamanho.status).toBe(201);

      const detalhe = await como('garcom').get(`/products/${margherita}`);
      expect(detalhe.status).toBe(200);
      expect(detalhe.body.optionGroups.map((g: { name: string }) => g.name)).toEqual(['Tamanho', 'Borda']);

      const lista = await como('garcom').get(`/product-option-groups?productId=${margherita}&sort=name`);
      expect(lista.body.meta.total).toBe(2);
      expect(lista.body.data.map((g: { name: string }) => g.name)).toEqual(['Borda', 'Tamanho']);
    });

    it('valida mínimo, máximo, itens e nome repetido no produto', async () => {
      const base = { productId: margherita, name: 'Extras', maxSelect: 3, options: [{ name: 'Bacon', price: '5' }] };

      const semItem = await como('admin').post('/product-option-groups', { ...base, options: [] });
      expect(semItem.status).toBe(400);
      expect(semItem.body.errors).toEqual([{ field: 'options', message: 'Inclua ao menos um item.' }]);

      const minMaior = await como('admin').post('/product-option-groups', { ...base, minSelect: 4 });
      expect(minMaior.status).toBe(400);
      expect(minMaior.body.errors.map((e: { field: string }) => e.field)).toEqual(['maxSelect', 'minSelect']);

      const itemRuim = await como('admin').post('/product-option-groups', {
        ...base,
        options: [{ name: '', price: '5,00' }, { name: 'Bacon', price: '5', extra: 1 }],
      });
      expect(itemRuim.status).toBe(400);
      expect(itemRuim.body.errors.map((e: { field: string }) => e.field)).toEqual([
        'options.0.name',
        'options.0.price',
        'options.1.extra',
      ]);

      const repetido = await como('admin').post('/product-option-groups', { ...base, name: 'borda' });
      expect(repetido.status).toBe(409);
      expect(repetido.body.message).toBe('Este produto já tem um grupo com este nome.');
    });

    it('PATCH troca a lista de itens: mantém pelo id, cria os novos e tira os que saíram', async () => {
      const atual = await como('admin').get(`/product-option-groups/${grupo}`);
      const [catupiry, cheddar] = atual.body.options;

      const trocado = await como('admin').patch(`/product-option-groups/${grupo}`, {
        productId: margherita,
        ...borda,
        maxSelect: 2,
        options: [
          { id: cheddar.id, name: 'Catupiry', price: '9.00', sortOrder: 0, active: true },
          { id: catupiry.id, name: 'Cheddar', price: '8.00', sortOrder: 1, active: false },
          { name: 'Chocolate', price: '12.00', sortOrder: 2, active: true },
        ],
      });
      expect(trocado.status).toBe(200);
      expect(trocado.body.maxSelect).toBe(2);
      expect(trocado.body.options).toMatchObject([
        { id: cheddar.id, name: 'Catupiry', price: '9.00' },
        { id: catupiry.id, name: 'Cheddar', active: false },
        { name: 'Chocolate', price: '12.00' },
      ]);

      const enxuto = await como('admin').patch(`/product-option-groups/${grupo}`, {
        options: [{ id: cheddar.id, name: 'Catupiry', price: '9.00' }],
      });
      expect(enxuto.body.options).toHaveLength(1);
      expect(await prisma.opcaoAdicional.count({ where: { grupoId: grupo } })).toBe(1);

      const mudarProduto = await como('admin').patch(`/product-option-groups/${grupo}`, { productId: forno });
      expect(mudarProduto.status).toBe(400);
      expect(mudarProduto.body.errors).toEqual([{ field: 'productId', message: 'O grupo não pode mudar de produto.' }]);
    });

    it('item de outro grupo não entra; Garçom não escreve; outra empresa não vê', async () => {
      const outro = await como('admin').get(`/product-option-groups?productId=${margherita}&search=tam`);
      const itemDeOutroGrupo = outro.body.data[0].options[0].id;
      const invasao = await como('admin').patch(`/product-option-groups/${grupo}`, {
        options: [{ id: itemDeOutroGrupo, name: 'Média', price: '0' }],
      });
      expect(invasao.status).toBe(400);
      expect(invasao.body.errors).toEqual([{ field: 'options.0.id', message: 'Este item não pertence ao grupo.' }]);

      expect((await como('garcom').patch(`/product-option-groups/${grupo}/status`, { active: false })).status).toBe(403);
      expect((await como('outra').get(`/product-option-groups/${grupo}`)).status).toBe(404);
      expect((await como('outra').get('/product-option-groups?active=all')).body.meta.total).toBe(0);
      const alheio = await como('outra').post('/product-option-groups', {
        productId: margherita,
        name: 'Borda',
        maxSelect: 1,
        options: [{ name: 'X', price: '1' }],
      });
      expect(alheio.status).toBe(400);
      expect(alheio.body.errors).toEqual([{ field: 'productId', message: 'Produto não encontrado.' }]);

      const desativado = await como('admin').patch(`/product-option-groups/${grupo}/status`, { active: false });
      expect(desativado.body.active).toBe(false);
      expect((await como('admin').get(`/product-option-groups?productId=${margherita}`)).body.meta.total).toBe(1);
      const detalhe = await como('admin').get(`/products/${margherita}`);
      expect(detalhe.body.optionGroups).toHaveLength(2);
    });
  });

  describe('importação de produtos por CSV', () => {
    const CABECALHO = 'nome;codigo;categoria;setor;unidade;preco;ncm;cfop;ativo';
    const enviar = (apelido: string, conteudo: string | Buffer, dryRun: string | null = 'true') =>
      request(app.getHttpServer())
        .post(`/api/v1/products/import${dryRun === null ? '' : `?dryRun=${dryRun}`}`)
        .set('Authorization', `Bearer ${tokens[apelido]}`)
        .attach('file', Buffer.isBuffer(conteudo) ? conteudo : Buffer.from(conteudo, 'utf8'), 'produtos.csv');

    const arquivo = [
      `\uFEFF${CABECALHO}`,
      'Esfiha de carne;ESF-01;Esfihas;Forno;UN;7,50;2106.90.90;5102;sim',
      'Esfiha de queijo;ESF-02;esfihas;;UN;R$ 7,00;;;',
      'Esfiha de queijo e tomate;esf-02;Esfihas;;un;8.00;;;não',
      'Sem preço;;Esfihas;;UN;;;;',
      'Kibe;;Salgados;;UN;6;;;',
      'Esfiha de carne;;Esfihas;;UN;7;;;',
    ].join('\r\n');

    it('a prévia aponta os erros por linha e não grava nada', async () => {
      await como('admin').post('/categories', { name: 'Esfihas' });
      const previa = await enviar('admin', arquivo);
      expect(previa.status).toBe(200);
      expect(previa.body).toEqual({
        dryRun: true,
        totalLines: 6,
        validLines: 3,
        invalidLines: 3,
        created: 2,
        updated: 1,
        errors: [
          { line: 5, field: 'preco', message: 'Informe o preço.' },
          { line: 6, field: 'categoria', message: 'Categoria não encontrada nesta empresa.' },
          { line: 7, field: 'nome', message: 'Já existe um produto com este nome.' },
        ],
      });
      expect((await como('admin').get('/products?search=esf')).body.meta.total).toBe(0);
    });

    it('a confirmação grava as válidas; reimportar o mesmo código atualiza sem mexer na descrição', async () => {
      const gravado = await enviar('gerente', arquivo, 'false');
      expect(gravado.status).toBe(200);
      expect(gravado.body).toMatchObject({ dryRun: false, created: 2, updated: 1, invalidLines: 3 });

      const lista = await como('admin').get('/products?search=esf&active=all&sort=code');
      expect(lista.body.data).toMatchObject([
        { name: 'Esfiha de carne', code: 'ESF-01', price: '7.50', ncm: '21069090', cfop: '5102', active: true },
        { name: 'Esfiha de queijo e tomate', code: 'esf-02', price: '8.00', unit: 'UN', active: false },
      ]);
      expect(lista.body.data[0].productionSector.name).toBe('Forno');
      expect(lista.body.data[1].productionSector).toBeNull();

      const carne = lista.body.data[0].id;
      await como('admin').patch(`/products/${carne}`, { description: 'Massa fina' });
      const reimporta = await enviar('admin', `${CABECALHO}\nEsfiha de carne;esf-01;Esfihas;;UN;9;;;`, 'false');
      expect(reimporta.body).toMatchObject({ created: 0, updated: 1 });
      const depois = await como('admin').get(`/products/${carne}`);
      expect(depois.body).toMatchObject({ price: '9.00', description: 'Massa fina', productionSector: null, ncm: null });
    });

    it('recusa dryRun, arquivo, cabeçalho, tamanho e codificação errados com 400', async () => {
      const semDry = await enviar('admin', arquivo, null);
      expect(semDry.status).toBe(400);
      expect(semDry.body.errors).toEqual([{ field: 'dryRun', message: 'Informe dryRun=true ou dryRun=false.' }]);

      const semArquivo = await request(app.getHttpServer())
        .post('/api/v1/products/import?dryRun=true')
        .set('Authorization', `Bearer ${tokens.admin}`)
        .send({ file: 'x' });
      expect(semArquivo.status).toBe(400);
      expect(semArquivo.body.errors).toEqual([{ field: 'file', message: 'Envie o arquivo no campo file.' }]);

      const cabecalho = await enviar('admin', 'nome,preco\nA,1');
      expect(cabecalho.status).toBe(400);
      expect(cabecalho.body.message).toBe('Faltam as colunas codigo, categoria, setor, unidade, ncm, cfop, ativo.');

      const grande = await enviar('admin', Buffer.alloc(2 * 1024 * 1024 + 10, 'a'));
      expect(grande.status).toBe(400);
      expect(grande.body.errors).toEqual([{ field: 'file', message: 'O arquivo passa de 2 MB.' }]);

      const ansi = await enviar('admin', Buffer.from(`${CABECALHO}\nP\u00e3o;;Esfihas;;UN;1;;;`, 'latin1'));
      expect(ansi.status).toBe(400);
      expect(ansi.body.message).toBe('Salve o arquivo em UTF-8.');
    });

    it('arquivo grande dentro do limite passa, e 5.001 linhas é recusado', async () => {
      // 1,5 MB: acima do limite padrão de corpo do Fastify (1 MB), abaixo do da importação (2 MB).
      const enchimento = ';;;;;;;;\n'.repeat(160_000);
      const folgado = await enviar('admin', `${CABECALHO}\n${enchimento}Esfiha de frango;;Esfihas;;UN;8;;;`);
      expect(folgado.status).toBe(200);
      expect(folgado.body.totalLines).toBe(1);

      const linhas = Array.from({ length: 5001 }, (_, i) => `P${i};;Esfihas;;UN;1;;;`).join('\n');
      const demais = await enviar('admin', `${CABECALHO}\n${linhas}`);
      expect(demais.status).toBe(400);
      expect(demais.body.message).toBe('O arquivo passa de 5.000 linhas.');
    });

    it('Garçom não importa; outra empresa não enxerga as categorias da pizzaria', async () => {
      expect((await enviar('garcom', arquivo)).status).toBe(403);
      const alheio = await enviar('outra', `${CABECALHO}\nEsfiha;;Esfihas;;UN;7;;;`);
      expect(alheio.body.errors).toEqual([
        { line: 2, field: 'categoria', message: 'Categoria não encontrada nesta empresa.' },
      ]);
    });
  });
});
