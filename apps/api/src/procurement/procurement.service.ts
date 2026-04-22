import { BadRequestException, Injectable } from '@nestjs/common';
import {
  PaymentDirection,
  PaymentMethod,
  PurchaseStatus,
  StockMovementType,
} from '@prisma/client';
import { AccountingService } from '../accounting/accounting.service';
import { ClosingService } from '../closing/closing.service';
import { formatSequence } from '../common/date.util';
import { PrismaService } from '../common/prisma.service';
import { toNumber } from '../common/number.util';
import { toBaseUnits } from '../common/unit.util';
import { CreatePurchaseDto } from './dto/create-purchase.dto';
import { UpdatePurchaseDto } from './dto/update-purchase.dto';

@Injectable()
export class ProcurementService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly accountingService: AccountingService,
    private readonly closingService: ClosingService,
  ) {}

  async listSuppliers() {
    return this.prisma.supplier.findMany({
      orderBy: { name: 'asc' },
    });
  }

  async createSupplier(data: { name: string; contactPerson?: string; phone?: string; address?: string }) {
    return this.prisma.supplier.create({
      data,
    });
  }

  async listPurchases() {
    return this.prisma.purchase.findMany({
      include: {
        supplier: true,
        items: {
          include: { product: true },
        },
      },
      orderBy: { purchaseDate: 'desc' },
    });
  }

  async updatePurchase(id: string, dto: UpdatePurchaseDto, userId: string) {
    await this.closingService.ensureDayOpen();

    return this.prisma.$transaction(async (tx) => {
      const purchase = await tx.purchase.findUniqueOrThrow({
        where: { id },
      });

      let nextPaidAmount = toNumber(purchase.paidAmount);
      let nextBalance = toNumber(purchase.balanceDue);
      let correctionAccountId: string | null = null;

      if ((dto.additionalPayment ?? 0) > 0) {
        correctionAccountId =
          dto.accountId ?? (await this.accountingService.resolveAccountId(tx, dto.paymentMethod ?? PaymentMethod.CASH));

        nextPaidAmount += dto.additionalPayment ?? 0;
        nextBalance = Math.max(toNumber(purchase.subtotal) - nextPaidAmount, 0);

        await tx.payment.create({
          data: {
            accountId: correctionAccountId,
            purchaseId: id,
            amount: dto.additionalPayment ?? 0,
            direction: PaymentDirection.OUTBOUND,
            method: dto.paymentMethod ?? PaymentMethod.CASH,
            recordedById: userId,
            notes: `Purchase correction: ${dto.editReason}`,
          },
        });

        await this.accountingService.adjustAccountBalance(
          tx,
          correctionAccountId,
          PaymentDirection.OUTBOUND,
          dto.additionalPayment ?? 0,
        );
      }

      const updated = await tx.purchase.update({
        where: { id },
        data: {
          invoiceNumber: dto.invoiceNumber ?? purchase.invoiceNumber,
          dueDate: dto.dueDate ? new Date(dto.dueDate) : purchase.dueDate,
          notes: dto.notes ?? purchase.notes,
          paidAmount: nextPaidAmount,
          balanceDue: nextBalance,
          status:
            nextBalance <= 0
              ? PurchaseStatus.PAID
              : nextPaidAmount > 0
                ? PurchaseStatus.PARTIALLY_PAID
                : purchase.status,
        },
      });

      await tx.auditLog.create({
        data: {
          entityType: 'purchase',
          entityId: id,
          action: 'EDIT',
          userId,
          snapshot: {
            editReason: dto.editReason,
            invoiceNumber: dto.invoiceNumber ?? purchase.invoiceNumber,
            dueDate: dto.dueDate ?? purchase.dueDate?.toISOString() ?? null,
            notes: dto.notes ?? purchase.notes ?? null,
            additionalPayment: dto.additionalPayment ?? 0,
            accountId: correctionAccountId,
          },
        },
      });

      return updated;
    });
  }

  async createPurchase(dto: CreatePurchaseDto, userId: string) {
    await this.closingService.ensureDayOpen();

    const paidAmount = dto.paidAmount ?? 0;

    return this.prisma.$transaction(async (tx) => {
      const accountId =
        paidAmount > 0
          ? dto.accountId ?? (await this.accountingService.resolveAccountId(tx, dto.paymentMethod ?? PaymentMethod.CASH))
          : undefined;

      const products = await tx.product.findMany({
        where: {
          id: { in: dto.items.map((item) => item.productId) },
        },
      });

      const productMap = new Map(products.map((product) => [product.id, product]));
      const items = dto.items.map((item) => {
        const product = productMap.get(item.productId);
        if (!product) {
          throw new BadRequestException(`Product ${item.productId} not found`);
        }

        const baseQuantity = toBaseUnits(product, item.unit, item.quantity);
        const lineTotal = item.quantity * item.unitCost;

        return {
          ...item,
          baseQuantity,
          lineTotal,
        };
      });

      const subtotal = items.reduce((sum, item) => sum + item.lineTotal, 0);
      if (paidAmount > subtotal) {
        throw new BadRequestException('Paid amount cannot exceed purchase subtotal');
      }

      const balanceDue = subtotal - paidAmount;
      const status =
        balanceDue <= 0
          ? PurchaseStatus.PAID
          : paidAmount > 0
            ? PurchaseStatus.PARTIALLY_PAID
            : PurchaseStatus.RECEIVED;

      const purchase = await tx.purchase.create({
        data: {
          grnNumber: formatSequence('GRN'),
          supplierId: dto.supplierId,
          invoiceNumber: dto.invoiceNumber,
          dueDate: dto.dueDate ? new Date(dto.dueDate) : undefined,
          status,
          subtotal,
          paidAmount,
          balanceDue,
          accountId,
          notes: dto.notes,
          createdById: userId,
          items: {
            create: items.map((item) => ({
              productId: item.productId,
              unit: item.unit,
              quantity: item.quantity,
              baseQuantity: item.baseQuantity,
              unitCost: item.unitCost,
              lineTotal: item.lineTotal,
            })),
          },
        },
        include: {
          items: true,
        },
      });

      for (const item of items) {
        await tx.product.update({
          where: { id: item.productId },
          data: {
            stockOnHandBase: {
              increment: item.baseQuantity,
            },
          },
        });

        await tx.stockMovement.create({
          data: {
            productId: item.productId,
            type: StockMovementType.PURCHASE,
            quantityBase: item.baseQuantity,
            unit: item.unit,
            referenceType: 'PURCHASE',
            referenceId: purchase.id,
            notes: purchase.grnNumber,
            createdById: userId,
          },
        });
      }

      if (paidAmount > 0 && accountId) {
        await tx.payment.create({
          data: {
            accountId,
            purchaseId: purchase.id,
            amount: paidAmount,
            direction: PaymentDirection.OUTBOUND,
            method: dto.paymentMethod ?? PaymentMethod.CASH,
            recordedById: userId,
            notes: `Payment for ${purchase.grnNumber}`,
          },
        });

        await this.accountingService.adjustAccountBalance(
          tx,
          accountId,
          PaymentDirection.OUTBOUND,
          paidAmount,
        );
      }

      await tx.auditLog.create({
        data: {
          entityType: 'purchase',
          entityId: purchase.id,
          action: 'CREATE',
          userId,
          snapshot: {
            supplierId: dto.supplierId,
            subtotal,
            paidAmount,
            balanceDue,
            itemCount: items.length,
          },
        },
      });

      return {
        ...purchase,
        subtotal: toNumber(purchase.subtotal),
        paidAmount: toNumber(purchase.paidAmount),
        balanceDue: toNumber(purchase.balanceDue),
      };
    });
  }
}
