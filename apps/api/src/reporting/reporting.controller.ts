import { BadRequestException, Controller, Get, Query, Res } from '@nestjs/common';
import { CurrentUser } from '../common/current-user.decorator';
import { ReportingService } from './reporting.service';

@Controller('reporting')
export class ReportingController {
  constructor(private readonly reportingService: ReportingService) {}

  @Get('daily')
  daily(@Query('date') date: string | undefined, @CurrentUser() user: { id: string; role: string }) {
    return this.reportingService.getDailyReport(date, user);
  }

  @Get('weekly')
  weekly(@Query('date') date: string | undefined, @CurrentUser() user: { id: string; role: string }) {
    return this.reportingService.getWeeklySummary(date, user);
  }

  @Get('periods')
  periods(@Query('date') date: string | undefined, @CurrentUser() user: { id: string; role: string }) {
    return this.reportingService.getPeriodSummaries(date, user);
  }

  @Get('period')
  period(
    @Query('range') range = 'today',
    @Query('date') date: string | undefined,
    @CurrentUser() user: { id: string; role: string },
  ) {
    return this.reportingService.getPeriodReport(range as 'today' | 'month' | 'quarter' | 'year' | 'all', date, user);
  }

  @Get('inventory')
  inventory() {
    return this.reportingService.getInventoryReport();
  }

  @Get('sales')
  sales() {
    return this.reportingService.getSalesReport();
  }

  @Get('expenses')
  expenses() {
    return this.reportingService.getExpenseReport();
  }

  @Get('daily/pdf')
  async dailyPdf(
    @Query('date') date: string | undefined,
    @CurrentUser() user: { id: string; role: string },
    @Res() res: any,
  ) {
    const file = await this.reportingService.createDailyPdf(date, user);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', 'attachment; filename="zelalem-daily-report.pdf"');
    res.send(Buffer.from(file));
  }

  @Get('period/pdf')
  async periodPdf(
    @Query('range') range = 'today',
    @Query('date') date: string | undefined,
    @CurrentUser() user: { id: string; role: string },
    @Res() res: any,
  ) {
    if (!['today', 'month', 'quarter', 'year'].includes(range)) {
      throw new BadRequestException('Only today, month, quarter, and year reports can be downloaded');
    }

    const file = await this.reportingService.createPeriodPdf(
      range as 'today' | 'month' | 'quarter' | 'year',
      date,
      user,
    );
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="zelalem-${range}-report.pdf"`);
    res.send(Buffer.from(file));
  }
}
