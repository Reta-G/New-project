import { Body, Controller, Get, Param, Patch, Post } from '@nestjs/common';
import { Role } from '@prisma/client';
import { CurrentUser } from '../common/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { InventoryService } from './inventory.service';
import { CreateProductDto } from './dto/create-product.dto';
import { ReconcileStockDto } from './dto/reconcile-stock.dto';
import { UpdateProductPricesDto } from './dto/update-product-prices.dto';

@Controller('inventory')
export class InventoryController {
  constructor(private readonly inventoryService: InventoryService) {}

  @Get('products')
  listProducts() {
    return this.inventoryService.listProducts();
  }

  @Get('categories')
  listCategories() {
    return this.inventoryService.listCategories();
  }

  @Get('movements')
  listMovements() {
    return this.inventoryService.listMovements();
  }

  @Post('products')
  @Roles(Role.ADMIN, Role.MANAGER)
  createProduct(@Body() dto: CreateProductDto, @CurrentUser() user: { id: string }) {
    return this.inventoryService.createProduct(dto, user.id);
  }

  @Patch('products/:id/prices')
  @Roles(Role.ADMIN, Role.MANAGER)
  updateProductPrices(
    @Param('id') id: string,
    @Body() dto: UpdateProductPricesDto,
    @CurrentUser() user: { id: string },
  ) {
    return this.inventoryService.updateProductPrices(id, dto, user.id);
  }

  @Post('reconcile')
  @Roles(Role.ADMIN, Role.MANAGER)
  reconcileStock(@Body() dto: ReconcileStockDto, @CurrentUser() user: { id: string }) {
    return this.inventoryService.reconcileStock(dto, user.id);
  }
}
