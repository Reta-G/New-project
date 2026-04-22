import { AccountType, PrismaClient, Role } from '@prisma/client';
import { hash } from 'bcryptjs';
import { starterProducts, starterSuppliers, starterVehicles } from './starter-data';

const prisma = new PrismaClient();

async function ensureUser(email: string, fullName: string, role: Role, passwordHash: string) {
  return prisma.user.upsert({
    where: { email },
    update: {
      fullName,
      role,
      isActive: true,
    },
    create: {
      email,
      passwordHash,
      fullName,
      role,
    },
  });
}

async function main() {
  const passwordHash = await hash('Password123!', 10);

  const [admin, manager, sales] = await Promise.all([
    ensureUser('admin@zelalem.et', 'Zelalem Admin', Role.ADMIN, passwordHash),
    ensureUser('manager@zelalem.et', 'Operations Manager', Role.MANAGER, passwordHash),
    ensureUser('sales@zelalem.et', 'Field Sales Recorder', Role.SALES, passwordHash),
  ]);

  await Promise.all(
    ['Beer', 'Malt Drinks', 'Soft Drinks', 'Energy Drinks', 'Water'].map((name) =>
      prisma.category.upsert({
        where: { name },
        update: {},
        create: { name },
      }),
    ),
  );

  const categories = await prisma.category.findMany();
  const categoryMap = new Map(categories.map((category) => [category.name, category.id]));

  await Promise.all([
    prisma.account.upsert({
      where: { name: 'Cash' },
      update: {
        type: AccountType.CASH,
        currency: 'ETB',
        openingBalance: 0,
        currentBalance: 0,
      },
      create: {
        name: 'Cash',
        type: AccountType.CASH,
        currency: 'ETB',
        openingBalance: 0,
        currentBalance: 0,
      },
    }),
    prisma.account.upsert({
      where: { name: 'Bank' },
      update: {
        type: AccountType.BANK,
        currency: 'ETB',
        openingBalance: 0,
        currentBalance: 0,
      },
      create: {
        name: 'Bank',
        type: AccountType.BANK,
        currency: 'ETB',
        openingBalance: 0,
        currentBalance: 0,
      },
    }),
    prisma.account.upsert({
      where: { name: 'Mobile Money' },
      update: {
        type: AccountType.MOBILE_MONEY,
        currency: 'ETB',
        openingBalance: 0,
        currentBalance: 0,
      },
      create: {
        name: 'Mobile Money',
        type: AccountType.MOBILE_MONEY,
        currency: 'ETB',
        openingBalance: 0,
        currentBalance: 0,
      },
    }),
  ]);

  await Promise.all(
    starterSuppliers.map((supplier) =>
      prisma.supplier.upsert({
        where: { name: supplier.name },
        update: supplier,
        create: supplier,
      }),
    ),
  );

  await Promise.all(
    starterVehicles.map((vehicle) => {
      const defaultDriverId =
        vehicle.defaultDriverEmail === manager.email ? manager.id : sales.id;

      return prisma.vehicle.upsert({
        where: { plateNumber: vehicle.plateNumber },
        update: {
          name: vehicle.name,
          capacityCrates: vehicle.capacityCrates,
          defaultDriverId,
          isActive: true,
        },
        create: {
          name: vehicle.name,
          plateNumber: vehicle.plateNumber,
          capacityCrates: vehicle.capacityCrates,
          defaultDriverId,
        },
      });
    }),
  );

  await Promise.all(
    starterProducts.map((product) =>
      prisma.product.upsert({
        where: { sku: product.sku },
        update: {
          name: product.name,
          brand: product.brand,
          categoryId: categoryMap.get(product.category)!,
          bottlesPerPack: product.bottlesPerPack ?? 6,
          bottlesPerCrate: 24,
          reorderLevelBase: 0,
          stockOnHandBase: 0,
          costPrice: product.costPrice,
          sellingPrice: product.sellingPrice,
          isActive: true,
        },
        create: {
          sku: product.sku,
          name: product.name,
          brand: product.brand,
          categoryId: categoryMap.get(product.category)!,
          bottlesPerPack: product.bottlesPerPack ?? 6,
          bottlesPerCrate: 24,
          reorderLevelBase: 0,
          stockOnHandBase: 0,
          costPrice: product.costPrice,
          sellingPrice: product.sellingPrice,
        },
      }),
    ),
  );

  await prisma.auditLog.create({
    data: {
      entityType: 'seed',
      entityId: 'bootstrap',
      action: 'INITIALIZE',
      userId: admin.id,
      snapshot: {
        company: 'Zelalem Beer and Beverage Distribution',
        users: [admin.email, manager.email, sales.email],
        currency: 'ETB',
        starterProducts: starterProducts.length,
        starterSuppliers: starterSuppliers.length,
        starterVehicles: starterVehicles.length,
      },
    },
  });

  console.log(`Seed complete for ${admin.email}, ${manager.email}, and ${sales.email}`);
}

main()
  .then(async () => {
    await prisma.$disconnect();
  })
  .catch(async (error) => {
    console.error(error);
    await prisma.$disconnect();
    process.exit(1);
  });
