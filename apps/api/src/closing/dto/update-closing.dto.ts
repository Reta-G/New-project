import { IsNumber, IsOptional, IsString, Min } from 'class-validator';

export class UpdateClosingDto {
  @IsOptional()
  @IsNumber()
  @Min(0)
  totalSales?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  totalExpenses?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  paymentsReceived?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  cashBalance?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  stockValue?: number;

  @IsOptional()
  @IsString()
  notes?: string;

  @IsString()
  editReason!: string;
}
