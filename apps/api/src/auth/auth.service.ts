import { BadRequestException, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Employee, EmploymentStatus, ExpenseCategory, Role } from '@prisma/client';
import { compare, hash } from 'bcryptjs';
import { toNumber } from '../common/number.util';
import { PrismaService } from '../common/prisma.service';
import { CreateEmployeeDto } from './dto/create-employee.dto';
import { CreateUserDto } from './dto/create-user.dto';
import { LoginDto } from './dto/login.dto';
import { UpdateEmployeeStatusDto } from './dto/update-employee-status.dto';
import { UpdateEmployeeDto } from './dto/update-employee.dto';
import { UpdateUserDto } from './dto/update-user.dto';

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
  ) {}

  async login(dto: LoginDto) {
    const user = await this.prisma.user.findUnique({
      where: { email: dto.email },
    });

    if (!user || !(await compare(dto.password, user.passwordHash))) {
      throw new UnauthorizedException('Invalid email or password');
    }

    if (!user.isActive) {
      throw new UnauthorizedException('This user account is inactive');
    }

    const accessToken = await this.jwtService.signAsync({
      sub: user.id,
      email: user.email,
      role: user.role,
    });

    return {
      accessToken,
      user: {
        id: user.id,
        email: user.email,
        fullName: user.fullName,
        role: user.role,
      },
    };
  }

  async listUsers() {
    await this.syncSystemUsersAsEmployees();

    return this.prisma.user.findMany({
      select: {
        id: true,
        email: true,
        fullName: true,
        role: true,
        isActive: true,
        createdAt: true,
        employee: {
          select: {
            id: true,
            position: true,
            status: true,
          },
        },
      },
      orderBy: [{ role: 'asc' }, { fullName: 'asc' }],
    });
  }

  async listStaff() {
    await this.syncSystemUsersAsEmployees();

    return this.prisma.employee.findMany({
      where: { status: EmploymentStatus.ACTIVE },
      select: {
        id: true,
        fullName: true,
        position: true,
        status: true,
      },
      orderBy: [{ position: 'asc' }, { fullName: 'asc' }],
    });
  }

  async listEmployees() {
    await this.syncSystemUsersAsEmployees();

    const employees = await this.prisma.employee.findMany({
      orderBy: [{ status: 'asc' }, { fullName: 'asc' }],
    });
    const salaryExpenses = await this.prisma.expense.findMany({
      where: {
        category: ExpenseCategory.SALARY,
        employeeId: { not: null },
      },
      select: {
        employeeId: true,
        expenseDate: true,
        amount: true,
      },
      orderBy: { expenseDate: 'desc' },
    });

    const latestSalaryByEmployee = new Map<string, { expenseDate: Date; amount: number }>();
    for (const expense of salaryExpenses) {
      if (!expense.employeeId || latestSalaryByEmployee.has(expense.employeeId)) {
        continue;
      }

      latestSalaryByEmployee.set(expense.employeeId, {
        expenseDate: expense.expenseDate,
        amount: toNumber(expense.amount),
      });
    }

    return employees.map((employee) => this.mapEmployeeRecord(employee, latestSalaryByEmployee.get(employee.id)));
  }

  async createEmployee(dto: CreateEmployeeDto, createdById: string) {
    const employee = await this.prisma.employee.create({
      data: {
        fullName: dto.fullName,
        position: dto.position,
        monthlySalary: dto.monthlySalary,
      },
    });

    await this.prisma.auditLog.create({
      data: {
        entityType: 'employee',
        entityId: employee.id,
        action: 'CREATE',
        userId: createdById,
        snapshot: {
          fullName: employee.fullName,
          position: employee.position,
          monthlySalary: toNumber(employee.monthlySalary),
          status: employee.status,
        },
      },
    });

    return this.listEmployees();
  }

  async updateEmployee(id: string, dto: UpdateEmployeeDto, userId: string) {
    const employee = await this.prisma.employee.findUniqueOrThrow({ where: { id } });

    await this.prisma.employee.update({
      where: { id },
      data: {
        fullName: dto.fullName ?? employee.fullName,
        position: dto.position ?? employee.position,
        monthlySalary: dto.monthlySalary ?? employee.monthlySalary,
      },
    });

    if (employee.userId && dto.fullName && dto.fullName !== employee.fullName) {
      await this.prisma.user.update({
        where: { id: employee.userId },
        data: { fullName: dto.fullName },
      });
    }

    await this.prisma.auditLog.create({
      data: {
        entityType: 'employee',
        entityId: id,
        action: 'UPDATE',
        userId,
        snapshot: {
          fullName: dto.fullName ?? employee.fullName,
          position: dto.position ?? employee.position,
          monthlySalary: dto.monthlySalary ?? toNumber(employee.monthlySalary),
        },
      },
    });

    return this.listEmployees();
  }

  async updateEmployeeStatus(id: string, dto: UpdateEmployeeStatusDto, userId: string) {
    const employee = await this.prisma.employee.findUniqueOrThrow({ where: { id } });
    const now = new Date();

    await this.prisma.employee.update({
      where: { id },
      data: {
        status: dto.status,
        frozenAt: dto.status === EmploymentStatus.FROZEN ? now : null,
        leftAt: dto.status === EmploymentStatus.LEFT ? now : null,
      },
    });

    if (employee.userId) {
      await this.prisma.user.update({
        where: { id: employee.userId },
        data: { isActive: dto.status === EmploymentStatus.ACTIVE },
      });
    }

    await this.prisma.auditLog.create({
      data: {
        entityType: 'employee',
        entityId: id,
        action: 'STATUS_UPDATE',
        userId,
        snapshot: {
          previousStatus: employee.status,
          nextStatus: dto.status,
          changedAt: now.toISOString(),
        },
      },
    });

    return this.listEmployees();
  }

  async createUser(dto: CreateUserDto, createdById: string) {
    if (dto.role !== Role.MANAGER && dto.role !== Role.SALES) {
      throw new BadRequestException('Admin can currently create only manager and sales users');
    }

    const existing = await this.prisma.user.findUnique({
      where: { email: dto.email },
      select: { id: true },
    });

    if (existing) {
      throw new BadRequestException('A user with that email already exists');
    }

    const passwordHash = await hash(dto.password, 10);
    const user = await this.prisma.user.create({
      data: {
        email: dto.email,
        fullName: dto.fullName,
        passwordHash,
        role: dto.role,
      },
      select: {
        id: true,
        email: true,
        fullName: true,
        role: true,
        isActive: true,
        createdAt: true,
      },
    });

    await this.prisma.employee.create({
      data: {
        userId: user.id,
        fullName: user.fullName,
        position: this.mapRoleToPosition(user.role),
        monthlySalary: 0,
      },
    });

    await this.prisma.auditLog.create({
      data: {
        entityType: 'user',
        entityId: user.id,
        action: 'CREATE',
        userId: createdById,
        snapshot: {
          email: user.email,
          fullName: user.fullName,
          role: user.role,
        },
      },
    });

    return user;
  }

  async updateUser(id: string, dto: UpdateUserDto, updatedById: string) {
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id },
      include: {
        employee: true,
      },
    });

    if (user.role === Role.ADMIN) {
      if (dto.role && dto.role !== Role.ADMIN) {
        throw new BadRequestException('Admin role cannot be changed here');
      }
      if (dto.isActive === false) {
        throw new BadRequestException('Admin login cannot be deactivated here');
      }
    }

    if (dto.role && dto.role !== Role.MANAGER && dto.role !== Role.SALES && dto.role !== Role.ADMIN) {
      throw new BadRequestException('Only admin, manager, or sales roles are supported here');
    }

    if (dto.email && dto.email !== user.email) {
      const emailTaken = await this.prisma.user.findUnique({
        where: { email: dto.email },
        select: { id: true },
      });

      if (emailTaken && emailTaken.id !== user.id) {
        throw new BadRequestException('A user with that email already exists');
      }
    }

    const nextRole = dto.role ?? user.role;
    const nextFullName = dto.fullName ?? user.fullName;
    const nextIsActive = dto.isActive ?? user.isActive;

    await this.prisma.user.update({
      where: { id },
      data: {
        email: dto.email ?? user.email,
        fullName: nextFullName,
        role: nextRole,
        isActive: nextIsActive,
      },
    });

    if (user.employee) {
      await this.prisma.employee.update({
        where: { id: user.employee.id },
        data: {
          fullName: nextFullName,
          position: this.mapRoleToPosition(nextRole),
          status: nextIsActive ? EmploymentStatus.ACTIVE : EmploymentStatus.FROZEN,
          frozenAt: nextIsActive ? null : user.employee.frozenAt ?? new Date(),
          leftAt: nextIsActive ? null : user.employee.leftAt,
        },
      });
    }

    await this.prisma.auditLog.create({
      data: {
        entityType: 'user',
        entityId: id,
        action: 'UPDATE',
        userId: updatedById,
        snapshot: {
          email: dto.email ?? user.email,
          fullName: nextFullName,
          role: nextRole,
          isActive: nextIsActive,
        },
      },
    });

    return this.listUsers();
  }

  private mapEmployeeRecord(employee: Employee, latestSalary?: { expenseDate: Date; amount: number }) {
    const salaryReferenceDate = latestSalary?.expenseDate ?? employee.hiredAt;
    const salaryStopDate =
      employee.status === EmploymentStatus.FROZEN
        ? employee.frozenAt ?? new Date()
        : employee.status === EmploymentStatus.LEFT
          ? employee.leftAt ?? new Date()
          : new Date();
    const elapsedDays = Math.max(
      0,
      Math.floor((salaryStopDate.getTime() - salaryReferenceDate.getTime()) / (1000 * 60 * 60 * 24)),
    );
    const unpaidSalaryMonths = Math.floor(elapsedDays / 30);
    const monthlySalary = toNumber(employee.monthlySalary);
    const unpaidSalaryAmount = unpaidSalaryMonths * monthlySalary;

    return {
      id: employee.id,
      userId: employee.userId,
      fullName: employee.fullName,
      position: employee.position,
      status: employee.status,
      monthlySalary,
      hiredAt: employee.hiredAt,
      frozenAt: employee.frozenAt,
      leftAt: employee.leftAt,
      lastSalaryPaidAt: latestSalary?.expenseDate ?? null,
      lastSalaryPaidAmount: latestSalary?.amount ?? 0,
      unpaidSalaryMonths,
      unpaidSalaryAmount,
      hasSalaryAlert: unpaidSalaryAmount > 0,
    };
  }

  private async syncSystemUsersAsEmployees() {
    const users = await this.prisma.user.findMany({
      where: {
        role: { in: [Role.ADMIN, Role.MANAGER, Role.SALES] },
      },
      select: {
        id: true,
        fullName: true,
        role: true,
      },
    });

    for (const user of users) {
      const linkedEmployee = await this.prisma.employee.findFirst({
        where: {
          OR: [
            { userId: user.id },
            { fullName: user.fullName, userId: null },
          ],
        },
        select: { id: true },
      });

      if (linkedEmployee) {
        await this.prisma.employee.update({
          where: { id: linkedEmployee.id },
          data: {
            userId: user.id,
            fullName: user.fullName,
            position: this.mapRoleToPosition(user.role),
          },
        });
        continue;
      }

      await this.prisma.employee.create({
        data: {
          userId: user.id,
          fullName: user.fullName,
          position: this.mapRoleToPosition(user.role),
          monthlySalary: 0,
        },
      });
    }
  }

  private mapRoleToPosition(role: Role) {
    if (role === Role.ADMIN) return 'Admin';
    if (role === Role.MANAGER) return 'Manager';
    if (role === Role.SALES) return 'Sales';
    return role;
  }
}
