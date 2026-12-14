import { Injectable, NotFoundException } from '@nestjs/common';
import { Categoria, Prisma } from '@prisma/client';
import { filtroAtivo, ListagemQueryDto, meta, ordenacao, paginacao } from '../../common/listagem/listagem';
import { PrismaService } from '../../common/prisma/prisma.service';
import { afirmarUnico, datas, recusarNulos } from './catalogo.util';
import { AtualizarCategoriaDto, CriarCategoriaDto } from './dto/categorias.dto';

const ORDENACAO = { name: 'nome', sortOrder: 'ordem', createdAt: 'criadoEm' } as const;
const MENSAGEM_NOME = 'Já existe uma categoria com este nome.';

export type CategoriaResposta = {
  id: string;
  name: string;
  sortOrder: number;
  active: boolean;
  createdAt: string;
  updatedAt: string;
};

export function mapearCategoria(categoria: Categoria): CategoriaResposta {
  return {
    id: categoria.id,
    name: categoria.nome,
    sortOrder: categoria.ordem,
    active: categoria.ativo,
    ...datas(categoria),
  };
}

@Injectable()
export class CategoriasService {
  constructor(private readonly prisma: PrismaService) {}

  async listar(empresaId: string, query: ListagemQueryDto) {
    const { page, pageSize, skip, take } = paginacao(query);
    const orderBy = ordenacao(query, ORDENACAO, 'sortOrder');
    const where: Prisma.CategoriaWhereInput = { empresaId, ativo: filtroAtivo(query.active) };
    const busca = query.search?.trim();
    if (busca) where.nome = { contains: busca, mode: 'insensitive' };
    const [total, categorias] = await this.prisma.$transaction([
      this.prisma.categoria.count({ where }),
      this.prisma.categoria.findMany({ where, orderBy, skip, take }),
    ]);
    return { data: categorias.map(mapearCategoria), meta: meta(total, page, pageSize) };
  }

  async buscar(empresaId: string, id: string): Promise<CategoriaResposta> {
    return mapearCategoria(await this.obter(empresaId, id));
  }

  async criar(empresaId: string, dto: CriarCategoriaDto): Promise<CategoriaResposta> {
    await this.afirmarNomeLivre(empresaId, dto.name);
    const categoria = await this.prisma.categoria.create({
      data: { empresaId, nome: dto.name, ordem: dto.sortOrder ?? 0 },
    });
    return mapearCategoria(categoria);
  }

  async atualizar(empresaId: string, id: string, dto: AtualizarCategoriaDto): Promise<CategoriaResposta> {
    recusarNulos(dto, ['name', 'sortOrder']);
    await this.obter(empresaId, id);
    if (dto.name !== undefined) await this.afirmarNomeLivre(empresaId, dto.name, id);
    const categoria = await this.prisma.categoria.update({
      where: { id },
      data: { nome: dto.name, ordem: dto.sortOrder },
    });
    return mapearCategoria(categoria);
  }

  async alterarStatus(empresaId: string, id: string, active: boolean): Promise<CategoriaResposta> {
    await this.obter(empresaId, id);
    const categoria = await this.prisma.categoria.update({ where: { id }, data: { ativo: active } });
    return mapearCategoria(categoria);
  }

  private async obter(empresaId: string, id: string): Promise<Categoria> {
    const categoria = await this.prisma.categoria.findFirst({ where: { id, empresaId } });
    if (!categoria) throw new NotFoundException('Categoria não encontrada.');
    return categoria;
  }

  private afirmarNomeLivre(empresaId: string, nome: string, idAtual?: string): Promise<void> {
    return afirmarUnico(
      (filtro) => this.prisma.categoria.findFirst({ where: { empresaId, nome: filtro }, select: { id: true } }),
      nome,
      idAtual,
      MENSAGEM_NOME,
    );
  }
}
