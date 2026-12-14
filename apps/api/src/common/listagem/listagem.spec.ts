import { BadRequestException } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { filtroAtivo, ListagemQueryDto, meta, ordenacao, paginacao } from './listagem';

async function errosDa(query: Record<string, string>) {
  const dto = plainToInstance(ListagemQueryDto, query);
  return { dto, erros: (await validate(dto)).map((erro) => erro.property) };
}

describe('ListagemQueryDto', () => {
  it('converte page e pageSize da query string e aceita active=all', async () => {
    const { dto, erros } = await errosDa({ page: '2', pageSize: '100', active: 'all', order: 'desc' });
    expect(erros).toEqual([]);
    expect(dto.page).toBe(2);
    expect(dto.pageSize).toBe(100);
  });

  it('recusa pageSize acima de 100, active e order fora da lista', async () => {
    const { erros } = await errosDa({ pageSize: '101', active: 'sim', order: 'cima', page: '0' });
    expect(erros.sort()).toEqual(['active', 'order', 'page', 'pageSize']);
  });
});

describe('listagem', () => {
  it('active sem valor ou true traz ativos; false, inativos; all, todos', () => {
    expect(filtroAtivo(undefined)).toBe(true);
    expect(filtroAtivo('true')).toBe(true);
    expect(filtroAtivo('false')).toBe(false);
    expect(filtroAtivo('all')).toBeUndefined();
  });

  it('pagina com padrão 1 e 20', () => {
    expect(paginacao({})).toEqual({ page: 1, pageSize: 20, skip: 0, take: 20 });
    expect(paginacao({ page: 3, pageSize: 10 })).toEqual({ page: 3, pageSize: 10, skip: 20, take: 10 });
  });

  it('totalPages é 0 sem registros', () => {
    expect(meta(0, 1, 20)).toEqual({ page: 1, pageSize: 20, total: 0, totalPages: 0 });
    expect(meta(41, 1, 20).totalPages).toBe(3);
  });

  it('traduz sort, aplica order e desempata pelo id', () => {
    const campos = { name: 'nome', createdAt: 'criadoEm' };
    expect(ordenacao({}, campos, 'name')).toEqual([{ nome: 'asc' }, { id: 'asc' }]);
    expect(ordenacao({ sort: 'createdAt', order: 'desc' }, campos, 'name')).toEqual([
      { criadoEm: 'desc' },
      { id: 'asc' },
    ]);
  });

  it('recusa sort fora da lista com erro no campo', () => {
    const campos = { name: 'nome' };
    for (const sort of ['senha', 'toString', '__proto__']) {
      try {
        ordenacao({ sort }, campos, 'name');
        throw new Error('deveria recusar');
      } catch (erro) {
        expect(erro).toBeInstanceOf(BadRequestException);
        expect((erro as BadRequestException).getResponse()).toMatchObject({
          errors: [{ field: 'sort', message: 'Ordenação inválida. Use: name.' }],
        });
      }
    }
  });
});
