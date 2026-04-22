import { Module } from '@nestjs/common';
import { AccountingModule } from '../accounting/accounting.module';
import { ClosingModule } from '../closing/closing.module';
import { SalesController } from './sales.controller';
import { SalesService } from './sales.service';

@Module({
  imports: [AccountingModule, ClosingModule],
  controllers: [SalesController],
  providers: [SalesService],
})
export class SalesModule {}
