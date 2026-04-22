import { DeliveryStatus, ExpenseCategory, PaymentDirection, Role } from '@prisma/client';
import { Injectable } from '@nestjs/common';
import { PrismaService } from '../common/prisma.service';
import { businessDateRange } from '../common/date.util';
import { toNumber } from '../common/number.util';

@Injectable()
export class DashboardService {
  constructor(private readonly prisma: PrismaService) {}

  async getDashboard(date?: string, user?: { id: string; role: string }) {
    const { start, end } = businessDateRange(date);
    const isSalesUser = user?.role === Role.SALES;
    const salesWhere = {
      saleDate: { gte: start, lt: end },
      ...(isSalesUser ? { createdById: user.id } : {}),
    };
    const overdueWhere = {
      balanceDue: { gt: 0 },
      ...(isSalesUser ? { createdById: user.id } : {}),
    };

    const [sales, expenses, inboundPayments, outboundPayments, lowStock, overdueInvoices, pendingDeliveries, employees, salaryExpenses] = await Promise.all([
      this.prisma.sale.aggregate({
        _sum: { subtotal: true },
        where: salesWhere,
      }),
      this.prisma.expense.aggregate({
        _sum: { amount: true },
        where: isSalesUser ? { id: '__no-expense-for-sales__' } : { expenseDate: { gte: start, lt: end } },
      }),
      this.prisma.payment.aggregate({
        _sum: { amount: true },
        where: {
          direction: PaymentDirection.INBOUND,
          paymentDate: { gte: start, lt: end },
          ...(isSalesUser ? { recordedById: user.id } : {}),
        },
      }),
      this.prisma.payment.aggregate({
        _sum: { amount: true },
        where: {
          direction: PaymentDirection.OUTBOUND,
          paymentDate: { gte: start, lt: end },
          ...(isSalesUser ? { recordedById: user.id } : {}),
        },
      }),
      this.prisma.product.findMany({
        orderBy: { stockOnHandBase: 'asc' },
        take: 25,
      }),
      this.prisma.sale.findMany({
        where: overdueWhere,
        include: { customer: true },
        take: 10,
        orderBy: [{ dueDate: 'asc' }, { saleDate: 'asc' }],
      }),
      this.prisma.delivery.findMany({
        where: {
          status: { in: [DeliveryStatus.PENDING, DeliveryStatus.IN_TRANSIT] },
          ...(isSalesUser ? { sale: { createdById: user.id } } : {}),
        },
        include: {
          sale: { include: { customer: true } },
          vehicle: true,
        },
        take: 10,
      }),
      user?.role === Role.ADMIN
        ? this.prisma.employee.findMany({
            orderBy: { fullName: 'asc' },
          })
        : Promise.resolve([]),
      user?.role === Role.ADMIN
        ? this.prisma.expense.findMany({
            where: {
              category: ExpenseCategory.SALARY,
              employeeId: { not: null },
            },
            select: {
              employeeId: true,
              expenseDate: true,
              amount: true,
            },
            orderBy: { expenseDate: 'desc' },
          })
        : Promise.resolve([]),
    ]);

    const latestSalaryByEmployee = new Map<string, { expenseDate: Date; amount: number }>();
    for (const expense of salaryExpenses) {
      if (!expense.employeeId || latestSalaryByEmployee.has(expense.employeeId)) {
        continue;
      }

      latestSalaryByEmployee.set(expense.employeeId, {
        expenseDate: expense.expenseDate,
        amount: toNumber(expense.amount),
      });
    }

    const unpaidSalaryAlerts = user?.role === Role.ADMIN
      ? employees
          .map((employee) => {
            const latestSalary = latestSalaryByEmployee.get(employee.id);
            const salaryReferenceDate = latestSalary?.expenseDate ?? employee.hiredAt;
            const salaryStopDate =
              employee.status === 'FROZEN'
                ? employee.frozenAt ?? new Date()
                : employee.status === 'LEFT'
                  ? employee.leftAt ?? new Date()
                  : new Date();
            const elapsedDays = Math.max(
              0,
              Math.floor((salaryStopDate.getTime() - salaryReferenceDate.getTime()) / (1000 * 60 * 60 * 24)),
            );
            const unpaidSalaryMonths = Math.floor(elapsedDays / 30);
            const unpaidSalaryAmount = unpaidSalaryMonths * toNumber(employee.monthlySalary);

            return {
              employeeId: employee.id,
              employee: employee.fullName,
              position: employee.position,
              status: employee.status,
              unpaidSalaryAmount,
              unpaidSalaryMonths,
            };
          })
          .filter((employee) => employee.unpaidSalaryAmount > 0)
          .slice(0, 10)
      : [];

    return {
      todaySales: toNumber(sales._sum.subtotal),
      todayExpenses: toNumber(expenses._sum.amount),
      cashBalance: isSalesUser
        ? toNumber(inboundPayments._sum.amount)
        : toNumber(inboundPayments._sum.amount) - toNumber(outboundPayments._sum.amount),
      alerts: {
        lowStock: lowStock
          .filter((item) => item.stockOnHandBase <= item.reorderLevelBase)
          .slice(0, 10)
          .map((item) => ({
            productId: item.id,
            product: item.name,
            availableBaseUnits: item.stockOnHandBase,
            reorderLevel: item.reorderLevelBase,
          })),
        overdueInvoices: overdueInvoices.map((item) => ({
          saleId: item.id,
          invoiceNumber: item.invoiceNumber,
          customer: item.customer.name,
          balanceDue: toNumber(item.balanceDue),
        })),
        missingPrices: isSalesUser
          ? []
          : lowStock
              .filter((item) => !item.sellingPriceBottle && !item.sellingPricePack && !item.sellingPriceCrate)
              .slice(0, 10)
              .map((item) => ({
                productId: item.id,
                product: item.name,
              })),
        unpaidSalaries: unpaidSalaryAlerts,
      },
      pendingDeliveries: pendingDeliveries.map((item) => ({
        id: item.id,
        customer: item.sale.customer.name,
        area: item.area,
        status: item.status,
        vehicle: item.vehicle.plateNumber,
      })),
    };
  }
}
