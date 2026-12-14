import { Module } from '@nestjs/common';
import { CategoriasController } from './categorias.controller';
import { CategoriasService } from './categorias.service';
import { ProdutosController } from './produtos.controller';
import { ProdutosService } from './produtos.service';
import { SetoresController } from './setores.controller';
import { SetoresService } from './setores.service';

@Module({
  controllers: [CategoriasController, SetoresController, ProdutosController],
  providers: [CategoriasService, SetoresService, ProdutosService],
  exports: [CategoriasService, SetoresService, ProdutosService],
})
export class CatalogoModule {}
