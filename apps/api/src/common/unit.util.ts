import { Product, UnitOfMeasure } from '@prisma/client';

export function toBaseUnits(product: Pick<Product, 'bottlesPerPack' | 'bottlesPerCrate'>, unit: UnitOfMeasure, quantity: number) {
  if (unit === UnitOfMeasure.CRATE) {
    return quantity * product.bottlesPerCrate;
  }

  if (unit === UnitOfMeasure.PACK) {
    return quantity * product.bottlesPerPack;
  }

  return quantity;
}
