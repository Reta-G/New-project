import { BadRequestException, Injectable } from '@nestjs/common';
import { Role } from '@prisma/client';
import { PDFDocument, PDFFont, StandardFonts, rgb } from 'pdf-lib';
import { PrismaService } from '../common/prisma.service';
import { businessDateRange, toBusinessDate } from '../common/date.util';
import { toNumber } from '../common/number.util';

export type ReportRange = 'today' | 'month' | 'quarter' | 'year' | 'all';

@Injectable()
export class ReportingService {
  constructor(private readonly prisma: PrismaService) {}

  private createPdfWriter(pdf: PDFDocument, title: string, subtitle: string) {
    const pageSize: [number, number] = [595.28, 841.89];
    let page = pdf.addPage(pageSize);
    let y = 790;
    let fontRef: PDFFont | null = null;
    let boldRef: PDFFont | null = null;
    const setFonts = (font: PDFFont, bold: PDFFont) => {
      fontRef = font;
      boldRef = bold;
    };
    const ensurePage = (heightNeeded = 18) => {
      if (y >= 70 + heightNeeded) {
        return;
      }

      page = pdf.addPage(pageSize);
      y = 790;
      drawHeader();
    };
    const drawHeader = () => {
      if (!fontRef || !boldRef) {
        return;
      }

      page.drawText('Zelalem Beer and Beverage Distribution', {
        x: 50,
        y,
        size: 20,
        font: boldRef,
        color: rgb(0.12, 0.2, 0.32),
      });
      y -= 26;
      page.drawText(title, {
        x: 50,
        y,
        size: 13,
        font: boldRef,
        color: rgb(0.2, 0.2, 0.2),
      });
      y -= 18;
      page.drawText(subtitle, {
        x: 50,
        y,
        size: 11,
        font: fontRef,
        color: rgb(0.35, 0.35, 0.35),
      });
      y -= 30;
    };
    const section = (label: string) => {
      ensurePage(28);
      page.drawText(label, { x: 50, y, size: 13, font: boldRef! });
      y -= 20;
    };
    const line = (text: string, options?: { bold?: boolean; size?: number; color?: [number, number, number] }) => {
      ensurePage((options?.size ?? 10) + 8);
      page.drawText(text, {
        x: 50,
        y,
        size: options?.size ?? 10,
        font: options?.bold ? boldRef! : fontRef!,
        color: options?.color ? rgb(...options.color) : rgb(0.18, 0.18, 0.18),
      });
      y -= (options?.size ?? 10) + 6;
    };
    const gap = (amount = 10) => {
      ensurePage(amount);
      y -= amount;
    };

    return { setFonts, drawHeader, section, line, gap };
  }

  async getPeriodSummaries(date?: string, user?: { id: string; role: string }) {
    const ranges: ReportRange[] = ['today', 'month', 'quarter', 'year', 'all'];
    return Promise.all(ranges.map((range) => this.getPeriodReport(range, date, user)));
  }

