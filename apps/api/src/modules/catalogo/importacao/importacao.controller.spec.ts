import { BadRequestException } from '@nestjs/common';
import { ImportacaoController, lerArquivo, RequisicaoMultipart } from './importacao.controller';
import { ImportacaoService } from './importacao.service';

const requisicao = (parcial: Partial<{ multipart: boolean; file: RequisicaoMultipart['file'] }> = {}) =>
  ({
    isMultipart: () => parcial.multipart ?? true,
    file:
      parcial.file ?? (() => Promise.resolve({ fieldname: 'file', toBuffer: () => Promise.resolve(Buffer.from('csv')) })),
  }) as RequisicaoMultipart;

async function mensagem(promessa: Promise<unknown>) {
  try {
    await promessa;
  } catch (erro) {
    return ((erro as BadRequestException).getResponse() as { errors: unknown[] }).errors;
  }
  throw new Error('deveria ter falhado');
}

describe('ImportacaoController', () => {
  const servico = { importar: jest.fn().mockResolvedValue({ dryRun: true }) };
  const controller = new ImportacaoController(servico as unknown as ImportacaoService);

  it('exige dryRun true ou false antes de ler o arquivo', async () => {
    const req = requisicao();
    const file = jest.spyOn(req, 'file');
    for (const valor of [undefined, '', 'sim', 'TRUE']) {
      expect(await mensagem(controller.importar('e1', valor, req))).toEqual([
        { field: 'dryRun', message: 'Informe dryRun=true ou dryRun=false.' },
      ]);
    }
    expect(file).not.toHaveBeenCalled();
  });

  it('repassa empresa, conteúdo e dryRun ao serviço', async () => {
    await controller.importar('e1', 'false', requisicao());
    expect(servico.importar).toHaveBeenCalledWith('e1', Buffer.from('csv'), false);
  });
});

describe('lerArquivo', () => {
  const semArquivo = [{ field: 'file', message: 'Envie o arquivo no campo file.' }];

  it('recusa corpo que não é multipart, sem arquivo, campo errado ou multipart quebrado', async () => {
    expect(await mensagem(lerArquivo(requisicao({ multipart: false })))).toEqual(semArquivo);
    expect(await mensagem(lerArquivo(requisicao({ file: () => Promise.resolve(undefined) })))).toEqual(semArquivo);
    const outroCampo = () => Promise.resolve({ fieldname: 'arquivo', toBuffer: () => Promise.resolve(Buffer.from('')) });
    expect(await mensagem(lerArquivo(requisicao({ file: outroCampo })))).toEqual(semArquivo);
    expect(await mensagem(lerArquivo(requisicao({ file: () => Promise.reject(new Error('x')) })))).toEqual(semArquivo);
    const corte = () =>
      Promise.resolve({ fieldname: 'file', toBuffer: () => Promise.reject(new Error('conexão caiu')) });
    expect(await mensagem(lerArquivo(requisicao({ file: corte })))).toEqual(semArquivo);
  });

  it('arquivo acima do limite vira "O arquivo passa de 2 MB."', async () => {
    const grande = () =>
      Promise.resolve({
        fieldname: 'file',
        toBuffer: () => Promise.reject(Object.assign(new Error('grande'), { code: 'FST_REQ_FILE_TOO_LARGE' })),
      });
    expect(await mensagem(lerArquivo(requisicao({ file: grande })))).toEqual([
      { field: 'file', message: 'O arquivo passa de 2 MB.' },
    ]);
  });
});
