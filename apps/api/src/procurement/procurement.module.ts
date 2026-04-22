import { Module } from '@nestjs/common';
import { AccountingModule } from '../accounting/accounting.module';
import { ClosingModule } from '../closing/closing.module';
import { ProcurementController } from './procurement.controller';
import { ProcurementService } from './procurement.service';

@Module({
  imports: [AccountingModule, ClosingModule],
  controllers: [ProcurementController],
  providers: [ProcurementService],
})
export class ProcurementModule {}
