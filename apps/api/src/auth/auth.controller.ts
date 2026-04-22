import { Body, Controller, Get, Param, Patch, Post } from '@nestjs/common';
import { Role } from '@prisma/client';
import { CurrentUser } from '../common/current-user.decorator';
import { Public } from '../common/decorators/public.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { AuthService } from './auth.service';
import { CreateEmployeeDto } from './dto/create-employee.dto';
import { CreateUserDto } from './dto/create-user.dto';
import { LoginDto } from './dto/login.dto';
import { UpdateEmployeeStatusDto } from './dto/update-employee-status.dto';
import { UpdateEmployeeDto } from './dto/update-employee.dto';
import { UpdateUserDto } from './dto/update-user.dto';

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Public()
  @Post('login')
  login(@Body() dto: LoginDto) {
    return this.authService.login(dto);
  }

  @Get('me')
  me(@CurrentUser() user: unknown) {
    return user;
  }

  @Get('users')
  @Roles(Role.ADMIN)
  users() {
    return this.authService.listUsers();
  }

  @Get('staff')
  @Roles(Role.ADMIN, Role.MANAGER)
  staff() {
    return this.authService.listStaff();
  }

  @Get('employees')
  @Roles(Role.ADMIN)
  employees() {
    return this.authService.listEmployees();
  }

  @Post('users')
  @Roles(Role.ADMIN)
  createUser(@Body() dto: CreateUserDto, @CurrentUser() user: { id: string }) {
    return this.authService.createUser(dto, user.id);
  }

  @Patch('users/:id')
  @Roles(Role.ADMIN)
  updateUser(
    @Param('id') id: string,
    @Body() dto: UpdateUserDto,
    @CurrentUser() user: { id: string },
  ) {
    return this.authService.updateUser(id, dto, user.id);
  }

  @Post('employees')
  @Roles(Role.ADMIN)
  createEmployee(@Body() dto: CreateEmployeeDto, @CurrentUser() user: { id: string }) {
    return this.authService.createEmployee(dto, user.id);
  }

  @Patch('employees/:id')
  @Roles(Role.ADMIN)
  updateEmployee(
    @Param('id') id: string,
    @Body() dto: UpdateEmployeeDto,
    @CurrentUser() user: { id: string },
  ) {
    return this.authService.updateEmployee(id, dto, user.id);
  }

  @Patch('employees/:id/status')
  @Roles(Role.ADMIN)
  updateEmployeeStatus(
    @Param('id') id: string,
    @Body() dto: UpdateEmployeeStatusDto,
    @CurrentUser() user: { id: string },
  ) {
    return this.authService.updateEmployeeStatus(id, dto, user.id);
  }
}
