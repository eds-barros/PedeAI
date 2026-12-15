import { detectarSeparador, lerAtivo, lerCsv, lerDigitos, lerPreco, lerRegistros, lerUnidade } from './csv';

const CABECALHO = 'nome;codigo;categoria;setor;unidade;preco;ncm;cfop;ativo';

describe('leitura do CSV de produtos', () => {
  it('detecta o separador que predomina no cabeçalho', () => {
    expect(detectarSeparador(CABECALHO)).toBe(';');
    expect(detectarSeparador(CABECALHO.replace(/;/g, ','))).toBe(',');
    expect(detectarSeparador('"a;b",c,d')).toBe(',');
    expect(detectarSeparador('sem separador')).toBe(';');
  });

  it('lê aspas, aspas dobradas, quebra de linha dentro de aspas, CRLF e BOM', () => {
    const texto = '\uFEFFa;b\r\n"x;y";"diz ""oi"""\r\n"duas\nlinhas";z\r\nfim;w';
    expect(lerCsv(texto)).toEqual([
      { linha: 1, celulas: ['a', 'b'] },
      { linha: 2, celulas: ['x;y', 'diz "oi"'] },
      { linha: 3, celulas: ['duas\nlinhas', 'z'] },
      { linha: 5, celulas: ['fim', 'w'] },
    ]);
  });

  it('mapeia as colunas em qualquer ordem e pula linhas vazias', () => {
    const texto = `ATIVO,nome,codigo,categoria,setor,unidade,preco,ncm,cfop\nsim, Pizza ,PZ,Pizzas,,UN,"39,90",,\n,,,,,,,,\n`;
    expect(lerRegistros(texto)).toEqual([
      {
        linha: 2,
        valores: {
          nome: 'Pizza',
          codigo: 'PZ',
          categoria: 'Pizzas',
          setor: '',
          unidade: 'UN',
          preco: '39,90',
          ncm: '',
          cfop: '',
          ativo: 'sim',
        },
      },
    ]);
  });

  it('recusa cabeçalho vazio, faltando, desconhecido ou repetido e arquivo com linhas demais', () => {
    expect(() => lerRegistros('')).toThrow('O arquivo não tem cabeçalho.');
    expect(() => lerRegistros('nome;preco')).toThrow(
      'Faltam as colunas codigo, categoria, setor, unidade, ncm, cfop, ativo.',
    );
    expect(() => lerRegistros(`${CABECALHO};extra;nome`)).toThrow(
      'Colunas não reconhecidas: extra. Colunas repetidas: nome.',
    );
    const linhas = Array.from({ length: 5001 }, (_, i) => `P${i};;Pizzas;;UN;1;;;`).join('\n');
    expect(() => lerRegistros(`${CABECALHO}\n${linhas}`)).toThrow('O arquivo passa de 5.000 linhas.');
    expect(lerRegistros(`${CABECALHO}\n${linhas.split('\n').slice(1).join('\n')}`)).toHaveLength(5000);
  });

  it('lê o preço com a mesma regra do web', () => {
    expect(lerPreco('39,90')).toBe('39.90');
    expect(lerPreco('39.9')).toBe('39.90');
    expect(lerPreco('R$ 1.234,50')).toBe('1234.50');
    expect(lerPreco('1,234.50')).toBe('1234.50');
    expect(lerPreco('007')).toBe('7.00');
    expect(lerPreco('0')).toBe('0.00');
    expect(lerPreco('1.234')).toBeNull();
    expect(lerPreco('12,345,6')).toBeNull();
    expect(lerPreco('1.2.3,00')).toBeNull();
    expect(lerPreco('-5')).toBeNull();
    expect(lerPreco(',50')).toBeNull();
    expect(lerPreco('123456789')).toBeNull();
    expect(lerPreco('abc')).toBeNull();
  });

  it('lê unidade, ativo, NCM e CFOP', () => {
    expect(lerUnidade(' kg ')).toBe('KG');
    expect(lerUnidade('Porção')).toBe('PORCAO');
    expect(lerUnidade('caixa')).toBeNull();
    expect(lerAtivo('')).toBe(true);
    expect(lerAtivo('Sim')).toBe(true);
    expect(lerAtivo('NÃO')).toBe(false);
    expect(lerAtivo('0')).toBe(false);
    expect(lerAtivo('talvez')).toBeNull();
    expect(lerDigitos('', 8)).toBeNull();
    expect(lerDigitos('2106.90.90', 8)).toBe('21069090');
    expect(lerDigitos('510', 4)).toBeUndefined();
  });
});
