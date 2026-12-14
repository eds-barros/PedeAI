import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsInt, IsOptional, IsString, Max, MaxLength, Min, MinLength } from 'class-validator';
import { aparar } from './comum.dto';

export class CriarCategoriaDto {
  @ApiProperty({ example: 'Pizzas' })
  @Transform(aparar)
  @IsString({ message: 'O nome deve ser um texto.' })
  @MinLength(1, { message: 'Informe o nome.' })
  @MaxLength(120, { message: 'Use no máximo 120 caracteres.' })
  name!: string;

  @ApiPropertyOptional({ example: 1, default: 0, description: 'Posição no cardápio. Menor aparece antes.' })
  @IsOptional()
  @IsInt({ message: 'Use um número inteiro.' })
  @Min(0, { message: 'A ordem não pode ser negativa.' })
  @Max(100000, { message: 'A ordem deve ser no máximo 100000.' })
  sortOrder?: number;
}

export class AtualizarCategoriaDto extends PartialType(CriarCategoriaDto) {}
