import { Module } from '@nestjs/common';
import { CategoriasController } from './categorias.controller';
import { CategoriasService } from './categorias.service';
import { GruposController } from './grupos.controller';
import { GruposService } from './grupos.service';
import { ImportacaoController } from './importacao/importacao.controller';
import { ImportacaoService } from './importacao/importacao.service';
import { ProdutosController } from './produtos.controller';
import { ProdutosService } from './produtos.service';
import { SetoresController } from './setores.controller';
import { SetoresService } from './setores.service';

@Module({
  controllers: [CategoriasController, SetoresController, ProdutosController, GruposController, ImportacaoController],
  providers: [CategoriasService, SetoresService, ProdutosService, GruposService, ImportacaoService],
  exports: [CategoriasService, SetoresService, ProdutosService, GruposService],
})
export class CatalogoModule {}
