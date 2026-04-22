import { IsInt, IsNumber, IsOptional, IsString, Min } from 'class-validator';

export class CreateProductDto {
  @IsString()
  sku!: string;

  @IsString()
  name!: string;

  @IsOptional()
  @IsString()
  brand?: string;

  @IsString()
  categoryId!: string;

  @IsInt()
  @Min(1)
  bottlesPerPack!: number;

  @IsInt()
  @Min(1)
  bottlesPerCrate!: number;

  @IsInt()
  @Min(0)
  reorderLevelBase!: number;

  @IsNumber()
  @Min(0)
  costPrice!: number;

  @IsNumber()
  @Min(0)
  sellingPrice!: number;
}
