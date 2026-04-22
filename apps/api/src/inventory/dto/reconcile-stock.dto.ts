import { UnitOfMeasure } from '@prisma/client';
import { IsEnum, IsIn, IsInt, IsOptional, IsString, Min } from 'class-validator';

const inventoryRecordTypes = ['GOOD', 'DAMAGED', 'EMPTY', 'UNSOLD', 'LOST', 'COUNT'] as const;
export type InventoryRecordType = (typeof inventoryRecordTypes)[number];

export class ReconcileStockDto {
  @IsString()
  productId!: string;

  @IsOptional()
  @IsEnum(UnitOfMeasure)
  unit?: UnitOfMeasure;

  @IsOptional()
  @IsInt()
  @Min(0)
  countedQuantity?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  countedQuantityBase?: number;

  @IsOptional()
  @IsString()
  @IsIn(inventoryRecordTypes)
  recordType?: InventoryRecordType;

  @IsOptional()
  @IsInt()
  @Min(1)
  quantity?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  quantityBase?: number;

  @IsOptional()
  @IsString()
  notes?: string;
}
