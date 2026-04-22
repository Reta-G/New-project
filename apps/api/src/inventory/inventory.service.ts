import { BadRequestException, Injectable } from '@nestjs/common';
import { StockMovementType, UnitOfMeasure } from '@prisma/client';
import { PrismaService } from '../common/prisma.service';
import { toBaseUnits } from '../common/unit.util';
import { CreateProductDto } from './dto/create-product.dto';
import { ReconcileStockDto } from './dto/reconcile-stock.dto';
import { UpdateProductPricesDto } from './dto/update-product-prices.dto';

@Injectable()
export class InventoryService {
  constructor(private readonly prisma: PrismaService) {}

  async listProducts() {
    return this.prisma.product.findMany({
      include: {
        category: true,
      },
      orderBy: { name: 'asc' },
    });
  }

  async listCategories() {
    return this.prisma.category.findMany({
      orderBy: { name: 'asc' },
    });
  }

  async createProduct(dto: CreateProductDto, userId: string) {
    const product = await this.prisma.product.create({
      data: dto,
    });

    await this.prisma.auditLog.create({
      data: {
        entityType: 'product',
        entityId: product.id,
        action: 'CREATE',
        userId,
        snapshot: {
          sku: dto.sku,
          name: dto.name,
          brand: dto.brand ?? null,
          categoryId: dto.categoryId,
          bottlesPerPack: dto.bottlesPerPack,
          bottlesPerCrate: dto.bottlesPerCrate,
          reorderLevelBase: dto.reorderLevelBase,
          costPrice: dto.costPrice,
          sellingPrice: dto.sellingPrice,
        },
      },
    });

    return product;
  }

  async updateProductPrices(id: string, dto: UpdateProductPricesDto, userId: string) {
    const product = await this.prisma.product.findUniqueOrThrow({
      where: { id },
    });

    const nextBottle = dto.sellingPriceBottle ?? product.sellingPriceBottle ?? undefined;
    const nextPack = dto.sellingPricePack ?? product.sellingPricePack ?? undefined;
    const nextCrate = dto.sellingPriceCrate ?? product.sellingPriceCrate ?? undefined;
    const fallbackPrice =
      dto.sellingPriceBottle ??
      dto.sellingPricePack ??
      dto.sellingPriceCrate ??
      Number(product.sellingPrice);

    const updated = await this.prisma.product.update({
      where: { id },
      data: {
        sellingPriceBottle: nextBottle,
        sellingPricePack: nextPack,
        sellingPriceCrate: nextCrate,
        sellingPrice: fallbackPrice,
      },
    });

    await this.prisma.auditLog.create({
      data: {
        entityType: 'product',
        entityId: id,
        action: 'UPDATE_PRICES',
        userId,
        snapshot: {
          sellingPriceBottle: nextBottle ?? null,
          sellingPricePack: nextPack ?? null,
          sellingPriceCrate: nextCrate ?? null,
        },
      },
    });

    return updated;
  }

  async listMovements() {
    return this.prisma.stockMovement.findMany({
      include: {
        product: {
          select: { name: true, sku: true },
        },
      },
      orderBy: { occurredAt: 'desc' },
      take: 100,
    });
  }

  async reconcileStock(dto: ReconcileStockDto, userId: string) {
    const product = await this.prisma.product.findUniqueOrThrow({
      where: { id: dto.productId },
    });

    const recordType = dto.recordType ?? 'COUNT';
    const selectedUnit = dto.unit ?? UnitOfMeasure.BOTTLE;
    const quantityFromUnit =
      dto.quantity !== undefined ? toBaseUnits(product, selectedUnit, dto.quantity) : undefined;
    const countedFromUnit =
      dto.countedQuantity !== undefined ? toBaseUnits(product, selectedUnit, dto.countedQuantity) : undefined;
    let nextStock = product.stockOnHandBase;
    let quantityBase = 0;
    let type: StockMovementType = StockMovementType.RECONCILIATION;
    let referenceType = 'INVENTORY_RECORD';

    if (recordType === 'COUNT') {
      const countedQuantityBase = dto.countedQuantityBase ?? countedFromUnit;
      if (countedQuantityBase === undefined) {
        throw new BadRequestException('Counted quantity is required for stock count');
      }

      quantityBase = countedQuantityBase - product.stockOnHandBase;
      type = quantityBase < 0 ? StockMovementType.RECONCILIATION : StockMovementType.ADJUSTMENT;
      nextStock = countedQuantityBase;
      referenceType = 'COUNT';
    } else {
      const entryQuantityBase = dto.quantityBase ?? quantityFromUnit;
      if (!entryQuantityBase) {
        throw new BadRequestException('Quantity is required for stock record');
      }

      quantityBase = entryQuantityBase;

      switch (recordType) {
        case 'GOOD':
          type = StockMovementType.ADJUSTMENT;
          nextStock = product.stockOnHandBase + entryQuantityBase;
          break;
        case 'DAMAGED':
          type = StockMovementType.DAMAGE;
          nextStock = product.stockOnHandBase - entryQuantityBase;
          quantityBase = -entryQuantityBase;
          break;
        case 'EMPTY':
          type = StockMovementType.RETURN;
          nextStock = product.stockOnHandBase;
          break;
        case 'UNSOLD':
          type = StockMovementType.RETURN;
          nextStock = product.stockOnHandBase + entryQuantityBase;
          break;
        case 'LOST':
          type = StockMovementType.THEFT;
          nextStock = product.stockOnHandBase - entryQuantityBase;
          quantityBase = -entryQuantityBase;
          break;
      }
    }

    if (nextStock < 0) {
      throw new BadRequestException(`Not enough stock for ${product.name}`);
    }

    const updatedProduct = await this.prisma.product.update({
      where: { id: dto.productId },
      data: { stockOnHandBase: nextStock },
    });

    await this.prisma.stockMovement.create({
      data: {
        productId: dto.productId,
        type,
        quantityBase,
        unit: selectedUnit,
        referenceType,
        referenceId: updatedProduct.id,
        notes: dto.notes ?? recordType,
        createdById: userId,
      },
    });

    await this.prisma.auditLog.create({
      data: {
        entityType: 'product',
        entityId: updatedProduct.id,
        action: 'RECONCILE',
        userId,
        snapshot: {
          before: product.stockOnHandBase,
          after: nextStock,
          recordType,
          unit: selectedUnit,
          quantity: dto.quantity ?? null,
          countedQuantityBase: dto.countedQuantityBase ?? null,
          countedQuantity: dto.countedQuantity ?? null,
          quantityBase,
          notes: dto.notes ?? null,
        },
      },
    });

    return {
      product: updatedProduct,
      variance: nextStock - product.stockOnHandBase,
    };
  }
}
