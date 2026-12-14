import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { aparar, apararOuNulo } from './comum.dto';

export class CriarSetorDto {
  @ApiProperty({ example: 'Cozinha' })
  @Transform(aparar)
  @IsString({ message: 'O nome deve ser um texto.' })
  @MinLength(1, { message: 'Informe o nome.' })
  @MaxLength(120, { message: 'Use no máximo 120 caracteres.' })
  name!: string;

  @ApiPropertyOptional({ example: 'EPSON-COZINHA', nullable: true })
  @IsOptional()
  @Transform(apararOuNulo)
  @IsString({ message: 'A impressora deve ser um texto.' })
  @MaxLength(80, { message: 'Use no máximo 80 caracteres.' })
  printerName?: string | null;
}

export class AtualizarSetorDto extends PartialType(CriarSetorDto) {}
