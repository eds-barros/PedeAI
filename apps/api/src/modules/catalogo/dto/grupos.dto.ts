import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { ListagemQueryDto } from '../../../common/listagem/listagem';
import { aparar } from './comum.dto';
import { PRECO } from './produtos.dto';

export const MAX_SELECAO = 100;
export const MAX_OPCOES = 100;

export class OpcaoAdicionalDto {
  @ApiPropertyOptional({
    example: '77777777-7777-4777-8777-000000000001',
    description: 'Mande o id para manter um item que já existe. Sem id, o item é criado.',
  })
  @IsOptional()
  @IsUUID('4', { message: 'Item inválido.' })
  id?: string;

  @ApiProperty({ example: 'Catupiry' })
  @Transform(aparar)
  @IsString({ message: 'O nome deve ser um texto.' })
  @MinLength(1, { message: 'Informe o nome.' })
  @MaxLength(120, { message: 'Use no máximo 120 caracteres.' })
  name!: string;

  @ApiProperty({ example: '8.00', description: 'Soma ao preço do produto. "0.00" para item sem custo.' })
  @Transform(aparar)
  @IsString({ message: 'Informe o preço como texto, por exemplo "8.00".' })
  @Matches(PRECO, { message: 'Informe um preço válido, por exemplo 8.00.' })
  price!: string;

  @ApiPropertyOptional({ example: 1, description: 'Sem valor, vale a posição na lista.' })
  @IsOptional()
  @IsInt({ message: 'Use um número inteiro.' })
  @Min(0, { message: 'A ordem não pode ser negativa.' })
  @Max(100000, { message: 'A ordem deve ser no máximo 100000.' })
  sortOrder?: number;

  @ApiPropertyOptional({ example: true, default: true })
  @IsOptional()
  @IsBoolean({ message: 'Informe se o item fica ativo.' })
  active?: boolean;
}

export class CriarGrupoDto {
  @ApiProperty({ example: '55555555-5555-4555-8555-000000000001' })
  @IsUUID('4', { message: 'Escolha o produto.' })
  productId!: string;

  @ApiProperty({ example: 'Borda' })
  @Transform(aparar)
  @IsString({ message: 'O nome deve ser um texto.' })
  @MinLength(1, { message: 'Informe o nome.' })
  @MaxLength(120, { message: 'Use no máximo 120 caracteres.' })
  name!: string;

  @ApiPropertyOptional({ example: 0, default: 0, description: '0 deixa o grupo opcional.' })
  @IsOptional()
  @IsInt({ message: 'Use um número inteiro.' })
  @Min(0, { message: 'O valor não pode ser negativo.' })
  @Max(MAX_SELECAO, { message: `Use no máximo ${MAX_SELECAO}.` })
  minSelect?: number;

  @ApiProperty({ example: 1 })
  @IsInt({ message: 'Use um número inteiro.' })
  @Min(1, { message: 'O máximo deve ser pelo menos 1.' })
  @Max(MAX_SELECAO, { message: `Use no máximo ${MAX_SELECAO}.` })
  maxSelect!: number;

  @ApiPropertyOptional({ example: 1, default: 0 })
  @IsOptional()
  @IsInt({ message: 'Use um número inteiro.' })
  @Min(0, { message: 'A ordem não pode ser negativa.' })
  @Max(100000, { message: 'A ordem deve ser no máximo 100000.' })
  sortOrder?: number;

  @ApiPropertyOptional({
    example: true,
    default: true,
    description: 'Aceito aqui porque o formulário do produto grava o grupo inteiro de uma vez.',
  })
  @IsOptional()
  @IsBoolean({ message: 'Informe se o grupo fica ativo.' })
  active?: boolean;

  @ApiProperty({ type: [OpcaoAdicionalDto] })
  @IsArray({ message: 'Inclua ao menos um item.' })
  @ArrayMinSize(1, { message: 'Inclua ao menos um item.' })
  @ArrayMaxSize(MAX_OPCOES, { message: `Use no máximo ${MAX_OPCOES} itens.` })
  @ValidateNested({ each: true })
  @Type(() => OpcaoAdicionalDto)
  options!: OpcaoAdicionalDto[];
}

/** Campos ausentes não mudam. `options`, quando vem, substitui a lista inteira. */
export class AtualizarGrupoDto extends PartialType(CriarGrupoDto) {}

export class ListagemGruposQueryDto extends ListagemQueryDto {
  @ApiPropertyOptional({ description: 'Só os grupos deste produto.' })
  @IsOptional()
  @IsUUID('4', { message: 'Produto inválido.' })
  productId?: string;
}
