import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, SetorProducao } from '@prisma/client';
import { filtroAtivo, ListagemQueryDto, meta, ordenacao, paginacao } from '../../common/listagem/listagem';
import { PrismaService } from '../../common/prisma/prisma.service';
import { afirmarUnico, datas, recusarNulos } from './catalogo.util';
import { AtualizarSetorDto, CriarSetorDto } from './dto/setores.dto';

const ORDENACAO = { name: 'nome', createdAt: 'criadoEm' } as const;
const MENSAGEM_NOME = 'Já existe um setor de produção com este nome.';

export type SetorResposta = {
  id: string;
  name: string;
  printerName: string | null;
  active: boolean;
  createdAt: string;
  updatedAt: string;
};

export function mapearSetor(setor: SetorProducao): SetorResposta {
  return {
    id: setor.id,
    name: setor.nome,
    printerName: setor.impressora,
    active: setor.ativo,
    ...datas(setor),
  };
}

@Injectable()
export class SetoresService {
  constructor(private readonly prisma: PrismaService) {}

  async listar(empresaId: string, query: ListagemQueryDto) {
    const { page, pageSize, skip, take } = paginacao(query);
    const orderBy = ordenacao(query, ORDENACAO, 'name');
    const where: Prisma.SetorProducaoWhereInput = { empresaId, ativo: filtroAtivo(query.active) };
    const busca = query.search?.trim();
    if (busca) where.nome = { contains: busca, mode: 'insensitive' };
    const [total, setores] = await this.prisma.$transaction([
      this.prisma.setorProducao.count({ where }),
      this.prisma.setorProducao.findMany({ where, orderBy, skip, take }),
    ]);
    return { data: setores.map(mapearSetor), meta: meta(total, page, pageSize) };
  }

  async buscar(empresaId: string, id: string): Promise<SetorResposta> {
    return mapearSetor(await this.obter(empresaId, id));
  }

  async criar(empresaId: string, dto: CriarSetorDto): Promise<SetorResposta> {
    await this.afirmarNomeLivre(empresaId, dto.name);
    const setor = await this.prisma.setorProducao.create({
      data: { empresaId, nome: dto.name, impressora: dto.printerName ?? null },
    });
    return mapearSetor(setor);
  }

  async atualizar(empresaId: string, id: string, dto: AtualizarSetorDto): Promise<SetorResposta> {
    recusarNulos(dto, ['name']);
    await this.obter(empresaId, id);
    if (dto.name !== undefined) await this.afirmarNomeLivre(empresaId, dto.name, id);
    const setor = await this.prisma.setorProducao.update({
      where: { id },
      data: { nome: dto.name, impressora: dto.printerName },
    });
    return mapearSetor(setor);
  }

  async alterarStatus(empresaId: string, id: string, active: boolean): Promise<SetorResposta> {
    await this.obter(empresaId, id);
    const setor = await this.prisma.setorProducao.update({ where: { id }, data: { ativo: active } });
    return mapearSetor(setor);
  }

  private async obter(empresaId: string, id: string): Promise<SetorProducao> {
    const setor = await this.prisma.setorProducao.findFirst({ where: { id, empresaId } });
    if (!setor) throw new NotFoundException('Setor de produção não encontrado.');
    return setor;
  }

  private afirmarNomeLivre(empresaId: string, nome: string, idAtual?: string): Promise<void> {
    return afirmarUnico(
      (filtro) => this.prisma.setorProducao.findFirst({ where: { empresaId, nome: filtro }, select: { id: true } }),
      nome,
      idAtual,
      MENSAGEM_NOME,
    );
  }
}
