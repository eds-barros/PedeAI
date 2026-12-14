import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../common/prisma/prisma.service';
import { CategoriasService } from './categorias.service';

const DATA = new Date('2026-12-01T00:00:00.000Z');
const categoria = (parcial: object = {}) => ({
  id: 'c1',
  empresaId: 'e1',
  nome: 'Pizzas',
  ordem: 1,
  ativo: true,
  criadoEm: DATA,
  atualizadoEm: DATA,
  ...parcial,
});

describe('CategoriasService', () => {
  const prisma = {
    categoria: {
      count: jest.fn(),
      findMany: jest.fn(),
      findFirst: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    },
    $transaction: jest.fn((operacoes: Promise<unknown>[]) => Promise.all(operacoes)),
  };
  const service = new CategoriasService(prisma as unknown as PrismaService);

  beforeEach(() => jest.clearAllMocks());

  it('lista só a empresa ativa, com busca, filtro e ordenação padrão por sortOrder', async () => {
    prisma.categoria.count.mockResolvedValue(1);
    prisma.categoria.findMany.mockResolvedValue([categoria()]);
    const resposta = await service.listar('e1', { search: ' piz ', active: 'all' });
    expect(prisma.categoria.findMany).toHaveBeenCalledWith({
      where: { empresaId: 'e1', ativo: undefined, nome: { contains: 'piz', mode: 'insensitive' } },
      orderBy: [{ ordem: 'asc' }, { id: 'asc' }],
      skip: 0,
      take: 20,
    });
    expect(resposta).toEqual({
      data: [
        {
          id: 'c1',
          name: 'Pizzas',
          sortOrder: 1,
          active: true,
          createdAt: DATA.toISOString(),
          updatedAt: DATA.toISOString(),
        },
      ],
      meta: { page: 1, pageSize: 20, total: 1, totalPages: 1 },
    });
  });

  it('cria com ordem 0 por padrão e recusa nome repetido sem diferenciar maiúsculas', async () => {
    prisma.categoria.findFirst.mockResolvedValueOnce(null);
    prisma.categoria.create.mockResolvedValue(categoria({ ordem: 0 }));
    await service.criar('e1', { name: 'Pizzas' });
    expect(prisma.categoria.create).toHaveBeenCalledWith({ data: { empresaId: 'e1', nome: 'Pizzas', ordem: 0 } });

    prisma.categoria.findFirst.mockResolvedValueOnce({ id: 'outra' });
    await expect(service.criar('e1', { name: 'PIZZAS' })).rejects.toBeInstanceOf(ConflictException);
    expect(prisma.categoria.findFirst).toHaveBeenLastCalledWith({
      where: { empresaId: 'e1', nome: { equals: 'PIZZAS', mode: 'insensitive' } },
      select: { id: true },
    });
  });

  it('atualiza mantendo o próprio nome e recusa null em campo obrigatório', async () => {
    prisma.categoria.findFirst.mockResolvedValueOnce(categoria()).mockResolvedValueOnce({ id: 'c1' });
    prisma.categoria.update.mockResolvedValue(categoria({ nome: 'pizzas' }));
    const resposta = await service.atualizar('e1', 'c1', { name: 'pizzas' });
    expect(resposta.name).toBe('pizzas');
    expect(prisma.categoria.update).toHaveBeenCalledWith({
      where: { id: 'c1' },
      data: { nome: 'pizzas', ordem: undefined },
    });

    await expect(service.atualizar('e1', 'c1', { name: null as unknown as string })).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it('responde 404 para categoria de outra empresa e altera o status', async () => {
    prisma.categoria.findFirst.mockResolvedValueOnce(null);
    await expect(service.buscar('e1', 'c9')).rejects.toBeInstanceOf(NotFoundException);
    expect(prisma.categoria.findFirst).toHaveBeenCalledWith({ where: { id: 'c9', empresaId: 'e1' } });

    prisma.categoria.findFirst.mockResolvedValueOnce(categoria());
    expect((await service.buscar('e1', 'c1')).id).toBe('c1');

    prisma.categoria.findFirst.mockResolvedValueOnce(categoria());
    prisma.categoria.update.mockResolvedValue(categoria({ ativo: false }));
    const resposta = await service.alterarStatus('e1', 'c1', false);
    expect(resposta.active).toBe(false);
    expect(prisma.categoria.update).toHaveBeenCalledWith({ where: { id: 'c1' }, data: { ativo: false } });
  });
});
