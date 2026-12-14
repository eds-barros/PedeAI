import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, UnidadeProduto } from '@prisma/client';
import { filtroAtivo, ListagemQueryDto, meta, ordenacao, paginacao } from '../../common/listagem/listagem';
import { PrismaService } from '../../common/prisma/prisma.service';
import { afirmarUnico, datas, ErroCampo, erroCampos, recusarNulos } from './catalogo.util';
import { AtualizarProdutoDto, CriarProdutoDto } from './dto/produtos.dto';
import { GrupoResposta, GruposService } from './grupos.service';

const ORDENACAO = { name: 'nome', code: 'codigo', price: 'preco', createdAt: 'criadoEm' } as const;

const INCLUIR = {
  categoria: { select: { id: true, nome: true } },
  setorProducao: { select: { id: true, nome: true } },
} satisfies Prisma.ProdutoInclude;

type ProdutoComRelacoes = Prisma.ProdutoGetPayload<{ include: typeof INCLUIR }>;

type Referencia = { id: string; name: string };

export type ProdutoResposta = {
  id: string;
  name: string;
  description: string | null;
  code: string | null;
  categoryId: string;
  productionSectorId: string | null;
  unit: UnidadeProduto;
  price: string;
  ncm: string | null;
  cfop: string | null;
  active: boolean;
  createdAt: string;
  updatedAt: string;
  category: Referencia;
  productionSector: Referencia | null;
};

export function mapearProduto(produto: ProdutoComRelacoes): ProdutoResposta {
  return {
    id: produto.id,
    name: produto.nome,
    description: produto.descricao,
    code: produto.codigo,
    categoryId: produto.categoriaId,
    productionSectorId: produto.setorProducaoId,
    unit: produto.unidade,
    price: produto.preco.toFixed(2),
    ncm: produto.ncm,
    cfop: produto.cfop,
    active: produto.ativo,
    ...datas(produto),
    category: { id: produto.categoria.id, name: produto.categoria.nome },
    productionSector: produto.setorProducao
      ? { id: produto.setorProducao.id, name: produto.setorProducao.nome }
      : null,
  };
}

