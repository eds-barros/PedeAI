import { UnidadeProduto } from '@prisma/client';

/**
 * Leitura do CSV de produtos. Segue as mesmas regras do leitor do web
 * (`apps/web/src/lib/csv.ts` no PR #8), para a prévia do cliente e a da API baterem.
 */

export const COLUNAS = ['nome', 'codigo', 'categoria', 'setor', 'unidade', 'preco', 'ncm', 'cfop', 'ativo'] as const;
export type Coluna = (typeof COLUNAS)[number];

export const MAX_BYTES = 2 * 1024 * 1024;
export const MAX_LINHAS = 5000;

export type LinhaCsv = { linha: number; celulas: string[] };
export type Registro = { linha: number; valores: Record<Coluna, string> };

export function tirarBom(texto: string): string {
  return texto.charCodeAt(0) === 0xfeff ? texto.slice(1) : texto;
}

/** Conta o separador fora de aspas. */
function contar(linha: string, separador: string): number {
  let total = 0;
  let entreAspas = false;
  for (let i = 0; i < linha.length; i += 1) {
    const c = linha[i];
    if (c === '"') {
      if (entreAspas && linha[i + 1] === '"') {
        i += 1;
        continue;
      }
      entreAspas = !entreAspas;
      continue;
    }
    if (!entreAspas && c === separador) total += 1;
  }
  return total;
}

/** O que predominar no cabeçalho. Empate ou nenhum: ponto e vírgula. */
export function detectarSeparador(cabecalho: string): ';' | ',' {
  return contar(cabecalho, ',') > contar(cabecalho, ';') ? ',' : ';';
}

/** Campos entre aspas podem ter separador, aspas dobradas e quebra de linha. A linha é a do arquivo, a partir de 1. */
export function lerCsv(texto: string): LinhaCsv[] {
  const fonte = tirarBom(texto).replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const fimCabecalho = fonte.indexOf('\n');
  const separador = detectarSeparador(fimCabecalho === -1 ? fonte : fonte.slice(0, fimCabecalho));
  const linhas: LinhaCsv[] = [];
  let celulas: string[] = [];
  let campo = '';
  let entreAspas = false;
  let linha = 1;
  let inicio = 1;

  const fecharLinha = () => {
    celulas.push(campo);
    linhas.push({ linha: inicio, celulas });
    celulas = [];
    campo = '';
  };

  for (let i = 0; i < fonte.length; i += 1) {
    const c = fonte[i];
    if (entreAspas) {
      if (c === '"') {
        if (fonte[i + 1] === '"') {
          campo += '"';
          i += 1;
        } else entreAspas = false;
      } else {
        campo += c;
        if (c === '\n') linha += 1;
      }
      continue;
    }
    if (c === '"') entreAspas = true;
    else if (c === separador) {
      celulas.push(campo);
      campo = '';
    } else if (c === '\n') {
      fecharLinha();
      linha += 1;
      inicio = linha;
    } else campo += c;
  }
  if (campo.length > 0 || celulas.length > 0) fecharLinha();
  return linhas;
}

export class ErroArquivo extends Error {}

/**
 * Confere o cabeçalho e devolve as linhas de dados, sem as vazias.
 * Cabeçalho errado ou linhas demais lançam `ErroArquivo` (400 sem gravar nada).
 */