  async getPeriodReport(range: ReportRange, date?: string, user?: { id: string; role: string }) {
    const { start, end, label } = await this.buildRange(range, date, user);
    const isSalesUser = user?.role === Role.SALES;

    const salesWhere = {
      ...(start && end ? { saleDate: { gte: start, lt: end } } : {}),
      ...(isSalesUser ? { createdById: user.id } : {}),
    };
    const expensesWhere = {
      ...(start && end ? { expenseDate: { gte: start, lt: end } } : {}),
      ...(isSalesUser ? { createdById: user.id } : {}),
    };
    const paymentsWhere = {
      ...(start && end ? { paymentDate: { gte: start, lt: end } } : {}),
      ...(isSalesUser ? { recordedById: user.id } : {}),
    };
    const movementWhere = {
      ...(start && end ? { occurredAt: { gte: start, lt: end } } : {}),
      ...(isSalesUser ? { createdById: user.id } : {}),
    };

    const [sales, expenses, payments, movements, receivables] = await Promise.all([
      this.prisma.sale.findMany({
        where: salesWhere,
        include: {
          customer: true,
          createdBy: { select: { fullName: true, role: true } },
          items: {
            include: {
              product: { select: { name: true } },
            },
          },
        },
        orderBy: { saleDate: 'desc' },
      }),
      this.prisma.expense.findMany({
        where: expensesWhere,
        include: {
          createdBy: { select: { fullName: true, role: true } },
        },
        orderBy: { expenseDate: 'desc' },
      }),
      this.prisma.payment.findMany({
        where: paymentsWhere,
        orderBy: { paymentDate: 'desc' },
      }),
      this.prisma.stockMovement.findMany({
        where: movementWhere,
        include: {
          product: {
            select: { name: true, brand: true },
          },
        },
        orderBy: { occurredAt: 'desc' },
      }),
      this.prisma.sale.findMany({
        where: {
          balanceDue: { gt: 0 },
          ...(isSalesUser ? { createdById: user.id } : {}),
        },
        include: { customer: true },
        orderBy: { dueDate: 'asc' },
        take: 12,
      }),
    ]);

    return {
      range,
      label,
      startDate: start,
      endDate: end,
      totalSales: sales.reduce((sum, sale) => sum + toNumber(sale.subtotal), 0),
      totalExpenses: expenses.reduce((sum, expense) => sum + toNumber(expense.amount), 0),
      totalReceived: payments
        .filter((payment) => payment.direction === 'INBOUND')
        .reduce((sum, payment) => sum + toNumber(payment.amount), 0),
      totalPaidOut: payments
        .filter((payment) => payment.direction === 'OUTBOUND')
        .reduce((sum, payment) => sum + toNumber(payment.amount), 0),
      cashBalance:
        payments
          .filter((payment) => payment.direction === 'INBOUND')
          .reduce((sum, payment) => sum + toNumber(payment.amount), 0) -
        payments
          .filter((payment) => payment.direction === 'OUTBOUND')
          .reduce((sum, payment) => sum + toNumber(payment.amount), 0),
      salesCount: sales.length,
      expenseCount: expenses.length,
      sales: sales.map((sale) => ({
        id: sale.id,
        invoiceNumber: sale.invoiceNumber,
        customer: sale.customer.name,
        saleDate: sale.saleDate,
        totalPrice: toNumber(sale.subtotal),
        paidAmount: toNumber(sale.paidAmount),
        unpaidAmount: toNumber(sale.balanceDue),
        paymentMethod: sale.paymentMethod,
        recordedBy: sale.createdBy.fullName,
        recordedRole: sale.createdBy.role,
        items: sale.items.map((item) => ({
          id: item.id,
          product: item.product.name,
          quantity: item.quantity,
          unit: item.unit,
          unitPrice: toNumber(item.unitPrice),
          totalPrice: toNumber(item.lineTotal),
        })),
      })),
      stockRecords: movements.map((movement) => ({
        id: movement.id,
        product: movement.product.name,
        brand: movement.product.brand,
        type: this.mapMovementLabel(movement.type, movement.notes ?? undefined),
        quantity: Math.abs(movement.quantityBase),
        stockEffect: movement.quantityBase,
        date: movement.occurredAt,
        notes: movement.notes,
      })),
      receivables: receivables.map((sale) => ({
        invoiceNumber: sale.invoiceNumber,
        customer: sale.customer.name,
        balanceDue: toNumber(sale.balanceDue),
      })),
      expenses: expenses.map((expense) => ({
        id: expense.id,
        category: expense.category,
        description: expense.description,
        amount: toNumber(expense.amount),
        paidTo: expense.paidTo,
        expenseDate: expense.expenseDate,
        recordedBy: expense.createdBy.fullName,
        recordedRole: expense.createdBy.role,
      })),
    };
  }

