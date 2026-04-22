import { BadRequestException, Injectable } from '@nestjs/common';
import { ExpenseCategory, PaymentDirection, PaymentMethod } from '@prisma/client';
import { AccountingService } from '../accounting/accounting.service';
import { ClosingService } from '../closing/closing.service';
import { toNumber } from '../common/number.util';
import { PrismaService } from '../common/prisma.service';
import { CreateExpenseDto } from './dto/create-expense.dto';
import { UpdateExpenseDto } from './dto/update-expense.dto';

@Injectable()
export class ExpensesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly accountingService: AccountingService,
    private readonly closingService: ClosingService,
  ) {}

  async listExpenses() {
    return this.prisma.expense.findMany({
      include: {
        account: true,
        vehicle: true,
        employee: true,
        createdBy: {
          select: {
            fullName: true,
            role: true,
          },
        },
      },
      orderBy: { expenseDate: 'desc' },
    });
  }

  async createExpense(dto: CreateExpenseDto, userId: string) {
    await this.closingService.ensureDayOpen();

    return this.prisma.$transaction(async (tx) => {
      if (dto.category === ExpenseCategory.SALARY && !dto.employeeId) {
        throw new BadRequestException('Choose the employee before saving salary.');
      }

      const employee = dto.employeeId
        ? await tx.employee.findUniqueOrThrow({ where: { id: dto.employeeId } })
        : null;
      const accountId =
        dto.accountId ?? (await this.accountingService.resolveAccountId(tx, dto.paymentMethod ?? PaymentMethod.CASH));

      const expense = await tx.expense.create({
        data: {
          category: dto.category,
          description: dto.description,
          amount: dto.amount,
          accountId,
          vehicleId: dto.vehicleId,
          employeeId: dto.employeeId,
          paidTo: employee?.fullName ?? dto.paidTo,
          notes: dto.notes,
          createdById: userId,
        },
      });

      await tx.payment.create({
        data: {
          accountId,
          expenseId: expense.id,
          amount: dto.amount,
          direction: PaymentDirection.OUTBOUND,
          method: dto.paymentMethod ?? PaymentMethod.CASH,
          recordedById: userId,
          notes: dto.description,
        },
      });

      await this.accountingService.adjustAccountBalance(
        tx,
        accountId,
        PaymentDirection.OUTBOUND,
        dto.amount,
      );

      await tx.auditLog.create({
        data: {
          entityType: 'expense',
          entityId: expense.id,
          action: 'CREATE',
          userId,
          snapshot: {
            category: dto.category,
            description: dto.description,
            amount: dto.amount,
            accountId,
            vehicleId: dto.vehicleId ?? null,
            employeeId: dto.employeeId ?? null,
            paidTo: employee?.fullName ?? dto.paidTo ?? null,
            notes: dto.notes ?? null,
            paymentMethod: dto.paymentMethod ?? null,
          },
        },
      });

      return expense;
    });
  }

  async updateExpense(id: string, dto: UpdateExpenseDto, userId: string) {
    await this.closingService.ensureDayOpen();

    return this.prisma.$transaction(async (tx) => {
      const expense = await tx.expense.findUniqueOrThrow({
        where: { id },
      });
      const payment = await tx.payment.findFirst({
        where: { expenseId: id },
      });
      const employee = dto.employeeId
        ? await tx.employee.findUniqueOrThrow({ where: { id: dto.employeeId } })
        : null;

      const nextAmount = dto.amount ?? toNumber(expense.amount);
      const nextAccountId = dto.accountId ?? expense.accountId;

      if (payment) {
        await this.accountingService.adjustAccountBalance(
          tx,
          payment.accountId,
          PaymentDirection.INBOUND,
          toNumber(payment.amount),
        );
      }

      await this.accountingService.adjustAccountBalance(
        tx,
        nextAccountId,
        PaymentDirection.OUTBOUND,
        nextAmount,
      );

      const updatedExpense = await tx.expense.update({
        where: { id },
        data: {
          category: dto.category ?? expense.category,
          description: dto.description ?? expense.description,
          amount: nextAmount,
          accountId: nextAccountId,
          vehicleId: dto.vehicleId ?? expense.vehicleId,
          employeeId: dto.employeeId ?? expense.employeeId,
          paidTo: employee?.fullName ?? dto.paidTo ?? expense.paidTo,
          notes: dto.notes ?? expense.notes,
        },
      });

      if (payment) {
        await tx.payment.update({
          where: { id: payment.id },
          data: {
            amount: nextAmount,
            accountId: nextAccountId,
            method: dto.paymentMethod ?? payment.method,
            notes: dto.description ?? expense.description,
          },
        });
      }

      await tx.auditLog.create({
        data: {
          entityType: 'expense',
          entityId: id,
          action: 'EDIT',
          userId,
          snapshot: {
            editReason: dto.editReason,
            category: dto.category ?? expense.category,
            description: dto.description ?? expense.description,
            amount: nextAmount,
            accountId: nextAccountId,
            vehicleId: dto.vehicleId ?? expense.vehicleId ?? null,
            employeeId: dto.employeeId ?? expense.employeeId ?? null,
            paidTo: employee?.fullName ?? dto.paidTo ?? expense.paidTo ?? null,
            notes: dto.notes ?? expense.notes ?? null,
          },
        },
      });

      return updatedExpense;
    });
  }
}
