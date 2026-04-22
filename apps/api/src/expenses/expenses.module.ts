import { Module } from '@nestjs/common';
import { AccountingModule } from '../accounting/accounting.module';
import { ClosingModule } from '../closing/closing.module';
import { ExpensesController } from './expenses.controller';
import { ExpensesService } from './expenses.service';

@Module({
  imports: [AccountingModule, ClosingModule],
  controllers: [ExpensesController],
  providers: [ExpensesService],
})
export class ExpensesModule {}
