import { PaymentDirection } from '@prisma/client';
import { BadRequestException, Injectable } from '@nestjs/common';
import { PrismaService } from '../common/prisma.service';
import { businessDateRange, toBusinessDate } from '../common/date.util';
import { toNumber } from '../common/number.util';
import { UpdateClosingDto } from './dto/update-closing.dto';

@Injectable()
export class ClosingService {
  constructor(private readonly prisma: PrismaService) {}

  async ensureDayOpen(date?: string | Date) {
    const businessDate = toBusinessDate(date);

    const existing = await this.prisma.dailyClosing.findUnique({
      where: { businessDate },
    });

    if (existing) {
      throw new BadRequestException(`Business date ${businessDate.toISOString().slice(0, 10)} is already closed`);
    }
  }

  async closeDay(date: string | undefined, closedById: string, notes?: string) {
    const businessDate = toBusinessDate(date);
    await this.ensureDayOpen(businessDate);
    const { start, end } = businessDateRange(businessDate);

    const [sales, expenses, inbound, accounts, stock] = await Promise.all([
      this.prisma.sale.aggregate({
        _sum: { subtotal: true },
        where: { saleDate: { gte: start, lt: end } },
      }),
      this.prisma.expense.aggregate({
        _sum: { amount: true },
        where: { expenseDate: { gte: start, lt: end } },
      }),
      this.prisma.payment.aggregate({
        _sum: { amount: true },
        where: {
          direction: PaymentDirection.INBOUND,
          paymentDate: { gte: start, lt: end },
        },
      }),
      this.prisma.account.findMany(),
      this.prisma.product.findMany({
        select: {
          stockOnHandBase: true,
          costPrice: true,
        },
      }),
    ]);

    return this.prisma.dailyClosing.create({
      data: {
        businessDate,
        totalSales: toNumber(sales._sum.subtotal),
        totalExpenses: toNumber(expenses._sum.amount),
        paymentsReceived: toNumber(inbound._sum.amount),
        cashBalance: accounts.reduce((sum, account) => sum + toNumber(account.currentBalance), 0),
        stockValue: stock.reduce(
          (sum, item) => sum + item.stockOnHandBase * toNumber(item.costPrice),
          0,
        ),
        notes,
        closedById,
      },
    });
  }

  async listClosings() {
    return this.prisma.dailyClosing.findMany({
      include: {
        closedBy: {
          select: {
            id: true,
            fullName: true,
            role: true,
          },
        },
      },
      orderBy: { businessDate: 'desc' },
      take: 30,
    });
  }

  async updateClosing(id: string, dto: UpdateClosingDto, userId: string) {
    const closing = await this.prisma.dailyClosing.findUniqueOrThrow({
      where: { id },
    });

    const updated = await this.prisma.dailyClosing.update({
      where: { id },
      data: {
        totalSales: dto.totalSales ?? toNumber(closing.totalSales),
        totalExpenses: dto.totalExpenses ?? toNumber(closing.totalExpenses),
        paymentsReceived: dto.paymentsReceived ?? toNumber(closing.paymentsReceived),
        cashBalance: dto.cashBalance ?? toNumber(closing.cashBalance),
        stockValue: dto.stockValue ?? toNumber(closing.stockValue),
        notes: dto.notes ?? closing.notes,
      },
    });

    await this.prisma.auditLog.create({
      data: {
        entityType: 'daily-closing',
        entityId: id,
        action: 'EDIT',
        userId,
        snapshot: {
          editReason: dto.editReason,
          totalSales: dto.totalSales ?? toNumber(closing.totalSales),
          totalExpenses: dto.totalExpenses ?? toNumber(closing.totalExpenses),
          paymentsReceived: dto.paymentsReceived ?? toNumber(closing.paymentsReceived),
          cashBalance: dto.cashBalance ?? toNumber(closing.cashBalance),
          stockValue: dto.stockValue ?? toNumber(closing.stockValue),
          notes: dto.notes ?? closing.notes ?? null,
        },
      },
    });

    return updated;
  }
}
