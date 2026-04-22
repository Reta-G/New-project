import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { Role } from '@prisma/client';
import { CurrentUser } from '../common/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { ClosingService } from './closing.service';
import { UpdateClosingDto } from './dto/update-closing.dto';

@Controller('closing')
@Roles(Role.ADMIN, Role.MANAGER)
export class ClosingController {
  constructor(private readonly closingService: ClosingService) {}

  @Get()
  listClosings() {
    return this.closingService.listClosings();
  }

  @Post()
  closeDay(
    @Query('date') date: string | undefined,
    @Body() body: { notes?: string },
    @CurrentUser() user: { id: string },
  ) {
    return this.closingService.closeDay(date, user.id, body.notes);
  }

  @Patch(':id')
  updateClosing(
    @Param('id') id: string,
    @Body() dto: UpdateClosingDto,
    @CurrentUser() user: { id: string },
  ) {
    return this.closingService.updateClosing(id, dto, user.id);
  }
}
