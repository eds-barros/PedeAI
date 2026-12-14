import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiCreatedResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ListagemQueryDto } from '../../common/listagem/listagem';
import { EmpresaAtual } from '../../common/tenant/empresa-atual.decorator';
import { Permissoes } from '../../common/tenant/permissoes.decorator';
import { StatusDto, UUID } from './dto/comum.dto';
import { AtualizarProdutoDto, CriarProdutoDto } from './dto/produtos.dto';
import { EXEMPLO_GRUPO } from './grupos.controller';
import { ProdutosService } from './produtos.service';

const EXEMPLO = {
  id: '55555555-5555-4555-8555-000000000001',
  name: 'Pizza Margherita',
  description: 'Molho de tomate, mussarela e manjericão',
  code: 'PZ-001',
  categoryId: '33333333-3333-4333-8333-000000000001',
  productionSectorId: '44444444-4444-4444-8444-000000000001',
  unit: 'UN',
  price: '49.90',
  ncm: '21069090',
  cfop: '5102',
  active: true,
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-01T00:00:00.000Z',
  category: { id: '33333333-3333-4333-8333-000000000001', name: 'Pizzas' },
  productionSector: { id: '44444444-4444-4444-8444-000000000001', name: 'Cozinha' },
};

@ApiTags('Catálogo: produtos')
@ApiBearerAuth('access-token')
@Controller('products')
export class ProdutosController {
  constructor(private readonly produtos: ProdutosService) {}

  @Get()
  @Permissoes('produtos:ler')
  @ApiOperation({
    summary: 'Lista os produtos da empresa ativa',
    description: 'Busca por nome e código. sort: name (padrão), code, price ou createdAt. Sem active, só ativos.',
  })
  @ApiOkResponse({ schema: { example: { data: [EXEMPLO], meta: { page: 1, pageSize: 20, total: 1, totalPages: 1 } } } })
  listar(@EmpresaAtual() empresaId: string, @Query() query: ListagemQueryDto) {
    return this.produtos.listar(empresaId, query);
  }

  @Post()
  @Permissoes('produtos:gerenciar')
  @ApiOperation({
    summary: 'Cria produto',
    description:
      'Categoria e setor precisam ser da empresa e estar ativos (400 no campo). Nome e código únicos na empresa, sem diferenciar maiúsculas (409).',
  })
  @ApiCreatedResponse({ schema: { example: EXEMPLO } })
  criar(@EmpresaAtual() empresaId: string, @Body() dto: CriarProdutoDto) {
    return this.produtos.criar(empresaId, dto);
  }

  @Get(':id')
  @Permissoes('produtos:ler')
  @ApiOperation({ summary: 'Consulta produto, inclusive inativo, com os grupos de adicionais. Outra empresa: 404.' })
  @ApiOkResponse({ schema: { example: { ...EXEMPLO, optionGroups: [EXEMPLO_GRUPO] } } })
  buscar(@EmpresaAtual() empresaId: string, @Param('id', UUID) id: string) {
    return this.produtos.buscar(empresaId, id);
  }

  @Patch(':id')
  @Permissoes('produtos:gerenciar')
  @ApiOperation({
    summary: 'Altera produto',
    description: 'Campos ausentes não mudam. null apaga os opcionais (descrição, código, setor, NCM, CFOP).',
  })
  @ApiOkResponse({ schema: { example: EXEMPLO } })
  atualizar(@EmpresaAtual() empresaId: string, @Param('id', UUID) id: string, @Body() dto: AtualizarProdutoDto) {
    return this.produtos.atualizar(empresaId, id, dto);
  }

  @Patch(':id/status')
  @Permissoes('produtos:gerenciar')
  @ApiOperation({ summary: 'Ativa ou desativa. Não há DELETE.' })
  @ApiOkResponse({ schema: { example: { ...EXEMPLO, active: false } } })
  status(@EmpresaAtual() empresaId: string, @Param('id', UUID) id: string, @Body() dto: StatusDto) {
    return this.produtos.alterarStatus(empresaId, id, dto.active);
  }
}
