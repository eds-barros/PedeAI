import { afirmarBancoDeTeste, nomeDoBanco } from './global-setup';

describe('guarda do migrate reset', () => {
  it('aceita banco cujo nome termina em _test', () => {
    const url = 'postgresql://pedeai:pedeai@localhost:5432/pedeai_test?schema=public';
    expect(nomeDoBanco(url)).toBe('pedeai_test');
    expect(afirmarBancoDeTeste(url)).toBe('pedeai_test');
  });

  it('recusa banco que não termina em _test', () => {
    const url = 'postgresql://pedeai:pedeai@localhost:5432/pedeai?schema=public';
    expect(() => afirmarBancoDeTeste(url)).toThrow(/não termina em _test/);
  });

  it('recusa URL sem nome de banco', () => {
    expect(() => afirmarBancoDeTeste('postgresql://pedeai:pedeai@localhost:5432')).toThrow(
      /sem nome de banco/,
    );
  });

  it('recusa URL inválida', () => {
    expect(() => nomeDoBanco('não é url')).toThrow(/DATABASE_URL inválida/);
  });
});
