import { Controller, HttpCode, Post, Query, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiBody, ApiConsumes, ApiOkResponse, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import type { FastifyRequest } from 'fastify';
import { EmpresaAtual } from '../../../common/tenant/empresa-atual.decorator';
import { Permissoes } from '../../../common/tenant/permissoes.decorator';
import { MAX_BYTES } from './csv';
import { erroArquivo, ImportacaoService } from './importacao.service';

const EXEMPLO = {
  dryRun: true,
  totalLines: 3,
  validLines: 2,
  invalidLines: 1,
  created: 1,
  updated: 1,
  errors: [{ line: 4, field: 'preco', message: 'Informe o preço.' }],
};

/** Só o que a rota usa da requisição com o @fastify/multipart registrado. */
type ArquivoMultipart = { fieldname: string; toBuffer(): Promise<Buffer> };
export type RequisicaoMultipart = Pick<FastifyRequest, 'isMultipart'> & {
  file(opcoes: { limits: { fileSize: number; files: number } }): Promise<ArquivoMultipart | undefined>;
};

@ApiTags('Catálogo: produtos')
@ApiBearerAuth('access-token')
@Controller('products')
export class ImportacaoController {
  constructor(private readonly importacao: ImportacaoService) {}

  @Post('import')
  @HttpCode(200)
  @Permissoes('produtos:gerenciar')
  @ApiOperation({
    summary: 'Importa produtos de um CSV',
    description:
      'multipart/form-data, campo file. UTF-8, até 2 MB e 5.000 linhas. Colunas: nome;codigo;categoria;setor;unidade;preco;ncm;cfop;ativo. ' +
      'dryRun=true só valida; dryRun=false grava as linhas válidas. Código existente atualiza; vazio ou novo cria. ' +
      'Cabeçalho errado, arquivo grande ou com linhas demais: 400 sem gravar nada.',
  })
  @ApiQuery({ name: 'dryRun', enum: ['true', 'false'], required: true })
  @ApiConsumes('multipart/form-data')
  @ApiBody({ schema: { type: 'object', properties: { file: { type: 'string', format: 'binary' } } } })
  @ApiOkResponse({ schema: { example: EXEMPLO } })
  async importar(
    @EmpresaAtual() empresaId: string,
    @Query('dryRun') dryRun: string | undefined,
    @Req() req: RequisicaoMultipart,
  ) {
    if (dryRun !== 'true' && dryRun !== 'false') {
      throw erroArquivo('Informe dryRun=true ou dryRun=false.', 'dryRun');
    }
    const conteudo = await lerArquivo(req);
    return this.importacao.importar(empresaId, conteudo, dryRun === 'true');
  }
}

export async function lerArquivo(req: RequisicaoMultipart): Promise<Buffer> {
  const semArquivo = () => erroArquivo('Envie o arquivo no campo file.');
  if (!req.isMultipart()) throw semArquivo();
  let parte: ArquivoMultipart | undefined;
  try {
    parte = await req.file({ limits: { fileSize: MAX_BYTES, files: 1 } });
  } catch {
    throw semArquivo();
  }
  if (!parte || parte.fieldname !== 'file') throw semArquivo();
  try {
    return await parte.toBuffer();
  } catch (erro) {
    if ((erro as { code?: string }).code === 'FST_REQ_FILE_TOO_LARGE') throw erroArquivo('O arquivo passa de 2 MB.');
    throw semArquivo();
  }
}
