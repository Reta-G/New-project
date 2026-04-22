import { IsNumber, IsOptional, Min } from 'class-validator';

export class UpdateProductPricesDto {
  @IsOptional()
  @IsNumber()
  @Min(0)
  sellingPriceBottle?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  sellingPricePack?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  sellingPriceCrate?: number;
}
