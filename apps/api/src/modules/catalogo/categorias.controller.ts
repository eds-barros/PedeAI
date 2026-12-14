import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiCreatedResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ListagemQueryDto } from '../../common/listagem/listagem';
import { EmpresaAtual } from '../../common/tenant/empresa-atual.decorator';
import { Permissoes } from '../../common/tenant/permissoes.decorator';
import { CategoriasService } from './categorias.service';
import { AtualizarCategoriaDto, CriarCategoriaDto } from './dto/categorias.dto';
import { StatusDto, UUID } from './dto/comum.dto';

const EXEMPLO = {
  id: '33333333-3333-4333-8333-000000000001',
  name: 'Pizzas',
  sortOrder: 1,
  active: true,
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-01T00:00:00.000Z',
};

@ApiTags('Catálogo: categorias')
@ApiBearerAuth('access-token')
@Controller('categories')
export class CategoriasController {
  constructor(private readonly categorias: CategoriasService) {}

  @Get()
  @Permissoes('produtos:ler')
  @ApiOperation({
    summary: 'Lista as categorias da empresa ativa',
    description: 'sort: name, sortOrder (padrão) ou createdAt. Sem active, só ativas.',
  })
  @ApiOkResponse({ schema: { example: { data: [EXEMPLO], meta: { page: 1, pageSize: 20, total: 1, totalPages: 1 } } } })
  listar(@EmpresaAtual() empresaId: string, @Query() query: ListagemQueryDto) {
    return this.categorias.listar(empresaId, query);
  }

  @Post()
  @Permissoes('produtos:gerenciar')
  @ApiOperation({ summary: 'Cria categoria. Nome único na empresa, sem diferenciar maiúsculas (409).' })
  @ApiCreatedResponse({ schema: { example: EXEMPLO } })
  criar(@EmpresaAtual() empresaId: string, @Body() dto: CriarCategoriaDto) {
    return this.categorias.criar(empresaId, dto);
  }

  @Get(':id')
  @Permissoes('produtos:ler')
  @ApiOperation({ summary: 'Consulta categoria, inclusive inativa. Outra empresa: 404.' })
  @ApiOkResponse({ schema: { example: EXEMPLO } })
  buscar(@EmpresaAtual() empresaId: string, @Param('id', UUID) id: string) {
    return this.categorias.buscar(empresaId, id);
  }

  @Patch(':id')
  @Permissoes('produtos:gerenciar')
  @ApiOperation({ summary: 'Altera nome ou ordem' })
  @ApiOkResponse({ schema: { example: EXEMPLO } })
  atualizar(@EmpresaAtual() empresaId: string, @Param('id', UUID) id: string, @Body() dto: AtualizarCategoriaDto) {
    return this.categorias.atualizar(empresaId, id, dto);
  }

  @Patch(':id/status')
  @Permissoes('produtos:gerenciar')
  @ApiOperation({ summary: 'Ativa ou desativa. Não há DELETE.' })
  @ApiOkResponse({ schema: { example: { ...EXEMPLO, active: false } } })
  status(@EmpresaAtual() empresaId: string, @Param('id', UUID) id: string, @Body() dto: StatusDto) {
    return this.categorias.alterarStatus(empresaId, id, dto.active);
  }
}
