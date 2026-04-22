import { PaymentMethod, SaleMode, UnitOfMeasure } from '@prisma/client';
import {
  IsArray,
  ArrayMinSize,
  IsDateString,
  IsEnum,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Min,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';

class SaleItemDto {
  @IsString()
  productId!: string;

  @IsEnum(UnitOfMeasure)
  unit!: UnitOfMeasure;

  @IsInt()
  @Min(1)
  quantity!: number;

  @IsNumber()
  @Min(0)
  unitPrice!: number;
}

class DeliveryAssignmentDto {
  @IsString()
  vehicleId!: string;

  @IsString()
  driverId!: string;

  @IsDateString()
  scheduledDate!: string;

  @IsString()
  area!: string;

  @IsOptional()
  @IsString()
  routeGroup?: string;
}

export class CreateSaleDto {
  @IsOptional()
  @IsString()
  customerId?: string;

  @IsOptional()
  @IsString()
  customerName?: string;

  @IsEnum(SaleMode)
  mode!: SaleMode;

  @IsEnum(PaymentMethod)
  paymentMethod!: PaymentMethod;

  @IsOptional()
  @IsDateString()
  dueDate?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  paidAmount?: number;

  @IsOptional()
  @IsString()
  accountId?: string;

  @IsOptional()
  @IsString()
  deliveryArea?: string;

  @IsOptional()
  @IsString()
  notes?: string;

  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => SaleItemDto)
  items!: SaleItemDto[];

  @IsOptional()
  @ValidateNested()
  @Type(() => DeliveryAssignmentDto)
  delivery?: DeliveryAssignmentDto;
}
