import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { filtroAtivo, meta, ordenacao, paginacao } from '../../common/listagem/listagem';
import { PrismaService } from '../../common/prisma/prisma.service';
import { afirmarUnico, datas, ErroCampo, erroCampos, recusarNulos } from './catalogo.util';
import { AtualizarGrupoDto, CriarGrupoDto, ListagemGruposQueryDto, OpcaoAdicionalDto } from './dto/grupos.dto';

const ORDENACAO = { name: 'nome', sortOrder: 'ordem', createdAt: 'criadoEm' } as const;

export const INCLUIR_OPCOES = {
  opcoes: { orderBy: [{ ordem: 'asc' }, { nome: 'asc' }] },
} satisfies Prisma.GrupoAdicionalInclude;

type GrupoComOpcoes = Prisma.GrupoAdicionalGetPayload<{ include: typeof INCLUIR_OPCOES }>;

export type OpcaoResposta = { id: string; name: string; price: string; sortOrder: number; active: boolean };

export type GrupoResposta = {
  id: string;
  productId: string;
  name: string;
  minSelect: number;
  maxSelect: number;
  sortOrder: number;
  active: boolean;
  options: OpcaoResposta[];
  createdAt: string;
  updatedAt: string;
};

export function mapearGrupo(grupo: GrupoComOpcoes): GrupoResposta {
  return {
    id: grupo.id,
    productId: grupo.produtoId,
    name: grupo.nome,
    minSelect: grupo.minSelecao,
    maxSelect: grupo.maxSelecao,
    sortOrder: grupo.ordem,
    active: grupo.ativo,
    options: grupo.opcoes.map((opcao) => ({
      id: opcao.id,
      name: opcao.nome,
      price: opcao.preco.toFixed(2),
      sortOrder: opcao.ordem,
      active: opcao.ativo,
    })),
    ...datas(grupo),
  };
}

/** Item como fica gravado: só o necessário para as regras do grupo. */
type OpcaoFinal = { id?: string; nome: string; ativo: boolean };

@Injectable()
export class GruposService {
  constructor(private readonly prisma: PrismaService) {}

  async listar(empresaId: string, query: ListagemGruposQueryDto) {
    const { page, pageSize, skip, take } = paginacao(query);
    const orderBy = ordenacao(query, ORDENACAO, 'sortOrder');
    const where: Prisma.GrupoAdicionalWhereInput = {
      empresaId,
      ativo: filtroAtivo(query.active),
      produtoId: query.productId,
    };
    const busca = query.search?.trim();
    if (busca) where.nome = { contains: busca, mode: 'insensitive' };
    const [total, grupos] = await this.prisma.$transaction([
      this.prisma.grupoAdicional.count({ where }),
      this.prisma.grupoAdicional.findMany({ where, orderBy, skip, take, include: INCLUIR_OPCOES }),
    ]);
    return { data: grupos.map(mapearGrupo), meta: meta(total, page, pageSize) };
  }

  /** Grupos de um produto, ativos e inativos, na ordem do cardápio. */
  async doProduto(empresaId: string, produtoId: string): Promise<GrupoResposta[]> {
    const grupos = await this.prisma.grupoAdicional.findMany({
      where: { empresaId, produtoId },
      orderBy: [{ ordem: 'asc' }, { nome: 'asc' }, { id: 'asc' }],
      include: INCLUIR_OPCOES,
    });
    return grupos.map(mapearGrupo);
  }

  async buscar(empresaId: string, id: string): Promise<GrupoResposta> {
    return mapearGrupo(await this.obter(empresaId, id));
  }

  async criar(empresaId: string, dto: CriarGrupoDto): Promise<GrupoResposta> {
    const produto = await this.prisma.produto.findFirst({
      where: { id: dto.productId, empresaId },
      select: { id: true },
    });
    if (!produto) throw erroCampos([{ field: 'productId', message: 'Produto não encontrado.' }]);
    const minSelect = dto.minSelect ?? 0;
    afirmarRegras(minSelect, dto.maxSelect, paraFinais(dto.options), new Set());
    await this.afirmarNomeLivre(dto.productId, dto.name);
    const grupo = await this.prisma.grupoAdicional.create({
      data: {
        empresaId,
        produtoId: dto.productId,
        nome: dto.name,
        minSelecao: minSelect,
        maxSelecao: dto.maxSelect,
        ordem: dto.sortOrder ?? 0,
        ativo: dto.active ?? true,
        opcoes: { create: dto.options.map((opcao, indice) => dadosOpcao(empresaId, opcao, indice)) },
      },
      include: INCLUIR_OPCOES,
    });
    return mapearGrupo(grupo);
  }

