import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiCreatedResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { EmpresaAtual } from '../../common/tenant/empresa-atual.decorator';
import { Permissoes } from '../../common/tenant/permissoes.decorator';
import { StatusDto, UUID } from './dto/comum.dto';
import { AtualizarGrupoDto, CriarGrupoDto, ListagemGruposQueryDto } from './dto/grupos.dto';
import { GruposService } from './grupos.service';

export const EXEMPLO_GRUPO = {
  id: '66666666-6666-4666-8666-000000000001',
  productId: '55555555-5555-4555-8555-000000000001',
  name: 'Borda',
  minSelect: 0,
  maxSelect: 1,
  sortOrder: 1,
  active: true,
  options: [
    { id: '77777777-7777-4777-8777-000000000001', name: 'Catupiry', price: '8.00', sortOrder: 0, active: true },
    { id: '77777777-7777-4777-8777-000000000002', name: 'Cheddar', price: '8.00', sortOrder: 1, active: true },
  ],
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-01T00:00:00.000Z',
};

@ApiTags('Catálogo: grupos de adicionais')
@ApiBearerAuth('access-token')
@Controller('product-option-groups')
export class GruposController {
  constructor(private readonly grupos: GruposService) {}

  @Get()
  @Permissoes('produtos:ler')
  @ApiOperation({
    summary: 'Lista os grupos de adicionais da empresa ativa',
    description: 'productId filtra por produto. Busca pelo nome. sort: sortOrder (padrão), name ou createdAt.',
  })
  @ApiOkResponse({
    schema: { example: { data: [EXEMPLO_GRUPO], meta: { page: 1, pageSize: 20, total: 1, totalPages: 1 } } },
  })
  listar(@EmpresaAtual() empresaId: string, @Query() query: ListagemGruposQueryDto) {
    return this.grupos.listar(empresaId, query);
  }

  @Post()
  @Permissoes('produtos:gerenciar')
  @ApiOperation({
    summary: 'Cria grupo de adicionais com seus itens',
    description:
      'Ao menos um item. 0 ≤ minSelect ≤ maxSelect, e minSelect cabe nos itens ativos. Nome único no produto (409).',
  })
  @ApiCreatedResponse({ schema: { example: EXEMPLO_GRUPO } })
  criar(@EmpresaAtual() empresaId: string, @Body() dto: CriarGrupoDto) {
    return this.grupos.criar(empresaId, dto);
  }

  @Get(':id')
  @Permissoes('produtos:ler')
  @ApiOperation({ summary: 'Consulta grupo, inclusive inativo. Outra empresa: 404.' })
  @ApiOkResponse({ schema: { example: EXEMPLO_GRUPO } })
  buscar(@EmpresaAtual() empresaId: string, @Param('id', UUID) id: string) {
    return this.grupos.buscar(empresaId, id);
  }

  @Patch(':id')
  @Permissoes('produtos:gerenciar')
  @ApiOperation({
    summary: 'Altera grupo',
    description:
      'Campos ausentes não mudam. options, quando vem, substitui a lista: item com id é mantido e alterado, sem id é criado, o que ficou de fora sai. O grupo não muda de produto.',
  })
  @ApiOkResponse({ schema: { example: EXEMPLO_GRUPO } })
  atualizar(@EmpresaAtual() empresaId: string, @Param('id', UUID) id: string, @Body() dto: AtualizarGrupoDto) {
    return this.grupos.atualizar(empresaId, id, dto);
  }

  @Patch(':id/status')
  @Permissoes('produtos:gerenciar')
  @ApiOperation({ summary: 'Ativa ou desativa. Não há DELETE.' })
  @ApiOkResponse({ schema: { example: { ...EXEMPLO_GRUPO, active: false } } })
  status(@EmpresaAtual() empresaId: string, @Param('id', UUID) id: string, @Body() dto: StatusDto) {
    return this.grupos.alterarStatus(empresaId, id, dto.active);
  }
}
