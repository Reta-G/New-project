import { Injectable } from '@nestjs/common';
import { DeliveryStatus, Role } from '@prisma/client';
import { PrismaService } from '../common/prisma.service';
import { UpdateDeliveryStatusDto } from './dto/update-delivery-status.dto';

@Injectable()
export class LogisticsService {
  constructor(private readonly prisma: PrismaService) {}

  async listDeliveries() {
    return this.prisma.delivery.findMany({
      include: {
        sale: {
          include: {
            customer: true,
          },
        },
        vehicle: true,
        driver: {
          select: {
            id: true,
            fullName: true,
            role: true,
          },
        },
      },
      orderBy: [{ scheduledDate: 'asc' }, { area: 'asc' }],
    });
  }

  async listVehicles() {
    return this.prisma.vehicle.findMany({
      where: { isActive: true },
      select: {
        id: true,
        name: true,
        plateNumber: true,
      },
      orderBy: [{ name: 'asc' }, { plateNumber: 'asc' }],
    });
  }

  async listStaff() {
    return this.prisma.user.findMany({
      where: {
        isActive: true,
        role: {
          in: [Role.MANAGER, Role.SALES],
        },
      },
      select: {
        id: true,
        fullName: true,
        role: true,
      },
      orderBy: [{ role: 'asc' }, { fullName: 'asc' }],
    });
  }

  async updateStatus(id: string, dto: UpdateDeliveryStatusDto) {
    const patch: {
      status: DeliveryStatus;
      notes?: string;
      departedAt?: Date;
      deliveredAt?: Date;
    } = {
      status: dto.status,
      notes: dto.notes,
    };

    if (dto.status === DeliveryStatus.IN_TRANSIT) {
      patch.departedAt = new Date();
    }

    if (dto.status === DeliveryStatus.DELIVERED) {
      patch.deliveredAt = new Date();
    }

    return this.prisma.delivery.update({
      where: { id },
      data: patch,
    });
  }
}
