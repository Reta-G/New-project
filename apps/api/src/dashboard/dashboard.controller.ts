import { Controller, Get, Query } from '@nestjs/common';
import { CurrentUser } from '../common/current-user.decorator';
import { DashboardService } from './dashboard.service';

@Controller('dashboard')
export class DashboardController {
  constructor(private readonly dashboardService: DashboardService) {}

  @Get()
  getDashboard(@Query('date') date: string | undefined, @CurrentUser() user: { id: string; role: string }) {
    return this.dashboardService.getDashboard(date, user);
  }
}
