import { BadRequestException, ConflictException } from '@nestjs/common';

export type ErroCampo = { field: string; message: string };

export function erroCampos(errors: ErroCampo[]): BadRequestException {
  return new BadRequestException({ statusCode: 400, message: 'Dados inválidos.', errors });
}

/** O PATCH aceita campos ausentes, mas não null num campo obrigatório. */
export function recusarNulos(dto: object, campos: string[]): void {
  const registro = dto as Record<string, unknown>;
  const errors = campos
    .filter((campo) => registro[campo] === null)
    .map((campo) => ({ field: campo, message: 'Este campo não pode ficar vazio.' }));
  if (errors.length) throw erroCampos(errors);
}

/**
 * Busca um registro da empresa com o mesmo valor, sem diferenciar maiúsculas, e responde 409.
 * O índice único do banco cobre o valor exato; esta checagem cobre "Pizzas" x "pizzas".
 */
export async function afirmarUnico(
  buscar: (filtro: { equals: string; mode: 'insensitive' }) => Promise<{ id: string } | null>,
  valor: string,
  idAtual: string | undefined,
  mensagem: string,
): Promise<void> {
  const existente = await buscar({ equals: valor, mode: 'insensitive' });
  if (existente && existente.id !== idAtual) throw new ConflictException(mensagem);
}

export function datas(registro: { criadoEm: Date; atualizadoEm: Date }) {
  return { createdAt: registro.criadoEm.toISOString(), updatedAt: registro.atualizadoEm.toISOString() };
}