  async getDailyReport(date?: string, user?: { id: string; role: string }) {
    const { start, end } = businessDateRange(date);
    const isSalesUser = user?.role === Role.SALES;

    const [sales, expenses, products, receivables] = await Promise.all([
      this.prisma.sale.findMany({
        where: { saleDate: { gte: start, lt: end }, ...(isSalesUser ? { createdById: user.id } : {}) },
        include: {
          customer: true,
          createdBy: { select: { fullName: true, role: true } },
          items: {
            include: {
              product: { select: { name: true } },
            },
          },
        },
        orderBy: { saleDate: 'asc' },
      }),
      this.prisma.expense.findMany({
        where: { expenseDate: { gte: start, lt: end }, ...(isSalesUser ? { createdById: user.id } : {}) },
        include: { createdBy: { select: { fullName: true, role: true } } },
        orderBy: { expenseDate: 'asc' },
      }),
      this.prisma.product.findMany({
        orderBy: { name: 'asc' },
      }),
      this.prisma.sale.findMany({
        where: { balanceDue: { gt: 0 }, ...(isSalesUser ? { createdById: user.id } : {}) },
        include: { customer: true },
        orderBy: { dueDate: 'asc' },
        take: 10,
      }),
    ]);

    return {
      date: start,
      totalSales: sales.reduce((sum, sale) => sum + toNumber(sale.subtotal), 0),
      totalExpenses: expenses.reduce((sum, expense) => sum + toNumber(expense.amount), 0),
      cashBalance:
        sales.reduce((sum, sale) => sum + toNumber(sale.paidAmount), 0) -
        expenses.reduce((sum, expense) => sum + toNumber(expense.amount), 0),
      salesCount: sales.length,
      stockRemaining: products.reduce((sum, product) => sum + product.stockOnHandBase, 0),
      sales: sales.map((sale) => ({
        id: sale.id,
        invoiceNumber: sale.invoiceNumber,
        customer: sale.customer.name,
        saleDate: sale.saleDate,
        totalPrice: toNumber(sale.subtotal),
        paidAmount: toNumber(sale.paidAmount),
        unpaidAmount: toNumber(sale.balanceDue),
        paymentMethod: sale.paymentMethod,
        recordedBy: sale.createdBy.fullName,
        recordedRole: sale.createdBy.role,
        items: sale.items.map((item) => ({
          id: item.id,
          product: item.product.name,
          quantity: item.quantity,
          unit: item.unit,
          unitPrice: toNumber(item.unitPrice),
          totalPrice: toNumber(item.lineTotal),
        })),
      })),
      expenses: expenses.map((expense) => ({
        id: expense.id,
        category: expense.category,
        description: expense.description,
        amount: toNumber(expense.amount),
        paidTo: expense.paidTo,
        expenseDate: expense.expenseDate,
        recordedBy: expense.createdBy.fullName,
        recordedRole: expense.createdBy.role,
      })),
      receivables: receivables.map((sale) => ({
        invoiceNumber: sale.invoiceNumber,
        customer: sale.customer.name,
        balanceDue: toNumber(sale.balanceDue),
      })),
    };
  }

  async getWeeklySummary(date?: string, user?: { id: string; role: string }) {
    const start = toBusinessDate(date);
    start.setDate(start.getDate() - 6);
    const end = new Date(toBusinessDate(date));
    end.setDate(end.getDate() + 1);
    const isSalesUser = user?.role === Role.SALES;

    const [sales, expenses] = await Promise.all([
      this.prisma.sale.findMany({
        where: { saleDate: { gte: start, lt: end }, ...(isSalesUser ? { createdById: user.id } : {}) },
        orderBy: { saleDate: 'asc' },
      }),
      this.prisma.expense.findMany({
        where: { expenseDate: { gte: start, lt: end }, ...(isSalesUser ? { createdById: user.id } : {}) },
        orderBy: { expenseDate: 'asc' },
      }),
    ]);

    return {
      startDate: start,
      endDate: end,
      totalSales: sales.reduce((sum, sale) => sum + toNumber(sale.subtotal), 0),
      totalExpenses: expenses.reduce((sum, expense) => sum + toNumber(expense.amount), 0),
      totalReceivables: sales.reduce((sum, sale) => sum + toNumber(sale.balanceDue), 0),
      transactionCount: sales.length,
    };
  }

  async getInventoryReport() {
    const products = await this.prisma.product.findMany({
      include: { category: true },
      orderBy: { name: 'asc' },
    });

    return products.map((product) => ({
      sku: product.sku,
      product: product.name,
      category: product.category.name,
      stockOnHandBase: product.stockOnHandBase,
      reorderLevelBase: product.reorderLevelBase,
      costPrice: toNumber(product.costPrice),
      sellingPrice: toNumber(product.sellingPrice),
      stockValue: product.stockOnHandBase * toNumber(product.costPrice),
    }));
  }

  async getSalesReport() {
    return this.prisma.sale.findMany({
      include: { customer: true },
      orderBy: { saleDate: 'desc' },
      take: 100,
    });
  }

  async getExpenseReport() {
    return this.prisma.expense.findMany({
      include: { account: true, vehicle: true },
      orderBy: { expenseDate: 'desc' },
      take: 100,
    });
  }

