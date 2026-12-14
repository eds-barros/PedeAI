import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiCreatedResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ListagemQueryDto } from '../../common/listagem/listagem';
import { EmpresaAtual } from '../../common/tenant/empresa-atual.decorator';
import { Permissoes } from '../../common/tenant/permissoes.decorator';
import { StatusDto, UUID } from './dto/comum.dto';
import { AtualizarSetorDto, CriarSetorDto } from './dto/setores.dto';
import { SetoresService } from './setores.service';

const EXEMPLO = {
  id: '44444444-4444-4444-8444-000000000001',
  name: 'Cozinha',
  printerName: 'EPSON-COZINHA',
  active: true,
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-01T00:00:00.000Z',
};

@ApiTags('Catálogo: setores de produção')
@ApiBearerAuth('access-token')
@Controller('production-sectors')
export class SetoresController {
  constructor(private readonly setores: SetoresService) {}

  @Get()
  @Permissoes('produtos:ler')
  @ApiOperation({
    summary: 'Lista os setores de produção da empresa ativa',
    description: 'sort: name (padrão) ou createdAt. Sem active, só ativos.',
  })
  @ApiOkResponse({ schema: { example: { data: [EXEMPLO], meta: { page: 1, pageSize: 20, total: 1, totalPages: 1 } } } })
  listar(@EmpresaAtual() empresaId: string, @Query() query: ListagemQueryDto) {
    return this.setores.listar(empresaId, query);
  }

  @Post()
  @Permissoes('produtos:gerenciar')
  @ApiOperation({ summary: 'Cria setor de produção. Nome único na empresa (409).' })
  @ApiCreatedResponse({ schema: { example: EXEMPLO } })
  criar(@EmpresaAtual() empresaId: string, @Body() dto: CriarSetorDto) {
    return this.setores.criar(empresaId, dto);
  }

  @Get(':id')
  @Permissoes('produtos:ler')
  @ApiOperation({ summary: 'Consulta setor, inclusive inativo. Outra empresa: 404.' })
  @ApiOkResponse({ schema: { example: EXEMPLO } })
  buscar(@EmpresaAtual() empresaId: string, @Param('id', UUID) id: string) {
    return this.setores.buscar(empresaId, id);
  }

  @Patch(':id')
  @Permissoes('produtos:gerenciar')
  @ApiOperation({ summary: 'Altera nome ou impressora' })
  @ApiOkResponse({ schema: { example: EXEMPLO } })
  atualizar(@EmpresaAtual() empresaId: string, @Param('id', UUID) id: string, @Body() dto: AtualizarSetorDto) {
    return this.setores.atualizar(empresaId, id, dto);
  }

  @Patch(':id/status')
  @Permissoes('produtos:gerenciar')
  @ApiOperation({ summary: 'Ativa ou desativa. Não há DELETE.' })
  @ApiOkResponse({ schema: { example: { ...EXEMPLO, active: false } } })
  status(@EmpresaAtual() empresaId: string, @Param('id', UUID) id: string, @Body() dto: StatusDto) {
    return this.setores.alterarStatus(empresaId, id, dto.active);
  }
}
