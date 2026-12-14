import { UnidadeProduto } from '@prisma/client';
import { CategoriasController } from './categorias.controller';
import { CategoriasService } from './categorias.service';
import { GruposController } from './grupos.controller';
import { GruposService } from './grupos.service';
import { ProdutosController } from './produtos.controller';
import { ProdutosService } from './produtos.service';
import { SetoresController } from './setores.controller';
import { SetoresService } from './setores.service';

function servico() {
  return {
    listar: jest.fn().mockResolvedValue({ data: [] }),
    buscar: jest.fn().mockResolvedValue({ id: 'x' }),
    criar: jest.fn().mockResolvedValue({ id: 'x' }),
    atualizar: jest.fn().mockResolvedValue({ id: 'x' }),
    alterarStatus: jest.fn().mockResolvedValue({ id: 'x' }),
  };
}

describe('controllers do catálogo', () => {
  it('repassam a empresa ativa e o corpo para os serviços', async () => {
    const categorias = servico();
    const setores = servico();
    const produtos = servico();
    const cc = new CategoriasController(categorias as unknown as CategoriasService);
    const sc = new SetoresController(setores as unknown as SetoresService);
    const pc = new ProdutosController(produtos as unknown as ProdutosService);

    await cc.listar('e1', {});
    await cc.criar('e1', { name: 'Pizzas' });
    await cc.buscar('e1', 'c1');
    await cc.atualizar('e1', 'c1', { sortOrder: 2 });
    await cc.status('e1', 'c1', { active: false });
    expect(categorias.atualizar).toHaveBeenCalledWith('e1', 'c1', { sortOrder: 2 });
    expect(categorias.alterarStatus).toHaveBeenCalledWith('e1', 'c1', false);

    await sc.listar('e1', {});
    await sc.criar('e1', { name: 'Forno' });
    await sc.buscar('e1', 's1');
    await sc.atualizar('e1', 's1', { printerName: null });
    await sc.status('e1', 's1', { active: true });
    expect(setores.alterarStatus).toHaveBeenCalledWith('e1', 's1', true);

    const entrada = { name: 'X', categoryId: 'c1', unit: UnidadeProduto.UN, price: '10' };
    await pc.listar('e1', { active: 'all' });
    await pc.criar('e1', entrada);
    await pc.buscar('e1', 'p1');
    await pc.atualizar('e1', 'p1', { price: '11' });
    await pc.status('e1', 'p1', { active: false });
    expect(produtos.listar).toHaveBeenCalledWith('e1', { active: 'all' });
    expect(produtos.criar).toHaveBeenCalledWith('e1', entrada);
    expect(produtos.alterarStatus).toHaveBeenCalledWith('e1', 'p1', false);

    const grupos = servico();
    const gc = new GruposController(grupos as unknown as GruposService);
    const grupo = { productId: 'p1', name: 'Borda', maxSelect: 1, options: [{ name: 'Catupiry', price: '8.00' }] };
    await gc.listar('e1', { productId: 'p1' });
    await gc.criar('e1', grupo);
    await gc.buscar('e1', 'g1');
    await gc.atualizar('e1', 'g1', { maxSelect: 2 });
    await gc.status('e1', 'g1', { active: false });
    expect(grupos.listar).toHaveBeenCalledWith('e1', { productId: 'p1' });
    expect(grupos.criar).toHaveBeenCalledWith('e1', grupo);
    expect(grupos.atualizar).toHaveBeenCalledWith('e1', 'g1', { maxSelect: 2 });
    expect(grupos.alterarStatus).toHaveBeenCalledWith('e1', 'g1', false);
  });
});
