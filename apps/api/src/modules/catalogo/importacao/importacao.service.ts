import { BadRequestException, Injectable } from '@nestjs/common';
import { Prisma, UnidadeProduto } from '@prisma/client';
import { PrismaService } from '../../../common/prisma/prisma.service';
import { ErroArquivo, lerAtivo, lerDigitos, lerPreco, lerRegistros, lerUnidade, MAX_BYTES, Registro } from './csv';

export type ErroLinha = { line: number; field?: string; message: string };

export type ResultadoImportacao = {
  dryRun: boolean;
  totalLines: number;
  validLines: number;
  invalidLines: number;
  created: number;
  updated: number;
  errors: ErroLinha[];
};

/** Linha válida, pronta para gravar. */
type Rascunho = {
  linha: number;
  /** Produto já gravado que a linha atualiza. */
  produtoId?: string;
  /** Linha anterior deste arquivo que cria o produto que esta atualiza. */
  mesmaQue?: number;
  dados: {
    nome: string;
    codigo: string | null;
    categoriaId: string;
    setorProducaoId: string | null;
    unidade: UnidadeProduto;
    preco: string;
    ncm: string | null;
    cfop: string | null;
    ativo: boolean;
  };
};

type Referencia = { id: string; ativo: boolean };
type ProdutoAtual = { id: string; nome: string; codigo: string | null; categoriaId: string; setorProducaoId: string | null };

/** Quem é dono de um nome ou código: produto gravado ("p:id") ou linha nova do arquivo ("l:linha"). */
type Dono = string;

const chave = (texto: string) => texto.trim().toLocaleLowerCase('pt-BR');

export function erroArquivo(mensagem: string, field = 'file'): BadRequestException {
  return new BadRequestException({ statusCode: 400, message: mensagem, errors: [{ field, message: mensagem }] });
}

/** UTF-8 estrito: arquivo salvo em ANSI (Excel antigo) vira 400 em vez de nomes com "�". */
export function decodificar(conteudo: Buffer): string {
  if (conteudo.length > MAX_BYTES) throw erroArquivo('O arquivo passa de 2 MB.');
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(conteudo);
  } catch {
    throw erroArquivo('Salve o arquivo em UTF-8.');
  }
}

@Injectable()
export class ImportacaoService {
  constructor(private readonly prisma: PrismaService) {}

  async importar(empresaId: string, conteudo: Buffer, dryRun: boolean): Promise<ResultadoImportacao> {
    let registros: Registro[];
    try {
      registros = lerRegistros(decodificar(conteudo));
    } catch (erro) {
      if (erro instanceof ErroArquivo) throw erroArquivo(erro.message);
      throw erro;
    }

    const [categorias, setores, produtos] = await Promise.all([
      this.prisma.categoria.findMany({ where: { empresaId }, select: { id: true, nome: true, ativo: true } }),
      this.prisma.setorProducao.findMany({ where: { empresaId }, select: { id: true, nome: true, ativo: true } }),
      this.prisma.produto.findMany({
        where: { empresaId },
        select: { id: true, nome: true, codigo: true, categoriaId: true, setorProducaoId: true },
      }),
    ]);
    const { rascunhos, errors, invalidas } = classificar(registros, {
      categorias: new Map(categorias.map((c) => [chave(c.nome), { id: c.id, ativo: c.ativo }])),
      setores: new Map(setores.map((s) => [chave(s.nome), { id: s.id, ativo: s.ativo }])),
      produtos,
    });

    if (!dryRun && rascunhos.length) await this.gravar(empresaId, rascunhos);

    const updated = rascunhos.filter((r) => r.produtoId || r.mesmaQue).length;
    return {
      dryRun,
      totalLines: registros.length,
      validLines: rascunhos.length,
      invalidLines: invalidas,
      created: rascunhos.length - updated,
      updated,
      errors,
    };
  }

  /** Tudo ou nada: um conflito no meio (outra pessoa editando ao mesmo tempo) desfaz a importação. */
  private async gravar(empresaId: string, rascunhos: Rascunho[]): Promise<void> {
    await this.prisma.$transaction(
      async (tx) => {
        const criadosPorLinha = new Map<number, string>();
        for (const rascunho of rascunhos) {
          const dados = { ...rascunho.dados, preco: new Prisma.Decimal(rascunho.dados.preco) };
          const id = rascunho.produtoId ?? (rascunho.mesmaQue ? criadosPorLinha.get(rascunho.mesmaQue) : undefined);
          if (id) {
            await tx.produto.update({ where: { id }, data: dados });
            criadosPorLinha.set(rascunho.linha, id);
          } else {
            const criado = await tx.produto.create({ data: { empresaId, ...dados }, select: { id: true } });
            criadosPorLinha.set(rascunho.linha, criado.id);
          }
        }
      },
      { timeout: 120_000, maxWait: 10_000 },
    );
  }
}

