import { Body, Controller, Get, Param, Patch } from '@nestjs/common';
import { Role } from '@prisma/client';
import { Roles } from '../common/decorators/roles.decorator';
import { UpdateDeliveryStatusDto } from './dto/update-delivery-status.dto';
import { LogisticsService } from './logistics.service';

@Controller('logistics')
export class LogisticsController {
  constructor(private readonly logisticsService: LogisticsService) {}

  @Get('deliveries')
  listDeliveries() {
    return this.logisticsService.listDeliveries();
  }

  @Get('vehicles')
  listVehicles() {
    return this.logisticsService.listVehicles();
  }

  @Get('staff')
  listStaff() {
    return this.logisticsService.listStaff();
  }

  @Patch('deliveries/:id/status')
  @Roles(Role.ADMIN, Role.MANAGER)
  updateStatus(@Param('id') id: string, @Body() dto: UpdateDeliveryStatusDto) {
    return this.logisticsService.updateStatus(id, dto);
  }
}
