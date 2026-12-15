import { BadRequestException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../common/prisma/prisma.service';
import { classificar, decodificar, ImportacaoService } from './importacao.service';

const CABECALHO = 'nome;codigo;categoria;setor;unidade;preco;ncm;cfop;ativo';
const csv = (...linhas: string[]) => Buffer.from([CABECALHO, ...linhas].join('\n'), 'utf8');

const catalogo = () => ({
  categorias: new Map([
    ['pizzas', { id: 'cat-pizzas', ativo: true }],
    ['antigas', { id: 'cat-antigas', ativo: false }],
  ]),
  setores: new Map([
    ['forno', { id: 'set-forno', ativo: true }],
    ['velho', { id: 'set-velho', ativo: false }],
  ]),
  produtos: [
    { id: 'p1', nome: 'Margherita', codigo: 'PZ-1', categoriaId: 'cat-antigas', setorProducaoId: 'set-velho' },
    { id: 'p2', nome: 'Calabresa', codigo: null, categoriaId: 'cat-pizzas', setorProducaoId: null },
  ],
});

const registro = (linha: number, valores: Partial<Record<string, string>>) => ({
  linha,
  valores: {
    nome: '',
    codigo: '',
    categoria: 'Pizzas',
    setor: '',
    unidade: 'UN',
    preco: '10',
    ncm: '',
    cfop: '',
    ativo: '',
    ...valores,
  },
});

async function erroDe(promessa: Promise<unknown>) {
  try {
    await promessa;
  } catch (erro) {
    return (erro as BadRequestException).getResponse();
  }
  throw new Error('deveria ter falhado');
}

describe('classificar', () => {
  it('atualiza pelo código, cria com código vazio ou novo, e a segunda linha do código novo atualiza', () => {
    const { rascunhos, errors, invalidas } = classificar(
      [
        registro(2, { nome: 'Margherita Especial', codigo: 'pz-1', preco: '49,90', ncm: '2106.90.90', ativo: 'não' }),
        registro(3, { nome: 'Portuguesa', setor: 'forno' }),
        registro(4, { nome: 'Frango', codigo: 'PZ-9' }),
        registro(5, { nome: 'Frango com Catupiry', codigo: 'pz-9' }),
      ],
      catalogo(),
    );
    expect(errors).toEqual([]);
    expect(invalidas).toBe(0);
    expect(rascunhos.map((r) => [r.linha, r.produtoId, r.mesmaQue])).toEqual([
      [2, 'p1', undefined],
      [3, undefined, undefined],
      [4, undefined, undefined],
      [5, undefined, 4],
    ]);
    expect(rascunhos[0].dados).toEqual({
      nome: 'Margherita Especial',
      codigo: 'pz-1',
      categoriaId: 'cat-pizzas',
      setorProducaoId: null,
      unidade: 'UN',
      preco: '49.90',
      ncm: '21069090',
      cfop: null,
      ativo: false,
    });
    expect(rascunhos[1].dados.setorProducaoId).toBe('set-forno');
  });

  it('aponta cada campo inválido na linha do arquivo', () => {
    const { rascunhos, errors, invalidas } = classificar(
      [
        registro(2, { nome: '', categoria: '', unidade: 'caixa', preco: '', ncm: '123', cfop: '51', ativo: 'talvez' }),
        registro(3, { nome: 'x'.repeat(121), codigo: 'c'.repeat(41), categoria: 'Bebidas', setor: 'Bar', preco: '1.234' }),
        registro(4, { nome: 'Nova', categoria: 'Antigas', setor: 'Velho' }),
      ],
      catalogo(),
    );
    expect(rascunhos).toEqual([]);
    expect(invalidas).toBe(3);
    expect(errors.map((e) => `${e.line}:${e.field}`)).toEqual([
      '2:nome',
      '2:categoria',
      '2:unidade',
      '2:preco',
      '2:ncm',
      '2:cfop',
      '2:ativo',
      '3:nome',
      '3:codigo',
      '3:categoria',
      '3:setor',
      '3:preco',
      '4:categoria',
      '4:setor',
    ]);
    expect(errors.find((e) => e.line === 4 && e.field === 'categoria')?.message).toBe('Esta categoria está inativa.');
  });

  it('mantém categoria e setor inativos de quem já estava neles', () => {
    const { errors } = classificar(
      [registro(2, { nome: 'Margherita', codigo: 'PZ-1', categoria: 'antigas', setor: 'velho' })],
      catalogo(),
    );
    expect(errors).toEqual([]);
  });

  it('o nome é único na empresa: contra o banco e contra as linhas anteriores, liberando o de quem foi renomeado', () => {
    const { rascunhos, errors } = classificar(
      [
        registro(2, { nome: 'calabresa' }),
        registro(3, { nome: 'Napolitana' }),
        registro(4, { nome: 'napolitana' }),
        registro(5, { nome: 'Margherita Nova', codigo: 'PZ-1' }),
        registro(6, { nome: 'Margherita' }),
      ],
      catalogo(),
    );
    expect(errors).toEqual([
      { line: 2, field: 'nome', message: 'Já existe um produto com este nome.' },
      { line: 4, field: 'nome', message: 'Já existe um produto com este nome.' },
    ]);
    expect(rascunhos.map((r) => r.linha)).toEqual([3, 5, 6]);
  });
});

describe('ImportacaoService', () => {
  const tx = { produto: { create: jest.fn(), update: jest.fn() } };
  const prisma = {
    categoria: { findMany: jest.fn() },
    setorProducao: { findMany: jest.fn() },
    produto: { findMany: jest.fn() },
    $transaction: jest.fn(),
  };
  const service = new ImportacaoService(prisma as unknown as PrismaService);

  beforeEach(() => {
    jest.resetAllMocks();
    prisma.categoria.findMany.mockResolvedValue([{ id: 'cat-pizzas', nome: 'Pizzas', ativo: true }]);
    prisma.setorProducao.findMany.mockResolvedValue([]);
    prisma.produto.findMany.mockResolvedValue([
      { id: 'p1', nome: 'Margherita', codigo: 'PZ-1', categoriaId: 'cat-pizzas', setorProducaoId: null },
    ]);
    prisma.$transaction.mockImplementation((fn: (t: typeof tx) => Promise<unknown>) => fn(tx));
    let n = 0;
    tx.produto.create.mockImplementation(() => Promise.resolve({ id: `novo-${(n += 1)}` }));
  });

  it('dryRun conta o que faria e não grava', async () => {
    const resultado = await service.importar(
      'e1',
      csv('Margherita;PZ-1;Pizzas;;UN;50;;;', 'Nova;;Pizzas;;UN;;;;'),
      true,
    );
    expect(resultado).toEqual({
      dryRun: true,
      totalLines: 2,
      validLines: 1,
      invalidLines: 1,
      created: 0,
      updated: 1,
      errors: [{ line: 3, field: 'preco', message: 'Informe o preço.' }],
    });
    expect(prisma.$transaction).not.toHaveBeenCalled();
    expect(prisma.produto.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { empresaId: 'e1' } }));
  });

  it('grava só as linhas válidas numa transação, ligando a segunda linha do código novo à primeira', async () => {
    const resultado = await service.importar(
      'e1',
      csv('Margherita;PZ-1;Pizzas;;UN;50;;;', 'Frango;PZ-2;Pizzas;;UN;40;;;', 'Frango 2;pz-2;Pizzas;;UN;45;;;', 'Ruim;;Nada;;UN;1;;;'),
      false,
    );
    expect(resultado).toMatchObject({ created: 1, updated: 2, validLines: 3, invalidLines: 1 });
    expect(tx.produto.update).toHaveBeenNthCalledWith(1, {
      where: { id: 'p1' },
      data: expect.objectContaining({ nome: 'Margherita', preco: new Prisma.Decimal('50') }),
    });
    expect(tx.produto.create).toHaveBeenCalledTimes(1);
    expect(tx.produto.create.mock.calls[0][0].data).toMatchObject({ empresaId: 'e1', nome: 'Frango', codigo: 'PZ-2' });
    expect(tx.produto.update).toHaveBeenNthCalledWith(2, {
      where: { id: 'novo-1' },
      data: expect.objectContaining({ nome: 'Frango 2', codigo: 'pz-2' }),
    });
  });

  it('não abre transação quando nenhuma linha é válida', async () => {
    const resultado = await service.importar('e1', csv('Ruim;;Nada;;UN;1;;;'), false);
    expect(resultado.validLines).toBe(0);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('cabeçalho errado e arquivo que não é UTF-8 viram 400 no campo file', async () => {
    expect(await erroDe(service.importar('e1', Buffer.from('nome;preco'), true))).toEqual({
      statusCode: 400,
      message: 'Faltam as colunas codigo, categoria, setor, unidade, ncm, cfop, ativo.',
      errors: [{ field: 'file', message: 'Faltam as colunas codigo, categoria, setor, unidade, ncm, cfop, ativo.' }],
    });
    const ansi = Buffer.concat([Buffer.from(`${CABECALHO}\nPão`), Buffer.from([0xe3])]);
    expect(await erroDe(service.importar('e1', ansi, true))).toMatchObject({ message: 'Salve o arquivo em UTF-8.' });
    expect(prisma.categoria.findMany).not.toHaveBeenCalled();
  });

  it('decodificar recusa arquivo acima de 2 MB e já tira o BOM', () => {
    expect(() => decodificar(Buffer.alloc(2 * 1024 * 1024 + 1, 'a'))).toThrow('O arquivo passa de 2 MB.');
    expect(decodificar(Buffer.from('\uFEFFok', 'utf8'))).toBe('ok');
  });

  it('repassa erro do banco sem mascarar', async () => {
    prisma.categoria.findMany.mockRejectedValue(new Error('banco fora'));
    await expect(service.importar('e1', csv('A;;Pizzas;;UN;1;;;'), true)).rejects.toThrow('banco fora');
  });
});
