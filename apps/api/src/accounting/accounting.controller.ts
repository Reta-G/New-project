import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { AccountType, Role } from '@prisma/client';
import { CurrentUser } from '../common/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { RecordPaymentDto } from './dto/record-payment.dto';
import { AccountingService } from './accounting.service';

@Controller('accounting')
@Roles(Role.ADMIN, Role.MANAGER)
export class AccountingController {
  constructor(private readonly accountingService: AccountingService) {}

  @Get('accounts')
  listAccounts() {
    return this.accountingService.listAccounts();
  }

  @Post('accounts')
  createAccount(@Body() body: { name: string; type: AccountType; openingBalance?: number }) {
    return this.accountingService.createAccount(body);
  }

  @Get('summary')
  getSummary(@Query('date') date?: string) {
    return this.accountingService.getSummary(date);
  }

  @Get('receivables-aging')
  receivablesAging() {
    return this.accountingService.getReceivablesAging();
  }

  @Get('payables-aging')
  payablesAging() {
    return this.accountingService.getPayablesAging();
  }

  @Get('payments')
  payments() {
    return this.accountingService.listPayments();
  }

  @Post('payments')
  recordPayment(@Body() dto: RecordPaymentDto, @CurrentUser() user: { id: string }) {
    return this.accountingService.recordPayment(dto, user.id);
  }
}
