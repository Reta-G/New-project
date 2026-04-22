import { BadRequestException, Injectable } from '@nestjs/common';
import { AccountType, PaymentDirection, PaymentMethod, Prisma, PurchaseStatus, SaleStatus } from '@prisma/client';
import { PrismaService } from '../common/prisma.service';
import { businessDateRange } from '../common/date.util';
import { toNumber } from '../common/number.util';
import { RecordPaymentDto } from './dto/record-payment.dto';

@Injectable()
export class AccountingService {
  constructor(private readonly prisma: PrismaService) {}

  async resolveAccountId(
    tx: Prisma.TransactionClient,
    method: PaymentMethod = PaymentMethod.CASH,
  ) {
    if (method === PaymentMethod.CREDIT) {
      throw new BadRequestException('Credit cannot be used for direct money entry');
    }

    const preferredType =
      method === PaymentMethod.BANK
        ? AccountType.BANK
        : method === PaymentMethod.MOBILE_MONEY
          ? AccountType.MOBILE_MONEY
          : AccountType.CASH;

    const preferredAccount = await tx.account.findFirst({
      where: { type: preferredType },
      orderBy: { createdAt: 'asc' },
    });

    if (preferredAccount) {
      return preferredAccount.id;
    }

    const fallbackAccount = await tx.account.findFirst({
      orderBy: { createdAt: 'asc' },
    });

    if (!fallbackAccount) {
      throw new BadRequestException('Set up at least one money source before recording payments');
    }

    return fallbackAccount.id;
  }

  async listAccounts() {
    return this.prisma.account.findMany({
      orderBy: { name: 'asc' },
    });
  }

  async createAccount(data: { name: string; type: AccountType; openingBalance?: number }) {
    const openingBalance = data.openingBalance ?? 0;

    return this.prisma.account.create({
      data: {
        name: data.name,
        type: data.type,
        currency: 'ETB',
        openingBalance,
        currentBalance: openingBalance,
      },
    });
  }

  async adjustAccountBalance(
    tx: Prisma.TransactionClient,
    accountId: string,
    direction: PaymentDirection,
    amount: number,
  ) {
    const delta = direction === PaymentDirection.INBOUND ? amount : -amount;

    return tx.account.update({
      where: { id: accountId },
      data: {
        currentBalance: {
          increment: delta,
        },
      },
    });
  }

  async getSummary(date?: string) {
    const { start, end } = businessDateRange(date);

    const [sales, expenses, inbound, outbound, accounts] = await Promise.all([
      this.prisma.sale.aggregate({
        _sum: { subtotal: true, paidAmount: true, balanceDue: true },
        where: {
          saleDate: {
            gte: start,
            lt: end,
          },
        },
      }),
      this.prisma.expense.aggregate({
        _sum: { amount: true },
        where: {
          expenseDate: {
            gte: start,
            lt: end,
          },
        },
      }),
      this.prisma.payment.aggregate({
        _sum: { amount: true },
        where: {
          direction: PaymentDirection.INBOUND,
          paymentDate: {
            gte: start,
            lt: end,
          },
        },
      }),
      this.prisma.payment.aggregate({
        _sum: { amount: true },
        where: {
          direction: PaymentDirection.OUTBOUND,
          paymentDate: {
            gte: start,
            lt: end,
          },
        },
      }),
      this.prisma.account.findMany({
        orderBy: { name: 'asc' },
      }),
    ]);

    return {
      date: start,
      sales: toNumber(sales._sum.subtotal),
      expenses: toNumber(expenses._sum.amount),
      inbound: toNumber(inbound._sum.amount),
      outbound: toNumber(outbound._sum.amount),
      netDailyBalance: toNumber(inbound._sum.amount) - toNumber(outbound._sum.amount),
      cashOnHand: accounts.reduce((sum, account) => sum + toNumber(account.currentBalance), 0),
      accounts,
      currency: 'ETB',
    };
  }

  async listPayments() {
    return this.prisma.payment.findMany({
      include: {
        account: true,
        sale: {
          select: {
            id: true,
            invoiceNumber: true,
          },
        },
        purchase: {
          select: {
            id: true,
            grnNumber: true,
          },
        },
      },
      orderBy: { paymentDate: 'desc' },
      take: 100,
    });
  }