  async createDailyPdf(date?: string, user?: { id: string; role: string }) {
    const report = await this.getDailyReport(date, user);
    const pdf = await PDFDocument.create();
    const font = await pdf.embedFont(StandardFonts.Helvetica);
    const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
    const writer = this.createPdfWriter(pdf, `Daily Operations Report - ${report.date.toISOString().slice(0, 10)}`, 'Daily business summary');
    writer.setFonts(font, bold);
    writer.drawHeader();

    const lines = [
      `Total sales: ETB ${report.totalSales.toFixed(2)}`,
      `Total expenses: ETB ${report.totalExpenses.toFixed(2)}`,
      `Cash balance: ETB ${report.cashBalance.toFixed(2)}`,
      `Sales count: ${report.salesCount}`,
      `Stock remaining (base units): ${report.stockRemaining}`,
      `Outstanding receivables shown: ${report.receivables.length}`,
    ];

    for (const line of lines) {
      writer.line(line, { size: 12 });
    }

    writer.gap();
    writer.section('Sales details');
    if (!report.sales.length) {
      writer.line('No sales recorded for this day.');
    } else {
      for (const sale of report.sales) {
        writer.line(`${sale.invoiceNumber} | ${sale.customer} | ETB ${sale.totalPrice.toFixed(2)} | Paid ETB ${sale.paidAmount.toFixed(2)} | Unpaid ETB ${sale.unpaidAmount.toFixed(2)}`, { bold: true });
        writer.line(`Recorded by: ${sale.recordedBy} (${sale.recordedRole}) | Method: ${sale.paymentMethod}`);
        for (const item of sale.items) {
          writer.line(`  - ${item.product} | ${item.quantity} ${item.unit} | Unit ETB ${item.unitPrice.toFixed(2)} | Total ETB ${item.totalPrice.toFixed(2)}`);
        }
        writer.gap(6);
      }
    }

    writer.section('Expense details');
    if (!report.expenses.length) {
      writer.line('No expenses recorded for this day.');
    } else {
      for (const expense of report.expenses) {
        writer.line(`${expense.category} | ${expense.description} | ETB ${expense.amount.toFixed(2)}`, { bold: true });
        writer.line(`Recorded by: ${expense.recordedBy} (${expense.recordedRole})${expense.paidTo ? ` | Paid to: ${expense.paidTo}` : ''}`);
        writer.gap(6);
      }
    }

    writer.section('Top receivables');
    if (!report.receivables.length) {
      writer.line('No outstanding receivables recorded.');
    } else {
      for (const item of report.receivables.slice(0, 12)) {
        writer.line(`${item.customer} - ${item.invoiceNumber} - ETB ${item.balanceDue.toFixed(2)}`);
      }
    }

    return pdf.save();
  }

