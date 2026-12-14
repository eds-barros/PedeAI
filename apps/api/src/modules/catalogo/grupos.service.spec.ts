import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../common/prisma/prisma.service';
import { afirmarRegras, GruposService } from './grupos.service';

const DATA = new Date('2026-12-01T00:00:00.000Z');
const opcao = (parcial: object = {}) => ({
  id: 'o1',
  empresaId: 'e1',
  grupoId: 'g1',
  nome: 'Catupiry',
  preco: new Prisma.Decimal('8'),
  ordem: 0,
  ativo: true,
  criadoEm: DATA,
  atualizadoEm: DATA,
  ...parcial,
});
const grupo = (parcial: object = {}) => ({
  id: 'g1',
  empresaId: 'e1',
  produtoId: 'p1',
  nome: 'Borda',
  minSelecao: 0,
  maxSelecao: 1,
  ordem: 1,
  ativo: true,
  criadoEm: DATA,
  atualizadoEm: DATA,
  opcoes: [opcao(), opcao({ id: 'o2', nome: 'Cheddar', ordem: 1 })],
  ...parcial,
});

async function erroDe(promessa: Promise<unknown>) {
  try {
    await promessa;
  } catch (erro) {
    return erro as BadRequestException;
  }
  throw new Error('deveria ter falhado');
}

const campos = (erro: BadRequestException) =>
  (erro.getResponse() as { errors: { field: string }[] }).errors.map((e) => e.field);

