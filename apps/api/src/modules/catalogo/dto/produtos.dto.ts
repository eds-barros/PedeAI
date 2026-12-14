import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { UnidadeProduto } from '@prisma/client';
import { Transform } from 'class-transformer';
import { IsEnum, IsOptional, IsString, IsUUID, Matches, MaxLength, MinLength } from 'class-validator';
import { aparar, apararOuNulo } from './comum.dto';

/** Até 8 dígitos inteiros e até 2 decimais com ponto: cabe em Decimal(10, 2). */
export const PRECO = /^\d{1,8}(\.\d{1,2})?$/;

export class CriarProdutoDto {
  @ApiProperty({ example: 'Pizza Margherita' })
  @Transform(aparar)
  @IsString({ message: 'O nome deve ser um texto.' })
  @MinLength(1, { message: 'Informe o nome.' })
  @MaxLength(120, { message: 'Use no máximo 120 caracteres.' })
  name!: string;

  @ApiPropertyOptional({ example: 'Molho de tomate, mussarela e manjericão', nullable: true })
  @IsOptional()
  @Transform(apararOuNulo)
  @IsString({ message: 'A descrição deve ser um texto.' })
  @MaxLength(500, { message: 'Use no máximo 500 caracteres.' })
  description?: string | null;

  @ApiPropertyOptional({ example: 'PZ-001', nullable: true, description: 'Único na empresa, sem diferenciar maiúsculas.' })
  @IsOptional()
  @Transform(apararOuNulo)
  @IsString({ message: 'O código deve ser um texto.' })
  @MaxLength(40, { message: 'Use no máximo 40 caracteres.' })
  code?: string | null;

  @ApiProperty({ example: '11111111-1111-4111-8111-aaaaaaaaaaaa' })
  @IsUUID('4', { message: 'Escolha a categoria.' })
  categoryId!: string;

  @ApiPropertyOptional({ example: null, nullable: true })
  @IsOptional()
  @IsUUID('4', { message: 'Setor de produção inválido.' })
  productionSectorId?: string | null;

  @ApiProperty({ enum: UnidadeProduto, example: UnidadeProduto.UN })
  @IsEnum(UnidadeProduto, { message: 'Unidade inválida.' })
  unit!: UnidadeProduto;

  @ApiProperty({ example: '39.90', description: 'Decimal com ponto, até duas casas. Sem float.' })
  @Transform(aparar)
  @IsString({ message: 'Informe o preço como texto, por exemplo "39.90".' })
  @Matches(PRECO, { message: 'Informe um preço válido, por exemplo 39.90.' })
  price!: string;

  @ApiPropertyOptional({ example: '21069090', nullable: true })
  @IsOptional()
  @Transform(apararOuNulo)
  @IsString({ message: 'O NCM deve ser um texto.' })
  @Matches(/^\d{8}$/, { message: 'O NCM tem 8 dígitos.' })
  ncm?: string | null;

  @ApiPropertyOptional({ example: '5102', nullable: true })
  @IsOptional()
  @Transform(apararOuNulo)
  @IsString({ message: 'O CFOP deve ser um texto.' })
  @Matches(/^\d{4}$/, { message: 'O CFOP tem 4 dígitos.' })
  cfop?: string | null;
}

export class AtualizarProdutoDto extends PartialType(CriarProdutoDto) {}
