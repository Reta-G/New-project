import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { ClientType, Role } from '@prisma/client';
import { CurrentUser } from '../common/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { CollectSalePaymentDto } from './dto/collect-sale-payment.dto';
import { CreateSaleDto } from './dto/create-sale.dto';
import { SalesService } from './sales.service';

@Controller('sales')
export class SalesController {
  constructor(private readonly salesService: SalesService) {}

  @Get('customers')
  listCustomers() {
    return this.salesService.listCustomers();
  }

  @Post('customers')
  @Roles(Role.ADMIN, Role.MANAGER, Role.SALES)
  createCustomer(
    @Body()
    body: {
      name: string;
      clientType: ClientType;
      phone?: string;
      routeArea?: string;
      creditLimit?: number;
    },
  ) {
    return this.salesService.createCustomer(body);
  }

  @Get()
  listSales(@CurrentUser() user: { id: string; role: Role }) {
    return this.salesService.listSales(user);
  }

  @Get('receivables')
  receivables(@CurrentUser() user: { id: string; role: Role }) {
    return this.salesService.receivables(user);
  }

  @Post()
  @Roles(Role.ADMIN, Role.MANAGER, Role.SALES)
  createSale(@Body() dto: CreateSaleDto, @CurrentUser() user: { id: string }) {
    return this.salesService.createSale(dto, user.id);
  }

  @Post(':id/collect')
  @Roles(Role.ADMIN, Role.MANAGER, Role.SALES)
  collectPayment(
    @Param('id') id: string,
    @Body() dto: CollectSalePaymentDto,
    @CurrentUser() user: { id: string },
  ) {
    return this.salesService.collectPayment(id, dto, user.id);
  }
}
