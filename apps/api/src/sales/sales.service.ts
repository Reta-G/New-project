import { BadRequestException, Injectable } from '@nestjs/common';
import { ClientType, PaymentDirection, PaymentMethod, Role, SaleStatus, StockMovementType } from '@prisma/client';
import { AccountingService } from '../accounting/accounting.service';
import { ClosingService } from '../closing/closing.service';
import { formatSequence } from '../common/date.util';
import { toNumber } from '../common/number.util';
import { PrismaService } from '../common/prisma.service';
import { toBaseUnits } from '../common/unit.util';
import { CollectSalePaymentDto } from './dto/collect-sale-payment.dto';
import { CreateSaleDto } from './dto/create-sale.dto';

@Injectable()
export class SalesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly accountingService: AccountingService,
    private readonly closingService: ClosingService,
  ) {}

  async listCustomers() {
    return this.prisma.customer.findMany({
      orderBy: [{ frequentOrder: 'desc' }, { name: 'asc' }],
    });
  }

  async createCustomer(data: {
    name: string;
    clientType: ClientType;
    phone?: string;
    routeArea?: string;
    creditLimit?: number;
  }) {
    return this.prisma.customer.create({
      data,
    });
  }

  async listSales(user?: { id: string; role: Role }) {
    return this.prisma.sale.findMany({
      where: user?.role === Role.SALES ? { createdById: user.id } : undefined,
      include: {
        customer: true,
        items: {
          include: { product: true },
        },
        delivery: true,
      },
      orderBy: { saleDate: 'desc' },
    });
  }

  async receivables(user?: { id: string; role: Role }) {
    return this.prisma.sale.findMany({
      where: {
        balanceDue: { gt: 0 },
        ...(user?.role === Role.SALES ? { createdById: user.id } : {}),
      },
      include: {
        customer: true,
        items: {
          include: {
            product: {
              select: {
                id: true,
                name: true,
              },
            },
          },
        },
      },
      orderBy: { dueDate: 'asc' },
    });
  }

  async createSale(dto: CreateSaleDto, userId: string) {
    await this.closingService.ensureDayOpen();

    const paidAmount = dto.paidAmount ?? 0;
    if (!dto.customerId && !dto.customerName?.trim()) {
      throw new BadRequestException('Customer name is required');
    }

    if (paidAmount > 0 && dto.paymentMethod === PaymentMethod.CREDIT) {
      throw new BadRequestException('Choose cash, bank, or Telebirr when money is paid now');
    }

    return this.prisma.$transaction(async (tx) => {
      let customer =
        dto.customerId
          ? await tx.customer.findUnique({
              where: { id: dto.customerId },
            })
          : await tx.customer.findFirst({
              where: {
                name: {
                  equals: dto.customerName!.trim(),
                  mode: 'insensitive',
                },
              },
            });

      if (!customer && dto.customerName?.trim()) {
        customer = await tx.customer.create({
          data: {
            name: dto.customerName.trim(),
            clientType: ClientType.RETAIL_SHOP,
            routeArea: dto.deliveryArea ?? dto.delivery?.area,
          },
        });
      }

      if (!customer) {
        throw new BadRequestException('Customer not found');
      }

      const accountId =
        paidAmount > 0
          ? dto.accountId ?? (await this.accountingService.resolveAccountId(tx, dto.paymentMethod))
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
        if (product.stockOnHandBase < baseQuantity) {
          throw new BadRequestException(`Insufficient stock for ${product.name}`);
        }

        return {
          ...item,
          baseQuantity,
          lineTotal: item.quantity * item.unitPrice,
        };
      });

      const subtotal = items.reduce((sum, item) => sum + item.lineTotal, 0);
      if (paidAmount > subtotal) {
        throw new BadRequestException('Paid amount cannot exceed sale subtotal');
      }

      const balanceDue = subtotal - paidAmount;
      const status =
        balanceDue <= 0
          ? SaleStatus.PAID
          : paidAmount > 0
            ? SaleStatus.PARTIALLY_PAID
            : SaleStatus.CONFIRMED;

      const sale = await tx.sale.create({
        data: {
          invoiceNumber: formatSequence('SAL'),
          customerId: customer.id,
          mode: dto.mode,
          paymentMethod: dto.paymentMethod,
          dueDate: dto.dueDate ? new Date(dto.dueDate) : undefined,
          subtotal,
          paidAmount,
          balanceDue,
          deliveryArea: dto.deliveryArea ?? dto.delivery?.area,
          notes: dto.notes,
          createdById: userId,
          accountId,
          status,
          items: {
            create: items.map((item) => ({
              productId: item.productId,
              unit: item.unit,
              quantity: item.quantity,
              baseQuantity: item.baseQuantity,
              unitPrice: item.unitPrice,
              lineTotal: item.lineTotal,
            })),
          },
        },
      });

      for (const item of items) {
        await tx.product.update({
          where: { id: item.productId },
          data: {
            stockOnHandBase: {
              decrement: item.baseQuantity,
            },
          },
        });

        await tx.stockMovement.create({
          data: {
            productId: item.productId,
            type: StockMovementType.SALE,
            quantityBase: -item.baseQuantity,
            unit: item.unit,
            referenceType: 'SALE',
            referenceId: sale.id,
            notes: sale.invoiceNumber,
            createdById: userId,
          },
        });
      }

      await tx.customer.update({
        where: { id: customer.id },
        data: {
          frequentOrder: {
            increment: items.reduce((sum, item) => sum + item.quantity, 0),
          },
          routeArea: customer.routeArea ?? dto.deliveryArea ?? dto.delivery?.area,
        },
      });

      if (paidAmount > 0 && accountId) {
        await tx.payment.create({
          data: {
            accountId,
            saleId: sale.id,
            amount: paidAmount,
            direction: PaymentDirection.INBOUND,
            method: dto.paymentMethod,
            recordedById: userId,
            notes: `Payment for ${sale.invoiceNumber}`,
          },
        });

        await this.accountingService.adjustAccountBalance(
          tx,
          accountId,
          PaymentDirection.INBOUND,
          paidAmount,
        );
      }

      if (dto.delivery) {
        await tx.delivery.create({
          data: {
            saleId: sale.id,
            vehicleId: dto.delivery.vehicleId,
            driverId: dto.delivery.driverId,
            scheduledDate: new Date(dto.delivery.scheduledDate),
            area: dto.delivery.area,
            routeGroup: dto.delivery.routeGroup,
          },
        });
      }

      await tx.auditLog.create({
        data: {
          entityType: 'sale',
          entityId: sale.id,
          action: 'CREATE',
          userId,
          snapshot: {
            customerId: customer.id,
            customerName: customer.name,
            subtotal,
            paidAmount,
            balanceDue,
            paymentMethod: dto.paymentMethod,
            deliveryAssigned: Boolean(dto.delivery),
          },
        },
      });

      return {
        ...sale,
        subtotal: toNumber(sale.subtotal),
        paidAmount: toNumber(sale.paidAmount),
        balanceDue: toNumber(sale.balanceDue),
      };
    });
  }

  async collectPayment(saleId: string, dto: CollectSalePaymentDto, userId: string) {
    await this.closingService.ensureDayOpen();

    return this.prisma.$transaction(async (tx) => {
      const sale = await tx.sale.findUniqueOrThrow({
        where: { id: saleId },
      });

      const balanceDue = toNumber(sale.balanceDue);
      if (balanceDue <= 0) {
        throw new BadRequestException('This customer balance is already fully paid');
      }

      if (dto.amount > balanceDue) {
        throw new BadRequestException('Collected amount cannot be more than the balance due');
      }

      if (dto.method === PaymentMethod.CREDIT) {
        throw new BadRequestException('Credit cannot be used when collecting money');
      }

      const accountId = await this.accountingService.resolveAccountId(tx, dto.method);
      const nextPaidAmount = toNumber(sale.paidAmount) + dto.amount;
      const nextBalance = Math.max(toNumber(sale.subtotal) - nextPaidAmount, 0);

      const payment = await tx.payment.create({
        data: {
          accountId,
          saleId,
          amount: dto.amount,
          direction: PaymentDirection.INBOUND,
          method: dto.method,
          reference: dto.reference,
          notes: dto.notes ?? `Collection for ${sale.invoiceNumber}`,
          recordedById: userId,
        },
      });

      await this.accountingService.adjustAccountBalance(
        tx,
        accountId,
        PaymentDirection.INBOUND,
        dto.amount,
      );

      const updatedSale = await tx.sale.update({
        where: { id: saleId },
        data: {
          paidAmount: nextPaidAmount,
          balanceDue: nextBalance,
          status: nextBalance <= 0 ? SaleStatus.PAID : SaleStatus.PARTIALLY_PAID,
        },
      });

      await tx.auditLog.create({
        data: {
          entityType: 'sale',
          entityId: saleId,
          action: 'COLLECT_PAYMENT',
          userId,
          snapshot: {
            amount: dto.amount,
            method: dto.method,
            reference: dto.reference ?? null,
            notes: dto.notes ?? null,
            previousBalance: balanceDue,
            nextBalance,
            paymentId: payment.id,
          },
        },
      });

      return {
        id: updatedSale.id,
        invoiceNumber: updatedSale.invoiceNumber,
        paidAmount: toNumber(updatedSale.paidAmount),
        balanceDue: toNumber(updatedSale.balanceDue),
        status: updatedSale.status,
      };
    });
  }
}
