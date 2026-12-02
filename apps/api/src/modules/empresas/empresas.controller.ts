import { Body, Controller, Get, Patch } from '@nestjs/common';
import { ApiBearerAuth, ApiBody, ApiOkResponse, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { Papel } from '@prisma/client';
import { EmpresaAtual } from '../../common/tenant/empresa-atual.decorator';
import { Papeis } from '../../common/tenant/papeis.decorator';
import { UsuarioAtual } from '../../common/tenant/usuario-atual.decorator';
import { UsuarioAutenticado } from '../../common/tenant/usuario-autenticado';
import { AtualizarEmpresaDto } from './dto/empresas.dto';
import { EmpresasService } from './empresas.service';

const EXEMPLO_EMPRESA = {
  id: '11111111-1111-4111-8111-111111111111',
  nomeFantasia: 'Pizzaria Bella Napoli',
  slug: 'pizzaria-bella-napoli',
  logoUrl: null,
  razaoSocial: 'Pizzaria Bella Napoli Ltda',
  cnpj: '11222333000181',
  telefone: '1133334444',
  email: 'contato@pizzaria.local',
  endereco: 'Rua das Pizzas, 100',
};

const EXEMPLO_ATUALIZAR_EMPRESA = {
  nomeFantasia: 'Pizzaria Bella Napoli',
  razaoSocial: 'Pizzaria Bella Napoli Ltda',
  telefone: '1133334444',
  email: 'contato@pizzaria.local',
  endereco: 'Rua das Pizzas, 100',
  logoUrl: 'https://cdn.exemplo/logo.png',
};

@ApiTags('Empresas')
@ApiBearerAuth('access-token')
@Controller('companies')
export class EmpresasController {
  constructor(private readonly empresas: EmpresasService) {}

  @Get('current')
  @ApiOperation({ summary: 'Empresa ativa. O cadastro completo só vai para Admin e Gerente.' })
  @ApiOkResponse({
    description: 'Caixa, garçom e cozinha recebem só id, nomeFantasia, slug e logoUrl.',
    schema: { example: EXEMPLO_EMPRESA },
  })
  atual(@EmpresaAtual() empresaId: string, @UsuarioAtual() usuario: UsuarioAutenticado) {
    return this.empresas.atual(empresaId, usuario.papel);
  }

  @Patch('current')
  @Papeis(Papel.ADMIN)
  @ApiOperation({ summary: 'Atualiza o cadastro da empresa ativa. CNPJ e slug não mudam.' })
  @ApiBody({ type: AtualizarEmpresaDto, examples: { cadastro: { value: EXEMPLO_ATUALIZAR_EMPRESA } } })
  @ApiResponse({ status: 200, description: 'Cadastro atualizado.', schema: { example: EXEMPLO_EMPRESA } })
  atualizar(@EmpresaAtual() empresaId: string, @Body() dto: AtualizarEmpresaDto) {
    return this.empresas.atualizar(empresaId, dto);
  }
}