export function lerRegistros(texto: string): Registro[] {
  const linhas = lerCsv(texto);
  const cabecalho = linhas[0];
  if (!cabecalho || cabecalho.celulas.every((celula) => celula.trim() === '')) {
    throw new ErroArquivo('O arquivo não tem cabeçalho.');
  }
  const nomes = cabecalho.celulas.map((celula) => celula.trim().toLowerCase());
  const faltam = COLUNAS.filter((coluna) => !nomes.includes(coluna));
  const desconhecidas = nomes.filter((nome) => nome && !(COLUNAS as readonly string[]).includes(nome));
  const repetidas = COLUNAS.filter((coluna) => nomes.filter((nome) => nome === coluna).length > 1);
  const partes = [
    faltam.length ? `Faltam as colunas ${faltam.join(', ')}.` : '',
    desconhecidas.length ? `Colunas não reconhecidas: ${desconhecidas.join(', ')}.` : '',
    repetidas.length ? `Colunas repetidas: ${repetidas.join(', ')}.` : '',
  ].filter(Boolean);
  if (partes.length) throw new ErroArquivo(partes.join(' '));

  const indices = Object.fromEntries(COLUNAS.map((coluna) => [coluna, nomes.indexOf(coluna)])) as Record<Coluna, number>;
  const registros: Registro[] = [];
  for (const { linha, celulas } of linhas.slice(1)) {
    if (celulas.every((celula) => celula.trim() === '')) continue;
    const valores = {} as Record<Coluna, string>;
    for (const coluna of COLUNAS) valores[coluna] = (celulas[indices[coluna]] ?? '').trim();
    registros.push({ linha, valores });
    if (registros.length > MAX_LINHAS) throw new ErroArquivo('O arquivo passa de 5.000 linhas.');
  }
  return registros;
}

/**
 * Preço em reais para o formato da API ("1234.50"), com a regra do `parseMoney` do web:
 * o último sinal (vírgula ou ponto) é o decimal, com 1 ou 2 casas; o outro só pode separar milhar.
 * Aceita "R$" na frente. Inválido: null.
 */
export function lerPreco(entrada: string): string | null {
  const bruto = entrada.replace(/\s/g, '').replace(/^R\$/i, '');
  if (!bruto || !/^[\d.,]+$/.test(bruto)) return null;
  const posicao = Math.max(bruto.lastIndexOf(','), bruto.lastIndexOf('.'));
  let inteiro = bruto;
  let fracao = '00';
  if (posicao >= 0) {
    const milhar = bruto[posicao] === ',' ? '.' : ',';
    inteiro = bruto.slice(0, posicao);
    fracao = bruto.slice(posicao + 1);
    if (!/^\d{1,2}$/.test(fracao) || !milharValido(inteiro, milhar)) return null;
    inteiro = inteiro.split(milhar).join('');
    fracao = fracao.padEnd(2, '0');
  }
  if (!/^\d+$/.test(inteiro) || inteiro.length > 8) return null;
  return `${inteiro.replace(/^0+(?=\d)/, '')}.${fracao}`;
}

function milharValido(inteiro: string, separador: string): boolean {
  if (!inteiro.includes(separador)) return /^\d+$/.test(inteiro);
  const partes = inteiro.split(separador);
  return /^\d{1,3}$/.test(partes[0]) && partes.slice(1).every((parte) => /^\d{3}$/.test(parte));
}

export function lerUnidade(entrada: string): UnidadeProduto | null {
  const token = entrada
    .trim()
    .toUpperCase()
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '');
  return (Object.values(UnidadeProduto) as string[]).includes(token) ? (token as UnidadeProduto) : null;
}

const SIM = new Set(['sim', 's', 'true', '1', 'ativo', 'ativa']);
const NAO = new Set(['nao', 'não', 'n', 'false', '0', 'inativo', 'inativa']);

/** Vazio vale sim. Valor desconhecido: null. */
export function lerAtivo(entrada: string): boolean | null {
  const token = entrada.trim().toLowerCase();
  if (!token || SIM.has(token)) return true;
  return NAO.has(token) ? false : null;
}

/** NCM e CFOP aceitam pontuação ("2106.90.90"). Vazio: null. Quantidade errada de dígitos: undefined. */
export function lerDigitos(entrada: string, quantidade: number): string | null | undefined {
  if (!entrada.trim()) return null;
  const digitos = entrada.replace(/\D/g, '');
  return digitos.length === quantidade ? digitos : undefined;
}
