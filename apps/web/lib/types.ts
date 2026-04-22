export type UserRole = 'ADMIN' | 'MANAGER' | 'SALES';

export type SessionUser = {
  id: string;
  email?: string;
  fullName: string;
  role: UserRole;
  isActive?: boolean;
};

export type MetricCardData = {
  label: string;
  value: string;
  accent: 'forest' | 'ocean' | 'ember' | 'citrus';
  helper?: string;
};

export type DashboardData = {
  todaySales: number;
  todayExpenses: number;
  cashBalance: number;
  alerts: {
    lowStock: Array<{
      productId: string;
      product: string;
      availableBaseUnits: number;
      reorderLevel: number;
    }>;
    overdueInvoices: Array<{
      saleId: string;
      invoiceNumber: string;
      customer: string;
      balanceDue: number;
    }>;
    missingPrices: Array<{
      productId: string;
      product: string;
    }>;
    unpaidSalaries: Array<{
      employeeId: string;
      employee: string;
      position: string;
      status: 'ACTIVE' | 'FROZEN' | 'LEFT';
      unpaidSalaryAmount: number;
      unpaidSalaryMonths: number;
    }>;
  };
  pendingDeliveries: Array<{
    id: string;
    customer: string;
    area: string;
    status: string;
    vehicle: string;
  }>;
};

export type ProductRecord = {
  id: string;
  sku: string;
  name: string;
  brand?: string;
  stockOnHandBase: number;
  reorderLevelBase: number;
  bottlesPerPack: number;
  bottlesPerCrate: number;
  sellingPrice: number;
  sellingPriceBottle?: number | null;
  sellingPricePack?: number | null;
  sellingPriceCrate?: number | null;
  costPrice?: number;
  category?: { name: string };
};

export type CustomerRecord = {
  id: string;
  name: string;
  clientType: string;
  routeArea?: string;
};

export type AccountRecord = {
  id: string;
  name: string;
  type: string;
  currentBalance: number;
  currency?: string;
};

export type VehicleRecord = {
  id: string;
  name: string;
  plateNumber: string;
};

export type UserRecord = {
  id: string;
  email?: string;
  fullName: string;
  role: UserRole;
  isActive?: boolean;
  employee?: {
    id: string;
    position: string;
    status: 'ACTIVE' | 'FROZEN' | 'LEFT';
  } | null;
};

export type EmployeeRecord = {
  id: string;
  userId?: string | null;
  fullName: string;
  position: string;
  status: 'ACTIVE' | 'FROZEN' | 'LEFT';
  monthlySalary: number;
  hiredAt: string;
  frozenAt?: string | null;
  leftAt?: string | null;
  lastSalaryPaidAt?: string | null;
  lastSalaryPaidAmount: number;
  unpaidSalaryMonths: number;
  unpaidSalaryAmount: number;
  hasSalaryAlert: boolean;
};

export type SaleReceivable = {
  id: string;
  invoiceNumber: string;
  balanceDue: number;
  paidAmount?: number;
  subtotal?: number;
  items?: Array<{
    id: string;
    quantity: number;
    unitPrice: number;
    lineTotal: number;
    unit: string;
    product: { id: string; name: string };
  }>;
  customer: { name: string };
  dueDate?: string;
};

export type PurchaseRecord = {
  id: string;
  grnNumber: string;
  invoiceNumber?: string;
  supplier: { name: string };
  subtotal: number;
  paidAmount?: number;
  balanceDue: number;
  status: string;
  notes?: string;
  dueDate?: string;
};

export type ExpenseRecord = {
  id: string;
  category: string;
  description: string;
  amount: number;
  paidTo?: string;
  notes?: string;
  expenseDate?: string;
  createdBy?: { fullName: string; role: string };
  employee?: { id: string; fullName: string; position: string };
  account?: { name: string };
};

export type PaymentRecord = {
  id: string;
  amount: number;
  direction: string;
  method: string;
  paymentDate: string;
  account: { name: string };
  sale?: { invoiceNumber: string };
  purchase?: { grnNumber: string };
  notes?: string;
};

export type ClosingRecord = {
  id: string;
  businessDate: string;
  totalSales: number;
  totalExpenses: number;
  paymentsReceived: number;
  cashBalance: number;
  stockValue: number;
  notes?: string;
  closedBy?: { fullName: string; role: string };
};