/**
 * Valida cada linha contra o catálogo da empresa e contra as linhas anteriores do arquivo.
 * Código existente atualiza; código novo cria; código vazio sempre cria. Duas linhas com o
 * mesmo código novo: a primeira cria, a segunda atualiza. O nome também é único na empresa.
 */
export function classificar(
  registros: Registro[],
  catalogo: {
    categorias: Map<string, Referencia>;
    setores: Map<string, Referencia>;
    produtos: ProdutoAtual[];
  },
): { rascunhos: Rascunho[]; errors: ErroLinha[]; invalidas: number } {
  const porCodigo = new Map<string, Dono>();
  const porNome = new Map<string, Dono>();
  const nomeDoDono = new Map<Dono, string>();
  const atuais = new Map<string, ProdutoAtual>();
  for (const produto of catalogo.produtos) {
    const dono = `p:${produto.id}`;
    atuais.set(dono, produto);
    if (produto.codigo) porCodigo.set(chave(produto.codigo), dono);
    porNome.set(chave(produto.nome), dono);
    nomeDoDono.set(dono, chave(produto.nome));
  }

  const rascunhos: Rascunho[] = [];
  const errors: ErroLinha[] = [];
  let invalidas = 0;

  for (const { linha, valores } of registros) {
    const erros: ErroLinha[] = [];
    const falha = (field: string, message: string) => erros.push({ line: linha, field, message });

    const nome = valores.nome;
    if (!nome) falha('nome', 'Informe o nome.');
    else if (nome.length > 120) falha('nome', 'Use no máximo 120 caracteres.');

    const codigo = valores.codigo;
    if (codigo.length > 40) falha('codigo', 'Use no máximo 40 caracteres.');
    const dono: Dono | undefined = codigo ? porCodigo.get(chave(codigo)) : undefined;
    const atual = dono ? atuais.get(dono) : undefined;

    const categoria = valores.categoria ? catalogo.categorias.get(chave(valores.categoria)) : undefined;
    if (!valores.categoria) falha('categoria', 'Informe a categoria.');
    else if (!categoria) falha('categoria', 'Categoria não encontrada nesta empresa.');
    // Como no PATCH: o produto pode continuar numa categoria inativa, mas não entrar numa.
    else if (!categoria.ativo && atual?.categoriaId !== categoria.id) falha('categoria', 'Esta categoria está inativa.');

    let setor: Referencia | undefined;
    if (valores.setor) {
      setor = catalogo.setores.get(chave(valores.setor));
      if (!setor) falha('setor', 'Setor de produção não encontrado nesta empresa.');
      else if (!setor.ativo && atual?.setorProducaoId !== setor.id) falha('setor', 'Este setor de produção está inativo.');
    }

    const unidade = lerUnidade(valores.unidade);
    if (!unidade) falha('unidade', 'Escolha a unidade: UN, KG, G, L, ML ou PORCAO.');

    const preco = valores.preco ? lerPreco(valores.preco) : null;
    if (!valores.preco) falha('preco', 'Informe o preço.');
    else if (!preco) falha('preco', 'Informe um preço válido, por exemplo 39,90.');

    const ncm = lerDigitos(valores.ncm, 8);
    if (ncm === undefined) falha('ncm', 'O NCM tem 8 dígitos.');
    const cfop = lerDigitos(valores.cfop, 4);
    if (cfop === undefined) falha('cfop', 'O CFOP tem 4 dígitos.');

    const ativo = lerAtivo(valores.ativo);
    if (ativo === null) falha('ativo', 'Use sim ou não.');

    const proprio: Dono = dono ?? `l:${linha}`;
    if (nome) {
      const ocupante = porNome.get(chave(nome));
      if (ocupante && ocupante !== proprio) falha('nome', 'Já existe um produto com este nome.');
    }

    if (erros.length || !categoria || !unidade || !preco || ncm === undefined || cfop === undefined || ativo === null) {
      invalidas += 1;
      errors.push(...erros);
      continue;
    }

    rascunhos.push({
      linha,
      produtoId: dono?.startsWith('p:') ? dono.slice(2) : undefined,
      mesmaQue: dono?.startsWith('l:') ? Number(dono.slice(2)) : undefined,
      dados: {
        nome,
        codigo: codigo || null,
        categoriaId: categoria.id,
        setorProducaoId: setor?.id ?? null,
        unidade,
        preco,
        ncm,
        cfop,
        ativo,
      },
    });

    // A linha válida passa a ocupar o nome (e solta o antigo, se for renomeação) e o código.
    const nomeAntigo = nomeDoDono.get(proprio);
    if (nomeAntigo && porNome.get(nomeAntigo) === proprio) porNome.delete(nomeAntigo);
    porNome.set(chave(nome), proprio);
    nomeDoDono.set(proprio, chave(nome));
    if (codigo) porCodigo.set(chave(codigo), proprio);
  }

  return { rascunhos, errors, invalidas };
}
