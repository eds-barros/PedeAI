import { BadRequestException } from '@nestjs/common';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';

export const FILTROS_ATIVO = ['true', 'false', 'all'] as const;
export type FiltroAtivo = (typeof FILTROS_ATIVO)[number];

/**
 * Query comum das listagens de cadastro (contrato da Sprint 2):
 * page, pageSize (máx. 100), search, active (true|false|all, padrão true), sort e order.
 * Cada recurso valida `sort` contra a própria lista com `ordenacao()`.
 */
export class ListagemQueryDto {
  @ApiPropertyOptional({ example: 1, default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'A página deve ser um número inteiro.' })
  @Min(1, { message: 'A página deve ser no mínimo 1.' })
  page?: number;

  @ApiPropertyOptional({ example: 20, default: 20 })
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'pageSize deve ser um número inteiro.' })
  @Min(1, { message: 'pageSize deve ser no mínimo 1.' })
  @Max(100, { message: 'pageSize não pode ser maior que 100.' })
  pageSize?: number;

  @ApiPropertyOptional({ example: 'pizza' })
  @IsOptional()
  @IsString({ message: 'A busca deve ser um texto.' })
  @MaxLength(120, { message: 'A busca deve ter no máximo 120 caracteres.' })
  search?: string;

  @ApiPropertyOptional({ enum: FILTROS_ATIVO, default: 'true', description: 'Sem o parâmetro, só ativos.' })
  @IsOptional()
  @IsIn(FILTROS_ATIVO, { message: 'O filtro active deve ser true, false ou all.' })
  active?: FiltroAtivo;

  @ApiPropertyOptional({ example: 'name' })
  @IsOptional()
  @IsString({ message: 'sort deve ser um texto.' })
  sort?: string;

  @ApiPropertyOptional({ enum: ['asc', 'desc'], default: 'asc' })
  @IsOptional()
  @IsIn(['asc', 'desc'], { message: 'order deve ser asc ou desc.' })
  order?: 'asc' | 'desc';
}

/** Filtro de `ativo` para o where do Prisma. `undefined` significa todos. */
export function filtroAtivo(active: FiltroAtivo | undefined): boolean | undefined {
  if (active === 'all') return undefined;
  return active !== 'false';
}

export function paginacao(query: ListagemQueryDto): { page: number; pageSize: number; skip: number; take: number } {
  const page = query.page ?? 1;
  const pageSize = query.pageSize ?? 20;
  return { page, pageSize, skip: (page - 1) * pageSize, take: pageSize };
}

export function meta(total: number, page: number, pageSize: number) {
  return { page, pageSize, total, totalPages: total === 0 ? 0 : Math.ceil(total / pageSize) };
}

/**
 * Traduz `sort` (nome do contrato) para o campo do Prisma. Sort fora da lista: 400.
 * O id entra como desempate para a paginação não repetir nem pular registros.
 */
export function ordenacao<C extends string>(
  query: ListagemQueryDto,
  campos: Record<string, C>,
  padrao: string,
): Record<string, 'asc' | 'desc'>[] {
  const sort = query.sort ?? padrao;
  const campo = Object.prototype.hasOwnProperty.call(campos, sort) ? campos[sort] : undefined;
  if (!campo) {
    const aceitos = Object.keys(campos).join(', ');
    throw new BadRequestException({
      statusCode: 400,
      message: 'Dados inválidos.',
      errors: [{ field: 'sort', message: `Ordenação inválida. Use: ${aceitos}.` }],
    });
  }
  const direcao = query.order ?? 'asc';
  return [{ [campo]: direcao }, { id: 'asc' }];
}
