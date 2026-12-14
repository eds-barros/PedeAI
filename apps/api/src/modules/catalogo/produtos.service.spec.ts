import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { Prisma, UnidadeProduto } from '@prisma/client';
import { PrismaService } from '../../common/prisma/prisma.service';
import { GruposService } from './grupos.service';
import { ProdutosService } from './produtos.service';

const DATA = new Date('2026-12-01T00:00:00.000Z');
const produto = (parcial: object = {}) => ({
  id: 'p1',
  empresaId: 'e1',
  categoriaId: 'c1',
  setorProducaoId: null,
  nome: 'Margherita',
  descricao: null,
  codigo: 'PZ-1',
  unidade: UnidadeProduto.UN,
  preco: new Prisma.Decimal('49.9'),
  ncm: null,
  cfop: null,
  ativo: true,
  criadoEm: DATA,
  atualizadoEm: DATA,
  categoria: { id: 'c1', nome: 'Pizzas' },
  setorProducao: null,
  ...parcial,
});

const entrada = {
  name: 'Margherita',
  categoryId: 'c1',
  unit: UnidadeProduto.UN,
  price: '49.9',
};

describe('ProdutosService', () => {
  const prisma = {
    produto: { count: jest.fn(), findMany: jest.fn(), findFirst: jest.fn(), create: jest.fn(), update: jest.fn() },
    categoria: { findFirst: jest.fn() },
    setorProducao: { findFirst: jest.fn() },
    $transaction: jest.fn((operacoes: Promise<unknown>[]) => Promise.all(operacoes)),
  };
  const grupos = { doProduto: jest.fn() };
  const service = new ProdutosService(prisma as unknown as PrismaService, grupos as unknown as GruposService);

  beforeEach(() => {
    jest.resetAllMocks();
    prisma.$transaction.mockImplementation((operacoes: Promise<unknown>[]) => Promise.all(operacoes));
  });

  it('busca por nome ou código e devolve o preço com duas casas', async () => {
    prisma.produto.count.mockResolvedValue(1);
    prisma.produto.findMany.mockResolvedValue([produto()]);
    const resposta = await service.listar('e1', { search: 'pz', sort: 'price', order: 'desc' });
    expect(prisma.produto.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          empresaId: 'e1',
          ativo: true,
          OR: [
            { nome: { contains: 'pz', mode: 'insensitive' } },
            { codigo: { contains: 'pz', mode: 'insensitive' } },
          ],
        },
        orderBy: [{ preco: 'desc' }, { id: 'asc' }],
      }),
    );
    expect(resposta.data[0]).toMatchObject({
      price: '49.90',
      category: { id: 'c1', name: 'Pizzas' },
      productionSector: null,
    });
  });

  it('cria com categoria e setor ativos da empresa', async () => {
    prisma.categoria.findFirst.mockResolvedValue({ id: 'c1', ativo: true });
    prisma.setorProducao.findFirst.mockResolvedValue({ id: 's1', ativo: true });
    prisma.produto.findFirst.mockResolvedValue(null);
    prisma.produto.create.mockResolvedValue(
      produto({ setorProducaoId: 's1', setorProducao: { id: 's1', nome: 'Forno' } }),
    );
    const criado = await service.criar('e1', { ...entrada, productionSectorId: 's1', code: 'PZ-1' });
    expect(criado.productionSector).toEqual({ id: 's1', name: 'Forno' });
    expect(prisma.categoria.findFirst).toHaveBeenCalledWith({ where: { id: 'c1', empresaId: 'e1' } });
    expect(prisma.setorProducao.findFirst).toHaveBeenCalledWith({ where: { id: 's1', empresaId: 'e1' } });
    const dados = prisma.produto.create.mock.calls[0][0].data;
    expect(dados).toMatchObject({ empresaId: 'e1', codigo: 'PZ-1', setorProducaoId: 's1', descricao: null });
    expect(dados.preco.toFixed(2)).toBe('49.90');
  });

  it('recusa categoria e setor de outra empresa ou inativos, com erro por campo', async () => {
    prisma.categoria.findFirst.mockResolvedValueOnce(null);
    prisma.setorProducao.findFirst.mockResolvedValueOnce({ id: 's1', ativo: false });
    const erro = await service.criar('e1', { ...entrada, productionSectorId: 's1' }).catch((e: unknown) => e);
    expect(erro).toBeInstanceOf(BadRequestException);
    expect((erro as BadRequestException).getResponse()).toMatchObject({
      errors: [
        { field: 'categoryId', message: 'Categoria não encontrada.' },
        { field: 'productionSectorId', message: 'Este setor de produção está inativo.' },
      ],
    });

    prisma.categoria.findFirst.mockResolvedValueOnce({ id: 'c1', ativo: false });
    prisma.setorProducao.findFirst.mockResolvedValueOnce(null);
    const outro = await service.criar('e1', { ...entrada, productionSectorId: 's9' }).catch((e: unknown) => e);
    expect((outro as BadRequestException).getResponse()).toMatchObject({
      errors: [
        { field: 'categoryId', message: 'Esta categoria está inativa.' },
        { field: 'productionSectorId', message: 'Setor de produção não encontrado.' },
      ],
    });
    expect(prisma.produto.create).not.toHaveBeenCalled();
  });

  it('recusa nome ou código repetidos sem diferenciar maiúsculas', async () => {
    prisma.categoria.findFirst.mockResolvedValue({ id: 'c1', ativo: true });
    prisma.produto.findFirst.mockResolvedValueOnce({ id: 'outro' });
    await expect(service.criar('e1', entrada)).rejects.toThrow('Já existe um produto com este nome.');

    prisma.produto.findFirst.mockResolvedValueOnce(null).mockResolvedValueOnce({ id: 'outro' });
    await expect(service.criar('e1', { ...entrada, code: 'pz-1' })).rejects.toBeInstanceOf(ConflictException);
    expect(prisma.produto.findFirst).toHaveBeenLastCalledWith({
      where: { empresaId: 'e1', codigo: { equals: 'pz-1', mode: 'insensitive' } },
      select: { id: true },
    });
  });

  it('no PATCH só valida a referência que mudou e apaga opcionais com null', async () => {
    // Produto numa categoria que foi desativada depois: editar o preço não exige trocar de categoria.
    prisma.produto.findFirst.mockResolvedValueOnce(produto({ setorProducaoId: 's1' }));
    prisma.produto.update.mockResolvedValue(produto({ preco: new Prisma.Decimal('52') }));
    const resposta = await service.atualizar('e1', 'p1', {
      categoryId: 'c1',
      productionSectorId: null,
      price: '52',
      code: null,
    });
    expect(resposta.price).toBe('52.00');
    expect(prisma.categoria.findFirst).not.toHaveBeenCalled();
    expect(prisma.setorProducao.findFirst).not.toHaveBeenCalled();
    const dados = prisma.produto.update.mock.calls[0][0].data;
    expect(dados).toMatchObject({ categoriaId: 'c1', setorProducaoId: null, codigo: null, nome: undefined });
    expect(dados.preco.toFixed(2)).toBe('52.00');

    prisma.produto.findFirst.mockResolvedValueOnce(produto());
    prisma.categoria.findFirst.mockResolvedValueOnce({ id: 'c2', ativo: false });
    await expect(service.atualizar('e1', 'p1', { categoryId: 'c2' })).rejects.toBeInstanceOf(BadRequestException);

    await expect(service.atualizar('e1', 'p1', { price: null as unknown as string })).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it('valida setor novo no PATCH e mantém unidade e preço quando ausentes', async () => {
    prisma.produto.findFirst.mockResolvedValueOnce(produto()).mockResolvedValueOnce(null);
    prisma.setorProducao.findFirst.mockResolvedValueOnce({ id: 's2', ativo: true });
    prisma.produto.update.mockResolvedValue(produto());
    await service.atualizar('e1', 'p1', { productionSectorId: 's2', name: 'Margherita' });
    expect(prisma.setorProducao.findFirst).toHaveBeenCalledWith({ where: { id: 's2', empresaId: 'e1' } });
    const dados = prisma.produto.update.mock.calls[0][0].data;
    expect(dados.unidade).toBeUndefined();
    expect(dados.preco).toBeUndefined();
  });

  it('responde 404 para produto de outra empresa e altera o status', async () => {
    prisma.produto.findFirst.mockResolvedValueOnce(null);
    await expect(service.buscar('e1', 'p9')).rejects.toBeInstanceOf(NotFoundException);

    prisma.produto.findFirst.mockResolvedValueOnce(produto());
    grupos.doProduto.mockResolvedValue([{ id: 'g1' }]);
    const detalhe = await service.buscar('e1', 'p1');
    expect(detalhe.code).toBe('PZ-1');
    expect(detalhe.optionGroups).toEqual([{ id: 'g1' }]);
    expect(grupos.doProduto).toHaveBeenCalledWith('e1', 'p1');

    prisma.produto.findFirst.mockResolvedValueOnce(produto());
    prisma.produto.update.mockResolvedValue(produto({ ativo: false }));
    expect((await service.alterarStatus('e1', 'p1', false)).active).toBe(false);
  });
});