@Injectable()
export class ProdutosService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly grupos: GruposService,
  ) {}

  async listar(empresaId: string, query: ListagemQueryDto) {
    const { page, pageSize, skip, take } = paginacao(query);
    const orderBy = ordenacao(query, ORDENACAO, 'name');
    const where: Prisma.ProdutoWhereInput = { empresaId, ativo: filtroAtivo(query.active) };
    const busca = query.search?.trim();
    if (busca) {
      where.OR = [
        { nome: { contains: busca, mode: 'insensitive' } },
        { codigo: { contains: busca, mode: 'insensitive' } },
      ];
    }
    const [total, produtos] = await this.prisma.$transaction([
      this.prisma.produto.count({ where }),
      this.prisma.produto.findMany({ where, orderBy, skip, take, include: INCLUIR }),
    ]);
    return { data: produtos.map(mapearProduto), meta: meta(total, page, pageSize) };
  }

  /** O detalhe traz também os grupos de adicionais, ativos e inativos. */
  async buscar(empresaId: string, id: string): Promise<ProdutoResposta & { optionGroups: GrupoResposta[] }> {
    const produto = mapearProduto(await this.obter(empresaId, id));
    return { ...produto, optionGroups: await this.grupos.doProduto(empresaId, id) };
  }

  async criar(empresaId: string, dto: CriarProdutoDto): Promise<ProdutoResposta> {
    await this.afirmarReferencias(empresaId, dto.categoryId, dto.productionSectorId);
    await this.afirmarUnicos(empresaId, dto.name, dto.code);
    const produto = await this.prisma.produto.create({
      data: {
        empresaId,
        nome: dto.name,
        descricao: dto.description ?? null,
        codigo: dto.code ?? null,
        categoriaId: dto.categoryId,
        setorProducaoId: dto.productionSectorId ?? null,
        unidade: dto.unit,
        preco: new Prisma.Decimal(dto.price),
        ncm: dto.ncm ?? null,
        cfop: dto.cfop ?? null,
      },
      include: INCLUIR,
    });
    return mapearProduto(produto);
  }

  async atualizar(empresaId: string, id: string, dto: AtualizarProdutoDto): Promise<ProdutoResposta> {
    recusarNulos(dto, ['name', 'categoryId', 'unit', 'price']);
    const atual = await this.obter(empresaId, id);
    // Só valida a referência que mudou: um produto pode continuar numa categoria
    // que foi desativada depois, mas não pode ser movido para uma inativa.
    const novaCategoria = dto.categoryId !== undefined && dto.categoryId !== atual.categoriaId;
    const novoSetor =
      dto.productionSectorId !== undefined &&
      dto.productionSectorId !== null &&
      dto.productionSectorId !== atual.setorProducaoId;
    await this.afirmarReferencias(
      empresaId,
      novaCategoria ? dto.categoryId : undefined,
      novoSetor ? dto.productionSectorId : undefined,
    );
    await this.afirmarUnicos(empresaId, dto.name, dto.code, id);
    const produto = await this.prisma.produto.update({
      where: { id },
      data: {
        nome: dto.name,
        descricao: dto.description,
        codigo: dto.code,
        categoriaId: dto.categoryId,
        setorProducaoId: dto.productionSectorId,
        unidade: dto.unit ?? undefined,
        preco: dto.price !== undefined ? new Prisma.Decimal(dto.price) : undefined,
        ncm: dto.ncm,
        cfop: dto.cfop,
      },
      include: INCLUIR,
    });
    return mapearProduto(produto);
  }

  async alterarStatus(empresaId: string, id: string, active: boolean): Promise<ProdutoResposta> {
    await this.obter(empresaId, id);
    const produto = await this.prisma.produto.update({ where: { id }, data: { ativo: active }, include: INCLUIR });
    return mapearProduto(produto);
  }

  private async obter(empresaId: string, id: string): Promise<ProdutoComRelacoes> {
    const produto = await this.prisma.produto.findFirst({ where: { id, empresaId }, include: INCLUIR });
    if (!produto) throw new NotFoundException('Produto não encontrado.');
    return produto;
  }

  /** Categoria e setor precisam ser da mesma empresa e estar ativos. */
  private async afirmarReferencias(
    empresaId: string,
    categoriaId: string | undefined,
    setorId: string | null | undefined,
  ): Promise<void> {
    const errors: ErroCampo[] = [];
    if (categoriaId) {
      const categoria = await this.prisma.categoria.findFirst({ where: { id: categoriaId, empresaId } });
      if (!categoria) errors.push({ field: 'categoryId', message: 'Categoria não encontrada.' });
      else if (!categoria.ativo) errors.push({ field: 'categoryId', message: 'Esta categoria está inativa.' });
    }
    if (setorId) {
      const setor = await this.prisma.setorProducao.findFirst({ where: { id: setorId, empresaId } });
      if (!setor) errors.push({ field: 'productionSectorId', message: 'Setor de produção não encontrado.' });
      else if (!setor.ativo) {
        errors.push({ field: 'productionSectorId', message: 'Este setor de produção está inativo.' });
      }
    }
    if (errors.length) throw erroCampos(errors);
  }

  private async afirmarUnicos(
    empresaId: string,
    nome: string | undefined,
    codigo: string | null | undefined,
    idAtual?: string,
  ): Promise<void> {
    if (nome !== undefined) {
      await afirmarUnico(
        (filtro) => this.prisma.produto.findFirst({ where: { empresaId, nome: filtro }, select: { id: true } }),
        nome,
        idAtual,
        'Já existe um produto com este nome.',
      );
    }
    if (codigo) {
      await afirmarUnico(
        (filtro) => this.prisma.produto.findFirst({ where: { empresaId, codigo: filtro }, select: { id: true } }),
        codigo,
        idAtual,
        'Já existe um produto com este código.',
      );
    }
  }
}
