import { ConflictException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../common/prisma/prisma.service';
import { SetoresService } from './setores.service';

const DATA = new Date('2026-12-01T00:00:00.000Z');
const setor = (parcial: object = {}) => ({
  id: 's1',
  empresaId: 'e1',
  nome: 'Cozinha',
  impressora: null,
  ativo: true,
  criadoEm: DATA,
  atualizadoEm: DATA,
  ...parcial,
});

describe('SetoresService', () => {
  const prisma = {
    setorProducao: {
      count: jest.fn(),
      findMany: jest.fn(),
      findFirst: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    },
    $transaction: jest.fn((operacoes: Promise<unknown>[]) => Promise.all(operacoes)),
  };
  const service = new SetoresService(prisma as unknown as PrismaService);

  beforeEach(() => jest.clearAllMocks());

  it('lista só ativos por padrão, ordenando por nome', async () => {
    prisma.setorProducao.count.mockResolvedValue(0);
    prisma.setorProducao.findMany.mockResolvedValue([]);
    const resposta = await service.listar('e1', { order: 'desc', search: 'coz' });
    expect(prisma.setorProducao.findMany).toHaveBeenCalledWith({
      where: { empresaId: 'e1', ativo: true, nome: { contains: 'coz', mode: 'insensitive' } },
      orderBy: [{ nome: 'desc' }, { id: 'asc' }],
      skip: 0,
      take: 20,
    });
    expect(resposta.meta.totalPages).toBe(0);
  });

  it('cria, edita impressora e recusa nome repetido', async () => {
    prisma.setorProducao.findFirst.mockResolvedValueOnce(null);
    prisma.setorProducao.create.mockResolvedValue(setor({ impressora: 'EPSON' }));
    const criado = await service.criar('e1', { name: 'Cozinha', printerName: 'EPSON' });
    expect(criado.printerName).toBe('EPSON');
    expect(prisma.setorProducao.create).toHaveBeenCalledWith({
      data: { empresaId: 'e1', nome: 'Cozinha', impressora: 'EPSON' },
    });

    prisma.setorProducao.findFirst.mockResolvedValueOnce(setor());
    prisma.setorProducao.update.mockResolvedValue(setor());
    await service.atualizar('e1', 's1', { printerName: null });
    expect(prisma.setorProducao.update).toHaveBeenCalledWith({
      where: { id: 's1' },
      data: { nome: undefined, impressora: null },
    });

    prisma.setorProducao.findFirst.mockResolvedValueOnce(setor()).mockResolvedValueOnce({ id: 'outro' });
    await expect(service.atualizar('e1', 's1', { name: 'Bar' })).rejects.toBeInstanceOf(ConflictException);
  });

  it('esconde setor de outra empresa e altera o status', async () => {
    prisma.setorProducao.findFirst.mockResolvedValueOnce(null);
    await expect(service.alterarStatus('e1', 's9', false)).rejects.toBeInstanceOf(NotFoundException);

    prisma.setorProducao.findFirst.mockResolvedValueOnce(setor());
    expect((await service.buscar('e1', 's1')).name).toBe('Cozinha');

    prisma.setorProducao.findFirst.mockResolvedValueOnce(setor());
    prisma.setorProducao.update.mockResolvedValue(setor({ ativo: false }));
    expect((await service.alterarStatus('e1', 's1', false)).active).toBe(false);
  });
});
