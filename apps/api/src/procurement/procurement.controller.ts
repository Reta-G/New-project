import { Body, Controller, Get, Param, Patch, Post } from '@nestjs/common';
import { Role } from '@prisma/client';
import { CurrentUser } from '../common/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { CreatePurchaseDto } from './dto/create-purchase.dto';
import { UpdatePurchaseDto } from './dto/update-purchase.dto';
import { ProcurementService } from './procurement.service';

@Controller('procurement')
export class ProcurementController {
  constructor(private readonly procurementService: ProcurementService) {}

  @Get('suppliers')
  listSuppliers() {
    return this.procurementService.listSuppliers();
  }

  @Post('suppliers')
  @Roles(Role.ADMIN, Role.MANAGER)
  createSupplier(@Body() body: { name: string; contactPerson?: string; phone?: string; address?: string }) {
    return this.procurementService.createSupplier(body);
  }

  @Get('purchases')
  @Roles(Role.ADMIN, Role.MANAGER)
  listPurchases() {
    return this.procurementService.listPurchases();
  }

  @Post('purchases')
  @Roles(Role.ADMIN, Role.MANAGER)
  createPurchase(@Body() dto: CreatePurchaseDto, @CurrentUser() user: { id: string }) {
    return this.procurementService.createPurchase(dto, user.id);
  }

  @Patch('purchases/:id')
  @Roles(Role.ADMIN, Role.MANAGER)
  updatePurchase(
    @Param('id') id: string,
    @Body() dto: UpdatePurchaseDto,
    @CurrentUser() user: { id: string },
  ) {
    return this.procurementService.updatePurchase(id, dto, user.id);
  }
}