  async recordPayment(dto: RecordPaymentDto, userId: string) {
    const relationCount = [dto.saleId, dto.purchaseId].filter(Boolean).length;
    if (relationCount > 1) {
      throw new BadRequestException('A payment can be linked to only one sale or purchase at a time');
    }

    return this.prisma.$transaction(async (tx) => {
      const accountId = dto.accountId ?? (await this.resolveAccountId(tx, dto.method));

      const payment = await tx.payment.create({
        data: {
          accountId,
          direction: dto.direction,
          method: dto.method ?? PaymentMethod.CASH,
          amount: dto.amount,
          saleId: dto.saleId,
          purchaseId: dto.purchaseId,
          reference: dto.reference,
          notes: dto.notes,
          recordedById: userId,
        },
      });

      await this.adjustAccountBalance(tx, accountId, dto.direction, dto.amount);

      if (dto.saleId) {
        const sale = await tx.sale.findUniqueOrThrow({ where: { id: dto.saleId } });
        const nextPaidAmount = toNumber(sale.paidAmount) + dto.amount;
        const nextBalance = Math.max(toNumber(sale.subtotal) - nextPaidAmount, 0);

        await tx.sale.update({
          where: { id: dto.saleId },
          data: {
            paidAmount: nextPaidAmount,
            balanceDue: nextBalance,
            status: nextBalance <= 0 ? SaleStatus.PAID : SaleStatus.PARTIALLY_PAID,
          },
        });
      }

      if (dto.purchaseId) {
        const purchase = await tx.purchase.findUniqueOrThrow({ where: { id: dto.purchaseId } });
        const nextPaidAmount = toNumber(purchase.paidAmount) + dto.amount;
        const nextBalance = Math.max(toNumber(purchase.subtotal) - nextPaidAmount, 0);

        await tx.purchase.update({
          where: { id: dto.purchaseId },
          data: {
            paidAmount: nextPaidAmount,
            balanceDue: nextBalance,
            status: nextBalance <= 0 ? PurchaseStatus.PAID : PurchaseStatus.PARTIALLY_PAID,
          },
        });
      }

      await tx.auditLog.create({
        data: {
          entityType: 'payment',
          entityId: payment.id,
          action: 'CREATE',
          userId,
          snapshot: {
            direction: dto.direction,
            method: dto.method,
            amount: dto.amount,
            accountId,
            saleId: dto.saleId ?? null,
            purchaseId: dto.purchaseId ?? null,
            reference: dto.reference ?? null,
            notes: dto.notes ?? null,
          },
        },
      });

      return payment;
    });
  }

  async getReceivablesAging() {
    const sales = await this.prisma.sale.findMany({
      where: {
        balanceDue: { gt: 0 },
      },
      include: {
        customer: true,
      },
      orderBy: { saleDate: 'asc' },
    });

    return sales.map((sale) => {
      const referenceDate = sale.dueDate ?? sale.saleDate;
      const ageDays = Math.floor((Date.now() - referenceDate.getTime()) / 86_400_000);

      return {
        saleId: sale.id,
        invoiceNumber: sale.invoiceNumber,
        customer: sale.customer.name,
        balanceDue: toNumber(sale.balanceDue),
        ageDays,
        bucket: this.bucketAge(ageDays),
      };
    });
  }

  async getPayablesAging() {
    const purchases = await this.prisma.purchase.findMany({
      where: {
        balanceDue: { gt: 0 },
      },
      include: {
        supplier: true,
      },
      orderBy: { purchaseDate: 'asc' },
    });

    return purchases.map((purchase) => {
      const referenceDate = purchase.dueDate ?? purchase.purchaseDate;
      const ageDays = Math.floor((Date.now() - referenceDate.getTime()) / 86_400_000);

      return {
        purchaseId: purchase.id,
        grnNumber: purchase.grnNumber,
        supplier: purchase.supplier.name,
        balanceDue: toNumber(purchase.balanceDue),
        ageDays,
        bucket: this.bucketAge(ageDays),
      };
    });
  }

  private bucketAge(ageDays: number) {
    if (ageDays <= 0) return 'Current';
    if (ageDays <= 30) return '1-30 days';
    if (ageDays <= 60) return '31-60 days';
    if (ageDays <= 90) return '61-90 days';
    return '90+ days';
  }
}