describe('GruposService', () => {
  const tx = {
    opcaoAdicional: { deleteMany: jest.fn(), update: jest.fn(), create: jest.fn() },
    grupoAdicional: { update: jest.fn() },
  };
  const prisma = {
    grupoAdicional: { count: jest.fn(), findMany: jest.fn(), findFirst: jest.fn(), create: jest.fn(), update: jest.fn() },
    produto: { findFirst: jest.fn() },
    $transaction: jest.fn(),
  };
  const service = new GruposService(prisma as unknown as PrismaService);

  beforeEach(() => {
    jest.resetAllMocks();
    prisma.$transaction.mockImplementation((arg: unknown) =>
      typeof arg === 'function' ? (arg as (t: typeof tx) => Promise<unknown>)(tx) : Promise.all(arg as Promise<unknown>[]),
    );
  });

  it('lista filtrando por produto e devolve os itens com preço de duas casas', async () => {
    prisma.grupoAdicional.count.mockResolvedValue(1);
    prisma.grupoAdicional.findMany.mockResolvedValue([grupo()]);
    const resposta = await service.listar('e1', { productId: 'p1', search: 'bor' });
    expect(prisma.grupoAdicional.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { empresaId: 'e1', ativo: true, produtoId: 'p1', nome: { contains: 'bor', mode: 'insensitive' } },
        orderBy: [{ ordem: 'asc' }, { id: 'asc' }],
      }),
    );
    expect(resposta.data[0]).toMatchObject({
      productId: 'p1',
      minSelect: 0,
      maxSelect: 1,
      options: [
        { id: 'o1', name: 'Catupiry', price: '8.00', sortOrder: 0, active: true },
        { id: 'o2', name: 'Cheddar', price: '8.00' },
      ],
    });
    expect(resposta.meta).toEqual({ page: 1, pageSize: 20, total: 1, totalPages: 1 });
  });

  it('devolve os grupos de um produto, inclusive inativos', async () => {
    prisma.grupoAdicional.findMany.mockResolvedValue([grupo({ ativo: false })]);
    const grupos = await service.doProduto('e1', 'p1');
    expect(prisma.grupoAdicional.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { empresaId: 'e1', produtoId: 'p1' } }),
    );
    expect(grupos[0].active).toBe(false);
  });

  it('cria o grupo com os itens; ordem do item cai na posição quando não vem', async () => {
    prisma.produto.findFirst.mockResolvedValue({ id: 'p1' });
    prisma.grupoAdicional.findFirst.mockResolvedValue(null);
    prisma.grupoAdicional.create.mockResolvedValue(grupo());
    await service.criar('e1', {
      productId: 'p1',
      name: 'Borda',
      maxSelect: 1,
      options: [
        { name: 'Catupiry', price: '8' },
        { name: 'Cheddar', price: '8.00', sortOrder: 5, active: false },
      ],
    });
    const dados = prisma.grupoAdicional.create.mock.calls[0][0].data;
    expect(dados).toMatchObject({ empresaId: 'e1', produtoId: 'p1', minSelecao: 0, maxSelecao: 1, ordem: 0, ativo: true });
    expect(dados.opcoes.create).toEqual([
      { empresaId: 'e1', nome: 'Catupiry', preco: new Prisma.Decimal('8'), ordem: 0, ativo: true },
      { empresaId: 'e1', nome: 'Cheddar', preco: new Prisma.Decimal('8'), ordem: 5, ativo: false },
    ]);
  });

  it('recusa produto de outra empresa e nome repetido no produto', async () => {
    const entrada = { productId: 'p9', name: 'Borda', maxSelect: 1, options: [{ name: 'A', price: '1' }] };
    prisma.produto.findFirst.mockResolvedValueOnce(null);
    expect(campos(await erroDe(service.criar('e1', entrada)))).toEqual(['productId']);

    prisma.produto.findFirst.mockResolvedValueOnce({ id: 'p1' });
    prisma.grupoAdicional.findFirst.mockResolvedValueOnce({ id: 'g2' });
    await expect(service.criar('e1', { ...entrada, productId: 'p1' })).rejects.toBeInstanceOf(ConflictException);
    expect(prisma.grupoAdicional.findFirst).toHaveBeenCalledWith({
      where: { produtoId: 'p1', nome: { equals: 'Borda', mode: 'insensitive' } },
      select: { id: true },
    });
  });

  it('aplica as regras de mínimo, máximo, nomes e ids', () => {
    const regras = (min: number, max: number, opcoes: { id?: string; nome: string; ativo: boolean }[], ids: string[] = []) => {
      try {
        afirmarRegras(min, max, opcoes, new Set(ids));
        return [];
      } catch (erro) {
        return campos(erro as BadRequestException);
      }
    };
    expect(regras(0, 1, [{ nome: 'A', ativo: true }])).toEqual([]);
    expect(regras(2, 1, [{ nome: 'A', ativo: true }, { nome: 'B', ativo: true }])).toEqual(['maxSelect']);
    expect(regras(2, 2, [{ nome: 'A', ativo: true }, { nome: 'B', ativo: false }])).toEqual(['minSelect']);
    expect(regras(0, 1, [{ nome: 'Bacon', ativo: true }, { nome: 'bacon', ativo: true }])).toEqual(['options.1.name']);
    expect(regras(0, 1, [{ id: 'x', nome: 'A', ativo: true }])).toEqual(['options.0.id']);
    expect(
      regras(0, 1, [{ id: 'o1', nome: 'A', ativo: true }, { id: 'o1', nome: 'B', ativo: true }], ['o1']),
    ).toEqual(['options.1.id']);
  });

  it('PATCH com options mantém, cria e apaga itens numa transação', async () => {
    prisma.grupoAdicional.findFirst
      .mockResolvedValueOnce(grupo())
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(grupo({ maxSelecao: 2 }));
    const resposta = await service.atualizar('e1', 'g1', {
      productId: 'p1',
      name: 'Bordas',
      maxSelect: 2,
      options: [
        { id: 'o2', name: 'Cheddar', price: '9.50' },
        { name: 'Chocolate', price: '12' },
      ],
    });
    expect(tx.opcaoAdicional.deleteMany).toHaveBeenCalledWith({ where: { grupoId: 'g1', id: { notIn: ['o2'] } } });
    expect(tx.opcaoAdicional.update).toHaveBeenCalledWith({
      where: { id: 'o2' },
      data: { nome: 'Cheddar', preco: new Prisma.Decimal('9.5'), ordem: 0, ativo: true },
    });
    expect(tx.opcaoAdicional.create).toHaveBeenCalledWith({
      data: { empresaId: 'e1', grupoId: 'g1', nome: 'Chocolate', preco: new Prisma.Decimal('12'), ordem: 1, ativo: true },
    });
    expect(tx.grupoAdicional.update).toHaveBeenCalledWith({
      where: { id: 'g1' },
      data: { nome: 'Bordas', minSelecao: undefined, maxSelecao: 2, ordem: undefined, ativo: undefined },
    });
    expect(resposta.maxSelect).toBe(2);
  });

  it('PATCH sem options não mexe nos itens, mas confere o mínimo contra eles', async () => {
    prisma.grupoAdicional.findFirst.mockResolvedValueOnce(grupo()).mockResolvedValueOnce(grupo({ ordem: 3 }));
    await service.atualizar('e1', 'g1', { sortOrder: 3 });
    expect(tx.opcaoAdicional.deleteMany).not.toHaveBeenCalled();

    prisma.grupoAdicional.findFirst.mockResolvedValueOnce(grupo());
    expect(campos(await erroDe(service.atualizar('e1', 'g1', { minSelect: 3, maxSelect: 3 })))).toEqual(['minSelect']);
  });

  it('PATCH recusa troca de produto, null em campo obrigatório e grupo de outra empresa', async () => {
    prisma.grupoAdicional.findFirst.mockResolvedValueOnce(grupo());
    expect(campos(await erroDe(service.atualizar('e1', 'g1', { productId: 'p2' })))).toEqual(['productId']);

    const nulo = { options: null } as unknown as { options: [] };
    expect(campos(await erroDe(service.atualizar('e1', 'g1', nulo)))).toEqual(['options']);

    prisma.grupoAdicional.findFirst.mockResolvedValueOnce(null);
    await expect(service.atualizar('e1', 'g9', { name: 'X' })).rejects.toBeInstanceOf(NotFoundException);
  });

  it('consulta e altera o status', async () => {
    prisma.grupoAdicional.findFirst.mockResolvedValueOnce(null);
    await expect(service.buscar('e1', 'g9')).rejects.toBeInstanceOf(NotFoundException);

    prisma.grupoAdicional.findFirst.mockResolvedValueOnce(grupo());
    prisma.grupoAdicional.update.mockResolvedValue(grupo({ ativo: false }));
    expect((await service.alterarStatus('e1', 'g1', false)).active).toBe(false);
  });
});