  async createPeriodPdf(range: ReportRange, date?: string, user?: { id: string; role: string }) {
    if (range === 'all') {
      throw new BadRequestException('All time report is too large to download. View it inside the system.');
    }

    const report = await this.getPeriodReport(range, date, user);
    const pdf = await PDFDocument.create();
    const font = await pdf.embedFont(StandardFonts.Helvetica);
    const bold = await pdf.embedFont(StandardFonts.HelveticaBold);

    const dateLine =
      report.startDate && report.endDate
        ? `${report.startDate.toISOString().slice(0, 10)} to ${new Date(report.endDate.getTime() - 86_400_000).toISOString().slice(0, 10)}`
        : 'From system start to today';
    const writer = this.createPdfWriter(pdf, `${report.label} Report`, dateLine);
    writer.setFonts(font, bold);
    writer.drawHeader();

    const lines = [
      `Total sales: ETB ${report.totalSales.toFixed(2)}`,
      `Total expenses: ETB ${report.totalExpenses.toFixed(2)}`,
      `Money received: ETB ${report.totalReceived.toFixed(2)}`,
      `Money paid out: ETB ${report.totalPaidOut.toFixed(2)}`,
      `Cash balance: ETB ${report.cashBalance.toFixed(2)}`,
      `Sales count: ${report.salesCount}`,
      `Expense count: ${report.expenseCount}`,
      `Stock records shown: ${report.stockRecords.length}`,
    ];

    for (const line of lines) {
      writer.line(line, { size: 12 });
    }

    writer.section('Sales details');
    if (!report.sales.length) {
      writer.line('No sales found for this period.');
    } else {
      for (const sale of report.sales) {
        writer.line(`${sale.invoiceNumber} | ${sale.customer} | ETB ${sale.totalPrice.toFixed(2)} | Paid ETB ${sale.paidAmount.toFixed(2)} | Unpaid ETB ${sale.unpaidAmount.toFixed(2)}`, { bold: true });
        writer.line(`Recorded by: ${sale.recordedBy} (${sale.recordedRole}) | Method: ${sale.paymentMethod}`);
        for (const item of sale.items) {
          writer.line(`  - ${item.product} | ${item.quantity} ${item.unit} | Unit ETB ${item.unitPrice.toFixed(2)} | Total ETB ${item.totalPrice.toFixed(2)}`);
        }
        writer.gap(6);
      }
    }

    writer.section('Expense details');
    if (!report.expenses.length) {
      writer.line('No expenses found for this period.');
    } else {
      for (const expense of report.expenses) {
        writer.line(`${expense.category} | ${expense.description} | ETB ${expense.amount.toFixed(2)}`, { bold: true });
        writer.line(`Recorded by: ${expense.recordedBy} (${expense.recordedRole})${expense.paidTo ? ` | Paid to: ${expense.paidTo}` : ''}`);
        writer.gap(6);
      }
    }

    writer.section('Customers who owe');
    if (!report.receivables.length) {
      writer.line('No open customer balances recorded.');
    } else {
      for (const item of report.receivables.slice(0, 12)) {
        writer.line(`${item.customer} - ${item.invoiceNumber} - ETB ${item.balanceDue.toFixed(2)}`);
      }
    }

    writer.section('Recent stock records');
    if (!report.stockRecords.length) {
      writer.line('No stock records found for this period.');
    } else {
      for (const item of report.stockRecords) {
        writer.line(`${item.product} - ${item.type} - Qty ${item.quantity} - Effect ${item.stockEffect > 0 ? `+${item.stockEffect}` : item.stockEffect}`);
      }
    }

    return pdf.save();
  }

  private async buildRange(range: ReportRange, date?: string, user?: { id: string; role: string }) {
    const base = toBusinessDate(date);
    const isSalesUser = user?.role === Role.SALES;

    if (range === 'today') {
      const { start, end } = businessDateRange(base);
      return { label: 'Today', start, end };
    }

    if (range === 'month') {
      const start = new Date(base.getFullYear(), base.getMonth(), 1);
      const end = new Date(base.getFullYear(), base.getMonth() + 1, 1);
      return { label: 'This month', start, end };
    }

    if (range === 'quarter') {
      const start = new Date(base);
      start.setMonth(start.getMonth() - 2);
      start.setDate(1);
      const end = new Date(base.getFullYear(), base.getMonth() + 1, 1);
      return { label: 'Last 3 months', start, end };
    }

    if (range === 'year') {
      const start = new Date(base.getFullYear(), 0, 1);
      const end = new Date(base.getFullYear() + 1, 0, 1);
      return { label: 'This year', start, end };
    }

    const firstSale = await this.prisma.sale.findFirst({
      where: isSalesUser ? { createdById: user.id } : undefined,
      orderBy: { saleDate: 'asc' },
      select: { saleDate: true },
    });
    const firstExpense = await this.prisma.expense.findFirst({
      where: isSalesUser ? { createdById: user.id } : undefined,
      orderBy: { expenseDate: 'asc' },
      select: { expenseDate: true },
    });
    const firstMovement = await this.prisma.stockMovement.findFirst({
      where: isSalesUser ? { createdById: user.id } : undefined,
      orderBy: { occurredAt: 'asc' },
      select: { occurredAt: true },
    });

    const starts = [firstSale?.saleDate, firstExpense?.expenseDate, firstMovement?.occurredAt].filter(Boolean) as Date[];
    const start = starts.length ? new Date(Math.min(...starts.map((item) => item.getTime()))) : null;

    return { label: 'All time', start, end: null };
  }

  private mapMovementLabel(type: string, notes?: string) {
    if (notes === 'EMPTY') return 'Empty bottles returned';
    if (notes === 'UNSOLD') return 'Unsold items returned';
    if (notes === 'GOOD') return 'Added good stock';
    if (notes === 'LOST') return 'Lost items';
    if (notes === 'COUNT') return 'Stock count';
    if (type === 'DAMAGE') return 'Damaged items';
    if (type === 'RETURN') return 'Returned items';
    if (type === 'THEFT') return 'Lost items';
    if (type === 'ADJUSTMENT') return 'Stock added';
    return 'Stock record';
  }
}