  async atualizar(empresaId: string, id: string, dto: AtualizarGrupoDto): Promise<GrupoResposta> {
    recusarNulos(dto, ['productId', 'name', 'minSelect', 'maxSelect', 'sortOrder', 'active', 'options']);
    const atual = await this.obter(empresaId, id);
    if (dto.productId !== undefined && dto.productId !== atual.produtoId) {
      throw erroCampos([{ field: 'productId', message: 'O grupo não pode mudar de produto.' }]);
    }
    const minSelect = dto.minSelect ?? atual.minSelecao;
    const maxSelect = dto.maxSelect ?? atual.maxSelecao;
    const finais = dto.options
      ? paraFinais(dto.options)
      : atual.opcoes.map((opcao) => ({ id: opcao.id, nome: opcao.nome, ativo: opcao.ativo }));
    afirmarRegras(minSelect, maxSelect, finais, new Set(atual.opcoes.map((opcao) => opcao.id)));
    if (dto.name !== undefined) await this.afirmarNomeLivre(atual.produtoId, dto.name, id);

    const opcoes = dto.options;
    await this.prisma.$transaction(async (tx) => {
      if (opcoes) {
        const mantidos = opcoes.flatMap((opcao) => (opcao.id ? [opcao.id] : []));
        // Ainda não há pedido apontando para item de adicional: o item que sai da lista é apagado.
        // Quando o pedido guardar o item escolhido, isto passa a desativar em vez de apagar.
        await tx.opcaoAdicional.deleteMany({ where: { grupoId: id, id: { notIn: mantidos } } });
        for (const [indice, opcao] of opcoes.entries()) {
          const dados = dadosOpcao(empresaId, opcao, indice);
          if (opcao.id) {
            await tx.opcaoAdicional.update({
              where: { id: opcao.id },
              data: { nome: dados.nome, preco: dados.preco, ordem: dados.ordem, ativo: dados.ativo },
            });
          } else {
            await tx.opcaoAdicional.create({ data: { ...dados, grupoId: id } });
          }
        }
      }
      await tx.grupoAdicional.update({
        where: { id },
        data: {
          nome: dto.name,
          minSelecao: dto.minSelect,
          maxSelecao: dto.maxSelect,
          ordem: dto.sortOrder,
          ativo: dto.active,
        },
      });
    });
    return this.buscar(empresaId, id);
  }

  async alterarStatus(empresaId: string, id: string, active: boolean): Promise<GrupoResposta> {
    await this.obter(empresaId, id);
    const grupo = await this.prisma.grupoAdicional.update({
      where: { id },
      data: { ativo: active },
      include: INCLUIR_OPCOES,
    });
    return mapearGrupo(grupo);
  }

  private async obter(empresaId: string, id: string): Promise<GrupoComOpcoes> {
    const grupo = await this.prisma.grupoAdicional.findFirst({ where: { id, empresaId }, include: INCLUIR_OPCOES });
    if (!grupo) throw new NotFoundException('Grupo de adicionais não encontrado.');
    return grupo;
  }

  private afirmarNomeLivre(produtoId: string, nome: string, idAtual?: string): Promise<void> {
    return afirmarUnico(
      (filtro) => this.prisma.grupoAdicional.findFirst({ where: { produtoId, nome: filtro }, select: { id: true } }),
      nome,
      idAtual,
      'Este produto já tem um grupo com este nome.',
    );
  }
}

function paraFinais(opcoes: OpcaoAdicionalDto[]): OpcaoFinal[] {
  return opcoes.map((opcao) => ({ id: opcao.id, nome: opcao.name, ativo: opcao.active ?? true }));
}

function dadosOpcao(empresaId: string, opcao: OpcaoAdicionalDto, indice: number) {
  return {
    empresaId,
    nome: opcao.name,
    preco: new Prisma.Decimal(opcao.price),
    ordem: opcao.sortOrder ?? indice,
    ativo: opcao.active ?? true,
  };
}

/**
 * Regras que o validador de campo não alcança:
 * mínimo até o máximo, mínimo cabe nos itens ativos, nomes e ids sem repetição,
 * e id de item só se ele já for deste grupo.
 */
export function afirmarRegras(
  minSelect: number,
  maxSelect: number,
  opcoes: OpcaoFinal[],
  idsDoGrupo: Set<string>,
): void {
  const errors: ErroCampo[] = [];
  if (minSelect > maxSelect) {
    errors.push({ field: 'maxSelect', message: 'O mínimo não pode ser maior que o máximo.' });
  }
  const ativos = opcoes.filter((opcao) => opcao.ativo).length;
  if (minSelect > ativos) {
    errors.push({ field: 'minSelect', message: 'O mínimo é maior que o número de itens ativos.' });
  }
  const nomes = new Set<string>();
  const ids = new Set<string>();
  opcoes.forEach((opcao, indice) => {
    const nome = opcao.nome.toLocaleLowerCase('pt-BR');
    if (nomes.has(nome)) errors.push({ field: `options.${indice}.name`, message: 'Este item está repetido.' });
    nomes.add(nome);
    if (opcao.id) {
      if (!idsDoGrupo.has(opcao.id)) {
        errors.push({ field: `options.${indice}.id`, message: 'Este item não pertence ao grupo.' });
      } else if (ids.has(opcao.id)) {
        errors.push({ field: `options.${indice}.id`, message: 'Este item está repetido.' });
      }
      ids.add(opcao.id);
    }
  });
  if (errors.length) throw erroCampos(errors);
}
