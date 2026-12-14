import { BadRequestException, ParseUUIDPipe } from '@nestjs/common';
import { ApiProperty } from '@nestjs/swagger';
import { TransformFnParams } from 'class-transformer';
import { IsBoolean } from 'class-validator';

export const UUID = new ParseUUIDPipe({
  version: '4',
  exceptionFactory: () => new BadRequestException('Identificador inválido.'),
});

export class StatusDto {
  @ApiProperty({ example: false })
  @IsBoolean({ message: 'Informe se o registro fica ativo.' })
  active!: boolean;
}

/** Tira espaços das pontas. Mantém o tipo original se não for texto, para o validador recusar. */
export function aparar({ value }: TransformFnParams): unknown {
  return typeof value === 'string' ? value.trim() : value;
}

/** Como `aparar`, mas texto vazio vira null (campo opcional apagado). */
export function apararOuNulo({ value }: TransformFnParams): unknown {
  if (typeof value !== 'string') return value;
  const limpo = value.trim();
  return limpo === '' ? null : limpo;
}
