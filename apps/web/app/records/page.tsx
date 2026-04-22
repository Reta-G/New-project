'use client';

import { FormEvent, ReactNode, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { AccessDenied } from '../../components/access-denied';
import { SectionCard } from '../../components/section-card';
import { StatusPill } from '../../components/status-pill';
import { apiGet, apiPatch, apiPost } from '../../lib/api';
import { formatBirr } from '../../lib/format';
import { canAccessManagerArea } from '../../lib/permissions';
import { useSession } from '../../lib/session';
import { ClosingRecord, ExpenseRecord, ProductRecord, PurchaseRecord } from '../../lib/types';

type SupplierRecord = { id: string; name: string };
type StaffRecord = { id: string; fullName: string; position: string; status: string };

type StockEntry = {
  id: number;
  productId: string;
  recordType: string;
  unit: 'CRATE' | 'PACK' | 'BOTTLE';
  quantity: string;
  countedQuantity: string;
  notes: string;
};

type PurchaseDraft = {
  invoiceNumber: string;
  dueDate: string;
  notes: string;
  additionalPayment: string;
  paymentMethod: 'CASH' | 'MOBILE_MONEY' | 'BANK' | 'CREDIT';
  editReason: string;
};

type ExpenseDraft = {
  category: string;
  description: string;
  amount: string;
  paidTo: string;
  notes: string;
  paymentMethod: 'CASH' | 'MOBILE_MONEY' | 'BANK';
  editReason: string;
};

type ClosingDraft = {
  totalSales: string;
  totalExpenses: string;
  paymentsReceived: string;
  cashBalance: string;
  stockValue: string;
  notes: string;
  editReason: string;
};

type RecordSection = 'buy-stock' | 'stock-records' | 'spend-money' | 'cash-record' | 'close-day' | 'last-close';

function createStockEntry(productId?: string): StockEntry {
  return {
    id: Date.now() + Math.floor(Math.random() * 1000),
    productId: productId ?? '',
    recordType: 'DAMAGED',
    unit: 'PACK',
    quantity: '1',
    countedQuantity: '0',
    notes: '',
  };
}

function createPurchaseDraft(purchase: PurchaseRecord): PurchaseDraft {
  return {
    invoiceNumber: purchase.invoiceNumber ?? '',
    dueDate: purchase.dueDate ? purchase.dueDate.slice(0, 10) : '',
    notes: purchase.notes ?? '',
    additionalPayment: '',
    paymentMethod: 'CREDIT',
    editReason: '',
  };
}

function createExpenseDraft(expense: ExpenseRecord): ExpenseDraft {
  return {
    category: expense.category,
    description: expense.description,
    amount: String(expense.amount),
    paidTo: expense.paidTo ?? '',
    notes: expense.notes ?? '',
    paymentMethod: 'CASH',
    editReason: '',
  };
}

function createClosingDraft(closing: ClosingRecord): ClosingDraft {
  return {
    totalSales: String(closing.totalSales),
    totalExpenses: String(closing.totalExpenses),
    paymentsReceived: String(closing.paymentsReceived),
    cashBalance: String(closing.cashBalance),
    stockValue: String(closing.stockValue),
    notes: closing.notes ?? '',
    editReason: '',
  };
}

function formatStockUnits(product: ProductRecord, baseUnits: number) {
  if (product.bottlesPerPack <= 1) {
    return `${baseUnits} bottles`;
  }

  const packs = Math.floor(baseUnits / product.bottlesPerPack);
  const bottles = baseUnits % product.bottlesPerPack;

  if (!packs) {
    return `${bottles} bottles`;
  }

  if (!bottles) {
    return `${packs} packs`;
  }

  return `${packs} packs + ${bottles} bottles`;
}

function FieldStack({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="grid gap-2 text-sm font-medium text-ink">
      <span>{label}</span>
      {children}
    </label>
  );
}

function StockRecordFields({
  products,
  entry,
  index,
  onChange,
  onRemove,
}: {
  products: ProductRecord[];
  entry: StockEntry;
  index: number;
  onChange: (id: number, updates: Partial<StockEntry>) => void;
  onRemove?: (id: number) => void;
}) {
  const selectedProduct = products.find((product) => product.id === entry.productId) ?? products[0];

  return (
    <div className="grid gap-4 rounded-3xl border border-stone-200/70 bg-stone-50/70 p-4">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm font-semibold text-ink">
          {index === 0 ? 'Stock record form' : `Stock record ${index + 1}`}
        </p>
        {onRemove ? (
          <button
            type="button"
            onClick={() => onRemove(entry.id)}
            className="rounded-full border border-stone-200 px-3 py-1 text-xs font-semibold text-ink"
          >
            Remove
          </button>
        ) : null}
      </div>

      <FieldStack label="Product">
        <select
          value={entry.productId}
          onChange={(event) => onChange(entry.id, { productId: event.target.value })}
          className="rounded-2xl border border-stone-200 bg-stone-50 px-4 py-3 text-base"
        >
          {products.map((product) => (
            <option key={product.id} value={product.id}>
              {product.name}
            </option>
          ))}
        </select>
      </FieldStack>
      {selectedProduct ? (
        <p className="text-sm text-slate-600">
          Current stock: {formatStockUnits(selectedProduct, selectedProduct.stockOnHandBase)}
        </p>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2">
        <FieldStack label="Stock type">
          <select
            value={entry.recordType}
            onChange={(event) => onChange(entry.id, { recordType: event.target.value })}
            className="rounded-2xl border border-stone-200 bg-stone-50 px-4 py-3 text-base"
          >
            <option value="GOOD">Received from branch / added stock</option>
            <option value="DAMAGED">Damaged item</option>
            <option value="EMPTY">Empty bottle return</option>
            <option value="UNSOLD">Unsold item return</option>
            <option value="LOST">Lost item</option>
            <option value="COUNT">Full stock count</option>
          </select>
        </FieldStack>

        <FieldStack label="Unit">
          <select
            value={entry.unit}
            onChange={(event) => onChange(entry.id, { unit: event.target.value as StockEntry['unit'] })}
            className="rounded-2xl border border-stone-200 bg-stone-50 px-4 py-3 text-base"
          >
            <option value="CRATE">Crate</option>
            <option value="PACK">Pack</option>
            <option value="BOTTLE">Bottle</option>
          </select>
        </FieldStack>

        <FieldStack label={entry.recordType === 'COUNT' ? 'Counted quantity' : 'Quantity'}>
          {entry.recordType === 'COUNT' ? (
            <input
              type="number"
              min="0"
              value={entry.countedQuantity}
              onChange={(event) => onChange(entry.id, { countedQuantity: event.target.value })}
              placeholder="Counted qty"
              className="rounded-2xl border border-stone-200 bg-stone-50 px-4 py-3 text-base"
            />
          ) : (
            <input
              type="number"
              min="1"
              value={entry.quantity}
              onChange={(event) => onChange(entry.id, { quantity: event.target.value })}
              placeholder="Qty"
              className="rounded-2xl border border-stone-200 bg-stone-50 px-4 py-3 text-base"
            />
          )}
        </FieldStack>
      </div>

      <FieldStack label="Reason">
        <input
          value={entry.notes}
          onChange={(event) => onChange(entry.id, { notes: event.target.value })}
          placeholder="Reason (only if needed)"
          className="rounded-2xl border border-stone-200 bg-stone-50 px-4 py-3 text-base"
        />
      </FieldStack>
    </div>
  );
}

export default function RecordsPage() {
  const searchParams = useSearchParams();
  const { user, loading } = useSession();
  const [products, setProducts] = useState<ProductRecord[]>([]);
  const [suppliers, setSuppliers] = useState<SupplierRecord[]>([]);
  const [staffMembers, setStaffMembers] = useState<StaffRecord[]>([]);
  const [purchases, setPurchases] = useState<PurchaseRecord[]>([]);
  const [expenses, setExpenses] = useState<ExpenseRecord[]>([]);
  const [closings, setClosings] = useState<ClosingRecord[]>([]);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [stockEntries, setStockEntries] = useState<StockEntry[]>([createStockEntry()]);
  const [procurementProductId, setProcurementProductId] = useState('');
  const [editingPurchaseId, setEditingPurchaseId] = useState<string | null>(null);
  const [editingExpenseId, setEditingExpenseId] = useState<string | null>(null);
  const [editingClosingId, setEditingClosingId] = useState<string | null>(null);
  const [purchaseDrafts, setPurchaseDrafts] = useState<Record<string, PurchaseDraft>>({});
  const [expenseDrafts, setExpenseDrafts] = useState<Record<string, ExpenseDraft>>({});
  const [closingDrafts, setClosingDrafts] = useState<Record<string, ClosingDraft>>({});
  const [expenseCategory, setExpenseCategory] = useState('FUEL');
  const [activeSection, setActiveSection] = useState<RecordSection>('buy-stock');
  const focusMode = searchParams.get('focus');
  const focusedProductId = searchParams.get('productId');

  useEffect(() => {
    if (!canAccessManagerArea(user?.role)) {
      return;
    }

    apiGet<ProductRecord[]>('/inventory/products')
      .then(setProducts)
      .catch((fetchError) => setError(fetchError instanceof Error ? fetchError.message : 'Unable to load products'));
    apiGet<SupplierRecord[]>('/procurement/suppliers')
      .then(setSuppliers)
      .catch((fetchError) => setError(fetchError instanceof Error ? fetchError.message : 'Unable to load suppliers'));
    apiGet<StaffRecord[]>('/auth/staff')
      .then(setStaffMembers)
      .catch(() => {});
    apiGet<PurchaseRecord[]>('/procurement/purchases')
      .then(setPurchases)
      .catch((fetchError) => setError(fetchError instanceof Error ? fetchError.message : 'Unable to load purchases'));
    apiGet<ExpenseRecord[]>('/expenses')
      .then(setExpenses)
      .catch((fetchError) => setError(fetchError instanceof Error ? fetchError.message : 'Unable to load expenses'));
    apiGet<ClosingRecord[]>('/closing')
      .then(setClosings)
      .catch((fetchError) => setError(fetchError instanceof Error ? fetchError.message : 'Unable to load closings'));
  }, [user?.role]);

  useEffect(() => {
    if (!products.length) {
      return;
    }

    setStockEntries((current) =>
      current.map((entry) =>
        entry.productId ? entry : { ...entry, productId: products[0].id },
      ),
    );
  }, [products]);

  useEffect(() => {
    if (!products.length) {
      return;
    }

    setProcurementProductId((current) => {
      if (focusedProductId && products.some((product) => product.id === focusedProductId)) {
        return focusedProductId;
      }

      if (current && products.some((product) => product.id === current)) {
        return current;
      }

      return products[0].id;
    });
  }, [focusedProductId, products]);

  useEffect(() => {
    if (focusMode === 'buy-stock') {
      setActiveSection('buy-stock');
    }
  }, [focusMode]);

  if (!loading && !canAccessManagerArea(user?.role)) {
    return <AccessDenied message="Only Admin and Manager can use buy stock, stock count, spending, money movement, and close day pages." />;
  }

  async function submitProcurement(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    await apiPost('/procurement/purchases', {
      supplierId: form.get('supplierId'),
      invoiceNumber: form.get('invoiceNumber') || undefined,
      paidAmount: Number(form.get('paidAmount')),
      paymentMethod: form.get('paymentMethod'),
      items: [
        {
          productId: procurementProductId || form.get('productId'),
          unit: form.get('unit'),
          quantity: Number(form.get('quantity')),
          unitCost: Number(form.get('unitCost')),
        },
      ],
    });
    setMessage('Stock buy saved.');
    apiGet<PurchaseRecord[]>('/procurement/purchases').then(setPurchases).catch(() => {});
    formElement.reset();
  }

  async function submitInventory(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    for (const entry of stockEntries) {
      await apiPost('/inventory/reconcile', {
        productId: entry.productId,
        recordType: entry.recordType,
        unit: entry.unit,
        quantity: entry.recordType === 'COUNT' ? undefined : Number(entry.quantity),
        countedQuantity: entry.recordType === 'COUNT' ? Number(entry.countedQuantity) : undefined,
        notes: entry.notes || undefined,
      });
    }

    setMessage(stockEntries.length > 1 ? 'Stock records saved.' : 'Stock record saved.');
    apiGet<ProductRecord[]>('/inventory/products').then(setProducts).catch(() => {});
    setStockEntries([createStockEntry(products[0]?.id)]);
  }

  function updateStockEntry(id: number, updates: Partial<StockEntry>) {
    setStockEntries((current) =>
      current.map((entry) => (entry.id === id ? { ...entry, ...updates } : entry)),
    );
  }

  function addStockEntry() {
    setStockEntries((current) => [...current, createStockEntry(products[0]?.id)]);
  }

  function removeStockEntry(id: number) {
    setStockEntries((current) =>
      current.length === 1 ? current : current.filter((entry) => entry.id !== id),
    );
  }

  function openPurchaseEdit(purchase: PurchaseRecord) {
    setEditingPurchaseId(purchase.id);
    setPurchaseDrafts((current) => ({
      ...current,
      [purchase.id]: current[purchase.id] ?? createPurchaseDraft(purchase),
    }));
  }

  function openExpenseEdit(expense: ExpenseRecord) {
    setEditingExpenseId(expense.id);
    setExpenseDrafts((current) => ({
      ...current,
      [expense.id]: current[expense.id] ?? createExpenseDraft(expense),
    }));
  }

  function openClosingEdit(closing: ClosingRecord) {
    setEditingClosingId(closing.id);
    setClosingDrafts((current) => ({
      ...current,
      [closing.id]: current[closing.id] ?? createClosingDraft(closing),
    }));
  }

  async function submitExpense(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    if (form.get('category') === 'SALARY' && !form.get('employeeId')) {
      setError('Choose the employee before saving salary.');
      return;
    }
    await apiPost('/expenses', {
      category: form.get('category'),
      description: form.get('description'),
      amount: Number(form.get('amount')),
      employeeId: form.get('category') === 'SALARY' ? form.get('employeeId') || undefined : undefined,
      paidTo: form.get('category') === 'SALARY' ? undefined : form.get('paidTo') || undefined,
      paymentMethod: form.get('paymentMethod'),
    });
    setMessage('Spend record saved.');
    apiGet<ExpenseRecord[]>('/expenses').then(setExpenses).catch(() => {});
    formElement.reset();
    setExpenseCategory('FUEL');
  }

  async function submitCashFlow(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    await apiPost('/accounting/payments', {
      direction: form.get('direction'),
      method: form.get('method'),
      amount: Number(form.get('amount')),
      saleId: form.get('saleId') || undefined,
      purchaseId: form.get('purchaseId') || undefined,
      reference: form.get('reference') || undefined,
    });
    setMessage('Money movement saved.');
    formElement.reset();
  }

  async function submitClosing(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    await apiPost(`/closing?date=${form.get('date')}`, {});
    setMessage('Day closed.');
    apiGet<ClosingRecord[]>('/closing').then(setClosings).catch(() => {});
  }

  async function editPurchase(id: string) {
    const draft = purchaseDrafts[id];
    if (!draft?.editReason.trim()) {
      setError('Write the reason before saving the stock buy change.');
      return;
    }

    await apiPatch(`/procurement/purchases/${id}`, {
      invoiceNumber: draft.invoiceNumber || undefined,
      dueDate: draft.dueDate || undefined,
      notes: draft.notes || undefined,
      additionalPayment: draft.additionalPayment ? Number(draft.additionalPayment) : 0,
      paymentMethod: draft.paymentMethod,
      editReason: draft.editReason,
    });
    setMessage('Stock buy change saved.');
    setEditingPurchaseId(null);
    apiGet<PurchaseRecord[]>('/procurement/purchases').then(setPurchases).catch(() => {});
  }

  async function editExpense(id: string) {
    const draft = expenseDrafts[id];
    if (!draft?.editReason.trim()) {
      setError('Write the reason before saving the spend change.');
      return;
    }

    await apiPatch(`/expenses/${id}`, {
      category: draft.category,
      description: draft.description,
      amount: Number(draft.amount),
      paidTo: draft.paidTo || undefined,
      notes: draft.notes || undefined,
      paymentMethod: draft.paymentMethod,
      editReason: draft.editReason,
    });
    setMessage('Spend change saved.');
    setEditingExpenseId(null);
    apiGet<ExpenseRecord[]>('/expenses').then(setExpenses).catch(() => {});
  }

  async function editClosing(id: string) {
    const draft = closingDrafts[id];
    if (!draft?.editReason.trim()) {
      setError('Write the reason before saving the close day change.');
      return;
    }

    await apiPatch(`/closing/${id}`, {
      totalSales: Number(draft.totalSales),
      totalExpenses: Number(draft.totalExpenses),
      paymentsReceived: Number(draft.paymentsReceived),
      cashBalance: Number(draft.cashBalance),
      stockValue: Number(draft.stockValue),
      notes: draft.notes || undefined,
      editReason: draft.editReason,
    });
    setMessage('Day close change saved.');
    setEditingClosingId(null);
    apiGet<ClosingRecord[]>('/closing').then(setClosings).catch(() => {});
  }

  return (
    <div className="space-y-6">
      <section className="hero-records rounded-[32px] p-6 text-white shadow-card sm:p-8">
        <p className="text-xs uppercase tracking-[0.28em] text-white/70">Daily Records</p>
        <h2 className="font-display mt-3 text-3xl font-semibold sm:text-4xl">
          Save daily work with short and simple forms.
        </h2>
        <p className="mt-4 max-w-3xl text-sm text-white/80">
          This page is for stock buy, stock count, spending, money in or out, and close day.
        </p>
      </section>

      {message ? <p className="rounded-2xl bg-white/80 px-4 py-3 text-sm text-ink shadow-card">{message}</p> : null}
      {error ? <p className="rounded-2xl bg-rose-50 px-4 py-3 text-sm text-rose-700 shadow-card">{error}</p> : null}
      <div className="overflow-x-auto">
        <div className="flex min-w-max gap-3">
        {[
          ['buy-stock', 'From supplier'],
          ['stock-records', 'Add stock details'],
          ['spend-money', 'Daily cost'],
          ['cash-record', 'Simple cash record'],
          ['close-day', 'Finish today'],
          ['last-close', 'Today last close'],
        ].map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setActiveSection(id as RecordSection)}
            className={`shrink-0 rounded-2xl px-4 py-3 text-left font-semibold shadow-card transition ${
              activeSection === id ? 'bg-forest text-white' : 'bg-white text-ink hover:bg-stone-100'
            } text-[11px] sm:text-xs lg:text-sm`}
          >
            {label}
          </button>
        ))}
        </div>
      </div>

      <div className="grid min-w-0 gap-6 2xl:grid-cols-2">
        <div
          id="buy-stock-target"
          className={`${focusMode === 'buy-stock' ? 'scroll-mt-24 rounded-[28px] ring-2 ring-amber-200 ring-offset-2 ring-offset-transparent' : 'scroll-mt-24'} ${activeSection === 'buy-stock' ? 'block' : 'hidden'}`}
        >
        <SectionCard title="Buy Stock" kicker="From supplier">
          {!suppliers.length || !products.length ? (
            <p className="text-sm text-slate-600">Add at least one supplier and one product before recording stock buy.</p>
          ) : null}
          <form className="grid min-w-0 gap-4" onSubmit={submitProcurement}>
            <div className="grid gap-4 sm:grid-cols-2">
              <FieldStack label="Supplier">
                <select name="supplierId" disabled={!suppliers.length} className="rounded-2xl border border-stone-200 bg-stone-50 px-4 py-3 text-base disabled:opacity-60">
                  {suppliers.map((supplier) => (
                    <option key={supplier.id} value={supplier.id}>
                      {supplier.name}
                    </option>
                  ))}
                </select>
              </FieldStack>
              <FieldStack label="Bill number">
                <input
                  name="invoiceNumber"
                  placeholder="Bill no. (optional)"
                  className="rounded-2xl border border-stone-200 bg-stone-50 px-4 py-3 text-base"
                />
              </FieldStack>
            </div>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <FieldStack label="Product">
                <select
                  name="productId"
                  value={procurementProductId}
                  onChange={(event) => setProcurementProductId(event.target.value)}
                  disabled={!products.length}
                  className="rounded-2xl border border-stone-200 bg-stone-50 px-4 py-3 text-base disabled:opacity-60"
                >
                  {products.map((product) => (
                    <option key={product.id} value={product.id}>
                      {product.name}
                    </option>
                  ))}
                </select>
              </FieldStack>
              <FieldStack label="Unit">
                <select name="unit" defaultValue="CRATE" className="rounded-2xl border border-stone-200 bg-stone-50 px-4 py-3 text-base">
                  <option value="CRATE">Crate</option>
                  <option value="PACK">Pack</option>
                  <option value="BOTTLE">Bottle</option>
                </select>
              </FieldStack>
              <FieldStack label="Quantity">
                <input name="quantity" type="number" min="1" defaultValue="10" className="rounded-2xl border border-stone-200 bg-stone-50 px-4 py-3 text-base" />
              </FieldStack>
              <FieldStack label="Unit cost">
                <input name="unitCost" type="number" min="0" defaultValue="1200" className="rounded-2xl border border-stone-200 bg-stone-50 px-4 py-3 text-base" />
              </FieldStack>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <FieldStack label="Paid now">
                <input name="paidAmount" type="number" min="0" defaultValue="0" placeholder="Paid now" className="rounded-2xl border border-stone-200 bg-stone-50 px-4 py-3 text-base" />
              </FieldStack>
              <FieldStack label="Payment method">
                <select name="paymentMethod" defaultValue="CREDIT" className="rounded-2xl border border-stone-200 bg-stone-50 px-4 py-3 text-base">
                  <option value="CREDIT">Credit</option>
                  <option value="CASH">Cash</option>
                  <option value="MOBILE_MONEY">Telebirr</option>
                  <option value="BANK">Bank</option>
                </select>
              </FieldStack>
            </div>
            <button className="w-full rounded-full bg-forest px-6 py-3 text-sm font-semibold text-white sm:w-auto">Save stock buy</button>
          </form>
          <div className="mt-5 hidden space-y-3">
            {purchases.length ? purchases.slice(0, 3).map((purchase) => (
              <div key={purchase.id} className="rounded-2xl bg-stone-50 px-4 py-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="font-medium text-ink">{purchase.grnNumber}</p>
                    <p className="text-sm text-slate-600">{purchase.supplier.name}</p>
                    <p className="text-sm text-slate-600">{formatBirr(Number(purchase.subtotal))}</p>
                    <p className="text-sm text-slate-600">Balance left {formatBirr(Number(purchase.balanceDue))}</p>
                  </div>
                  <button type="button" onClick={() => openPurchaseEdit(purchase)} className="rounded-full border border-stone-200 px-3 py-1 text-xs font-semibold text-ink">
                    Edit
                  </button>
                </div>
                {editingPurchaseId === purchase.id ? (
                  <div className="mt-4 grid gap-3 border-t border-stone-200 pt-4">
                    <div className="grid gap-3 sm:grid-cols-2">
                      <FieldStack label="Bill number">
                        <input
                          value={purchaseDrafts[purchase.id]?.invoiceNumber ?? ''}
                          onChange={(event) =>
                            setPurchaseDrafts((current) => ({
                              ...current,
                              [purchase.id]: {
                                ...(current[purchase.id] ?? createPurchaseDraft(purchase)),
                                invoiceNumber: event.target.value,
                              },
                            }))
                          }
                          placeholder="Bill no."
                          className="rounded-2xl border border-stone-200 bg-white px-4 py-3 text-sm"
                        />
                      </FieldStack>
                      <FieldStack label="Due date">
                        <input
                          type="date"
                          value={purchaseDrafts[purchase.id]?.dueDate ?? ''}
                          onChange={(event) =>
                            setPurchaseDrafts((current) => ({
                              ...current,
                              [purchase.id]: {
                                ...(current[purchase.id] ?? createPurchaseDraft(purchase)),
                                dueDate: event.target.value,
                              },
                            }))
                          }
                          className="rounded-2xl border border-stone-200 bg-white px-4 py-3 text-sm"
                        />
                      </FieldStack>
                    </div>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <FieldStack label="Additional payment">
                        <input
                          type="number"
                          min="0"
                          value={purchaseDrafts[purchase.id]?.additionalPayment ?? ''}
                          onChange={(event) =>
                            setPurchaseDrafts((current) => ({
                              ...current,
                              [purchase.id]: {
                                ...(current[purchase.id] ?? createPurchaseDraft(purchase)),
                                additionalPayment: event.target.value,
                              },
                            }))
                          }
                          placeholder="Additional payment"
                          className="rounded-2xl border border-stone-200 bg-white px-4 py-3 text-sm"
                        />
                      </FieldStack>
                      <FieldStack label="Payment method">
                        <select
                          value={purchaseDrafts[purchase.id]?.paymentMethod ?? 'CREDIT'}
                          onChange={(event) =>
                            setPurchaseDrafts((current) => ({
                              ...current,
                              [purchase.id]: {
                                ...(current[purchase.id] ?? createPurchaseDraft(purchase)),
                                paymentMethod: event.target.value as PurchaseDraft['paymentMethod'],
                              },
                            }))
                          }
                          className="rounded-2xl border border-stone-200 bg-white px-4 py-3 text-sm"
                        >
                          <option value="CREDIT">Credit</option>
                          <option value="CASH">Cash</option>
                          <option value="MOBILE_MONEY">Telebirr</option>
                          <option value="BANK">Bank</option>
                        </select>
                      </FieldStack>
                    </div>
                    <FieldStack label="Notes">
                      <input
                        value={purchaseDrafts[purchase.id]?.notes ?? ''}
                        onChange={(event) =>
                          setPurchaseDrafts((current) => ({
                            ...current,
                            [purchase.id]: {
                              ...(current[purchase.id] ?? createPurchaseDraft(purchase)),
                              notes: event.target.value,
                            },
                          }))
                        }
                        placeholder="Notes"
                        className="rounded-2xl border border-stone-200 bg-white px-4 py-3 text-sm"
                      />
                    </FieldStack>
                    <FieldStack label="Why edited">
                      <input
                        value={purchaseDrafts[purchase.id]?.editReason ?? ''}
                        onChange={(event) =>
                          setPurchaseDrafts((current) => ({
                            ...current,
                            [purchase.id]: {
                              ...(current[purchase.id] ?? createPurchaseDraft(purchase)),
                              editReason: event.target.value,
                            },
                          }))
                        }
                        placeholder="Why edited?"
                        className="rounded-2xl border border-stone-200 bg-white px-4 py-3 text-sm"
                      />
                    </FieldStack>
                    <div className="flex flex-col gap-3 sm:flex-row">
                      <button type="button" onClick={() => editPurchase(purchase.id)} className="rounded-full bg-forest px-4 py-3 text-sm font-semibold text-white">
                        Save change
                      </button>
                      <button type="button" onClick={() => setEditingPurchaseId(null)} className="rounded-full border border-stone-200 px-4 py-3 text-sm font-semibold text-ink">
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : null}
              </div>
            )) : <p className="text-sm text-slate-600">No stock buy records yet.</p>}
          </div>
        </SectionCard>
        </div>

        <div id="stock-records-target" className={`scroll-mt-24 ${activeSection === 'stock-records' ? 'block' : 'hidden'}`}>
        <SectionCard title="Stock Records" kicker="Add stock details">
          {!products.length ? <p className="mb-4 text-sm text-slate-600">Add products first before recording stock details.</p> : null}
          <p className="mb-4 text-sm text-slate-600">
            Use this card for returns, damage, stock count, or items received from another branch. Stock bought from a supplier is already added through Buy Stock.
          </p>
          <form className="space-y-4" onSubmit={submitInventory}>
            {stockEntries.map((entry, index) => (
              <StockRecordFields
                key={entry.id}
                products={products}
                entry={entry}
                index={index}
                onChange={updateStockEntry}
                onRemove={stockEntries.length > 1 ? removeStockEntry : undefined}
              />
            ))}
            <button
              type="button"
              onClick={addStockEntry}
              disabled={!products.length}
              className="w-full rounded-full border border-stone-200 px-6 py-3 text-sm font-semibold text-ink sm:w-auto"
            >
              Add stock record
            </button>
            <button disabled={!products.length} className="w-full rounded-full bg-forest px-6 py-3 text-sm font-semibold text-white disabled:opacity-60 sm:w-auto">
              Save stock records
            </button>
          </form>
        </SectionCard>
        </div>

        <div id="spend-money-target" className={`scroll-mt-24 ${activeSection === 'spend-money' ? 'block' : 'hidden'}`}>
        <SectionCard title="Spend Money" kicker="Daily cost">
          <form className="grid min-w-0 gap-4" onSubmit={submitExpense}>
            <div className="grid gap-4 sm:grid-cols-2">
              <FieldStack label="Expense type">
                <select name="category" value={expenseCategory} onChange={(event) => setExpenseCategory(event.target.value)} className="rounded-2xl border border-stone-200 bg-stone-50 px-4 py-3 text-base">
                  <option value="FUEL">Fuel</option>
                  <option value="MAINTENANCE">Maintenance</option>
                  <option value="SALARY">Salary</option>
                  <option value="DAILY_WAGE">Daily work pay</option>
                  <option value="OPERATIONS">Business cost</option>
                  <option value="MISC">Other</option>
                </select>
              </FieldStack>
              <FieldStack label="Amount">
                <input name="amount" type="number" min="0" defaultValue="0" placeholder="Amount" className="rounded-2xl border border-stone-200 bg-stone-50 px-4 py-3 text-base" />
              </FieldStack>
            </div>
            <FieldStack label="Description">
              <input
                name="description"
                placeholder={expenseCategory === 'SALARY' ? 'Salary detail' : 'What was paid for?'}
                className="rounded-2xl border border-stone-200 bg-stone-50 px-4 py-3 text-base"
              />
            </FieldStack>
            <div className="grid gap-4 sm:grid-cols-2">
              {expenseCategory === 'SALARY' ? (
                <FieldStack label="Employee name and position">
                  <select name="employeeId" disabled={!staffMembers.length} className="rounded-2xl border border-stone-200 bg-stone-50 px-4 py-3 text-base disabled:opacity-60">
                    {staffMembers.length ? staffMembers.map((staff) => (
                      <option key={staff.id} value={staff.id}>
                        {staff.fullName} - {staff.position}
                      </option>
                    )) : <option value="">No active employees yet</option>}
                  </select>
                </FieldStack>
              ) : (
                <FieldStack label="Paid to">
                  <input name="paidTo" placeholder="Paid to (optional)" className="rounded-2xl border border-stone-200 bg-stone-50 px-4 py-3 text-base" />
                </FieldStack>
              )}
              <FieldStack label="Payment method">
                <select name="paymentMethod" defaultValue="CASH" className="rounded-2xl border border-stone-200 bg-stone-50 px-4 py-3 text-base">
                  <option value="CASH">Cash</option>
                  <option value="MOBILE_MONEY">Telebirr</option>
                  <option value="BANK">Bank</option>
                </select>
              </FieldStack>
            </div>
            <button className="w-full rounded-full bg-forest px-6 py-3 text-sm font-semibold text-white sm:w-auto">Save spend</button>
          </form>
          <div className="mt-5 hidden space-y-3">
            {expenses.length ? expenses.slice(0, 3).map((expense) => (
              <div key={expense.id} className="rounded-2xl bg-stone-50 px-4 py-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="font-medium text-ink">{expense.description}</p>
                    <p className="text-sm text-slate-600">{expense.category}</p>
                    <p className="text-sm text-slate-600">{formatBirr(Number(expense.amount))}</p>
                  </div>
                  <button type="button" onClick={() => openExpenseEdit(expense)} className="rounded-full border border-stone-200 px-3 py-1 text-xs font-semibold text-ink">
                    Edit
                  </button>
                </div>
                {editingExpenseId === expense.id ? (
                  <div className="mt-4 grid gap-3 border-t border-stone-200 pt-4">
                    <div className="grid gap-3 sm:grid-cols-2">
                      <FieldStack label="Expense type">
                      <select
                        value={expenseDrafts[expense.id]?.category ?? expense.category}
                        onChange={(event) =>
                          setExpenseDrafts((current) => ({
                            ...current,
                            [expense.id]: {
                              ...(current[expense.id] ?? createExpenseDraft(expense)),
                              category: event.target.value,
                            },
                          }))
                        }
                        className="rounded-2xl border border-stone-200 bg-white px-4 py-3 text-sm"
                      >
                        <option value="FUEL">Fuel</option>
                        <option value="MAINTENANCE">Maintenance</option>
                        <option value="SALARY">Salary</option>
                        <option value="DAILY_WAGE">Daily work pay</option>
                        <option value="OPERATIONS">Business cost</option>
                        <option value="MISC">Other</option>
                      </select>
                      </FieldStack>
                      <FieldStack label="Amount">
                      <input
                        type="number"
                        min="0"
                        value={expenseDrafts[expense.id]?.amount ?? String(expense.amount)}
                        onChange={(event) =>
                          setExpenseDrafts((current) => ({
                            ...current,
                            [expense.id]: {
                              ...(current[expense.id] ?? createExpenseDraft(expense)),
                              amount: event.target.value,
                            },
                          }))
                        }
                        placeholder="Amount"
                        className="rounded-2xl border border-stone-200 bg-white px-4 py-3 text-sm"
                      />
                      </FieldStack>
                    </div>
                    <FieldStack label="Description">
                    <input
                      value={expenseDrafts[expense.id]?.description ?? expense.description}
                      onChange={(event) =>
                        setExpenseDrafts((current) => ({
                          ...current,
                          [expense.id]: {
                            ...(current[expense.id] ?? createExpenseDraft(expense)),
                            description: event.target.value,
                          },
                        }))
                      }
                      placeholder="Description"
                      className="rounded-2xl border border-stone-200 bg-white px-4 py-3 text-sm"
                    />
                    </FieldStack>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <FieldStack label="Paid to">
                      <input
                        value={expenseDrafts[expense.id]?.paidTo ?? ''}
                        onChange={(event) =>
                          setExpenseDrafts((current) => ({
                            ...current,
                            [expense.id]: {
                              ...(current[expense.id] ?? createExpenseDraft(expense)),
                              paidTo: event.target.value,
                            },
                          }))
                        }
                        placeholder="Paid to"
                        className="rounded-2xl border border-stone-200 bg-white px-4 py-3 text-sm"
                      />
                      </FieldStack>
                      <FieldStack label="Payment method">
                      <select
                        value={expenseDrafts[expense.id]?.paymentMethod ?? 'CASH'}
                        onChange={(event) =>
                          setExpenseDrafts((current) => ({
                            ...current,
                            [expense.id]: {
                              ...(current[expense.id] ?? createExpenseDraft(expense)),
                              paymentMethod: event.target.value as ExpenseDraft['paymentMethod'],
                            },
                          }))
                        }
                        className="rounded-2xl border border-stone-200 bg-white px-4 py-3 text-sm"
                      >
                        <option value="CASH">Cash</option>
                        <option value="MOBILE_MONEY">Telebirr</option>
                        <option value="BANK">Bank</option>
                      </select>
                      </FieldStack>
                    </div>
                    <FieldStack label="Notes">
                    <input
                      value={expenseDrafts[expense.id]?.notes ?? ''}
                      onChange={(event) =>
                        setExpenseDrafts((current) => ({
                          ...current,
                          [expense.id]: {
                            ...(current[expense.id] ?? createExpenseDraft(expense)),
                            notes: event.target.value,
                          },
                        }))
                      }
                      placeholder="Notes"
                      className="rounded-2xl border border-stone-200 bg-white px-4 py-3 text-sm"
                    />
                    </FieldStack>
                    <FieldStack label="Why edited">
                    <input
                      value={expenseDrafts[expense.id]?.editReason ?? ''}
                      onChange={(event) =>
                        setExpenseDrafts((current) => ({
                          ...current,
                          [expense.id]: {
                            ...(current[expense.id] ?? createExpenseDraft(expense)),
                            editReason: event.target.value,
                          },
                        }))
                      }
                      placeholder="Why edited?"
                      className="rounded-2xl border border-stone-200 bg-white px-4 py-3 text-sm"
                    />
                    </FieldStack>
                    <div className="flex flex-col gap-3 sm:flex-row">
                      <button type="button" onClick={() => editExpense(expense.id)} className="rounded-full bg-forest px-4 py-3 text-sm font-semibold text-white">
                        Save change
                      </button>
                      <button type="button" onClick={() => setEditingExpenseId(null)} className="rounded-full border border-stone-200 px-4 py-3 text-sm font-semibold text-ink">
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : null}
              </div>
            )) : <p className="text-sm text-slate-600">No spend records yet.</p>}
          </div>
        </SectionCard>
        </div>

        <div id="cash-record-target" className={`scroll-mt-24 ${activeSection === 'cash-record' ? 'block' : 'hidden'}`}>
        <SectionCard title="Money In / Out" kicker="Simple cash record">
          <form className="grid min-w-0 gap-4" onSubmit={submitCashFlow}>
            <div className="grid gap-4 sm:grid-cols-2">
              <FieldStack label="Direction">
                <select name="direction" defaultValue="INBOUND" className="rounded-2xl border border-stone-200 bg-stone-50 px-4 py-3 text-base">
                  <option value="INBOUND">Money in</option>
                  <option value="OUTBOUND">Money out</option>
                </select>
              </FieldStack>
              <FieldStack label="Payment method">
                <select name="method" defaultValue="CASH" className="rounded-2xl border border-stone-200 bg-stone-50 px-4 py-3 text-base">
                  <option value="CASH">Cash</option>
                  <option value="MOBILE_MONEY">Telebirr</option>
                  <option value="BANK">Bank</option>
                </select>
              </FieldStack>
            </div>
            <FieldStack label="Amount">
              <input name="amount" type="number" min="0" defaultValue="0" className="rounded-2xl border border-stone-200 bg-stone-50 px-4 py-3 text-base" />
            </FieldStack>
            <div className="grid gap-4 sm:grid-cols-2">
              <FieldStack label="Sale number">
                <input name="saleId" placeholder="Sale no. (optional)" className="rounded-2xl border border-stone-200 bg-stone-50 px-4 py-3 text-base" />
              </FieldStack>
              <FieldStack label="Buy number">
                <input name="purchaseId" placeholder="Buy no. (optional)" className="rounded-2xl border border-stone-200 bg-stone-50 px-4 py-3 text-base" />
              </FieldStack>
            </div>
            <FieldStack label="Reference number">
              <input name="reference" placeholder="Reference no. (optional)" className="rounded-2xl border border-stone-200 bg-stone-50 px-4 py-3 text-base" />
            </FieldStack>
            <button className="w-full rounded-full bg-forest px-6 py-3 text-sm font-semibold text-white sm:w-auto">Save money record</button>
          </form>
        </SectionCard>
        </div>
      </div>

      <div className="grid min-w-0 gap-6 2xl:grid-cols-[1.1fr_0.9fr]">
        <div id="close-day-target" className={`scroll-mt-24 ${activeSection === 'close-day' ? 'block' : 'hidden'}`}>
        <SectionCard title="Close Day" kicker="Finish today">
          <form className="grid min-w-0 gap-4" onSubmit={submitClosing}>
            <FieldStack label="Business date">
              <input name="date" type="date" defaultValue={new Date().toISOString().slice(0, 10)} className="rounded-2xl border border-stone-200 bg-stone-50 px-4 py-3 text-base" />
            </FieldStack>
            <button className="w-full rounded-full bg-[#123751] px-6 py-3 text-sm font-semibold text-white sm:w-auto">Close today</button>
          </form>
          <div className="mt-5 space-y-3">
            {closings.length ? closings.slice(0, 3).map((closing) => (
              <div key={closing.id} className="rounded-2xl bg-stone-50 px-4 py-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="font-medium text-ink">{closing.businessDate.slice(0, 10)}</p>
                    <p className="text-sm text-slate-600">Sales {formatBirr(Number(closing.totalSales))}</p>
                    <p className="text-sm text-slate-600">Cash {formatBirr(Number(closing.cashBalance))}</p>
                  </div>
                  <button type="button" onClick={() => openClosingEdit(closing)} className="rounded-full border border-stone-200 px-3 py-1 text-xs font-semibold text-ink">
                    Edit
                  </button>
                </div>
                {editingClosingId === closing.id ? (
                  <div className="mt-4 grid gap-3 border-t border-stone-200 pt-4">
                    <div className="grid gap-3 sm:grid-cols-2">
                      <FieldStack label="Total sales">
                      <input
                        type="number"
                        min="0"
                        value={closingDrafts[closing.id]?.totalSales ?? String(closing.totalSales)}
                        onChange={(event) =>
                          setClosingDrafts((current) => ({
                            ...current,
                            [closing.id]: {
                              ...(current[closing.id] ?? createClosingDraft(closing)),
                              totalSales: event.target.value,
                            },
                          }))
                        }
                        placeholder="Total sales"
                        className="rounded-2xl border border-stone-200 bg-white px-4 py-3 text-sm"
                      />
                      </FieldStack>
                      <FieldStack label="Total expenses">
                      <input
                        type="number"
                        min="0"
                        value={closingDrafts[closing.id]?.totalExpenses ?? String(closing.totalExpenses)}
                        onChange={(event) =>
                          setClosingDrafts((current) => ({
                            ...current,
                            [closing.id]: {
                              ...(current[closing.id] ?? createClosingDraft(closing)),
                              totalExpenses: event.target.value,
                            },
                          }))
                        }
                        placeholder="Total expenses"
                        className="rounded-2xl border border-stone-200 bg-white px-4 py-3 text-sm"
                      />
                      </FieldStack>
                      <FieldStack label="Money in">
                      <input
                        type="number"
                        min="0"
                        value={closingDrafts[closing.id]?.paymentsReceived ?? String(closing.paymentsReceived)}
                        onChange={(event) =>
                          setClosingDrafts((current) => ({
                            ...current,
                            [closing.id]: {
                              ...(current[closing.id] ?? createClosingDraft(closing)),
                              paymentsReceived: event.target.value,
                            },
                          }))
                        }
                        placeholder="Money in"
                        className="rounded-2xl border border-stone-200 bg-white px-4 py-3 text-sm"
                      />
                      </FieldStack>
                      <FieldStack label="Cash balance">
                      <input
                        type="number"
                        min="0"
                        value={closingDrafts[closing.id]?.cashBalance ?? String(closing.cashBalance)}
                        onChange={(event) =>
                          setClosingDrafts((current) => ({
                            ...current,
                            [closing.id]: {
                              ...(current[closing.id] ?? createClosingDraft(closing)),
                              cashBalance: event.target.value,
                            },
                          }))
                        }
                        placeholder="Cash balance"
                        className="rounded-2xl border border-stone-200 bg-white px-4 py-3 text-sm"
                      />
                      </FieldStack>
                      <FieldStack label="Stock value">
                      <input
                        type="number"
                        min="0"
                        value={closingDrafts[closing.id]?.stockValue ?? String(closing.stockValue)}
                        onChange={(event) =>
                          setClosingDrafts((current) => ({
                            ...current,
                            [closing.id]: {
                              ...(current[closing.id] ?? createClosingDraft(closing)),
                              stockValue: event.target.value,
                            },
                          }))
                        }
                        placeholder="Stock value"
                        className="rounded-2xl border border-stone-200 bg-white px-4 py-3 text-sm sm:col-span-2"
                      />
                      </FieldStack>
                    </div>
                    <FieldStack label="Notes">
                    <input
                      value={closingDrafts[closing.id]?.notes ?? ''}
                      onChange={(event) =>
                        setClosingDrafts((current) => ({
                          ...current,
                          [closing.id]: {
                            ...(current[closing.id] ?? createClosingDraft(closing)),
                            notes: event.target.value,
                          },
                        }))
                      }
                      placeholder="Notes"
                      className="rounded-2xl border border-stone-200 bg-white px-4 py-3 text-sm"
                    />
                    </FieldStack>
                    <FieldStack label="Why edited">
                    <input
                      value={closingDrafts[closing.id]?.editReason ?? ''}
                      onChange={(event) =>
                        setClosingDrafts((current) => ({
                          ...current,
                          [closing.id]: {
                            ...(current[closing.id] ?? createClosingDraft(closing)),
                            editReason: event.target.value,
                          },
                        }))
                      }
                      placeholder="Why edited?"
                      className="rounded-2xl border border-stone-200 bg-white px-4 py-3 text-sm"
                    />
                    </FieldStack>
                    <div className="flex flex-col gap-3 sm:flex-row">
                      <button type="button" onClick={() => editClosing(closing.id)} className="rounded-full bg-forest px-4 py-3 text-sm font-semibold text-white">
                        Save change
                      </button>
                      <button type="button" onClick={() => setEditingClosingId(null)} className="rounded-full border border-stone-200 px-4 py-3 text-sm font-semibold text-ink">
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : null}
              </div>
            )) : <p className="text-sm text-slate-600">No day close records yet.</p>}
          </div>
        </SectionCard>
        </div>

        <div id="last-close-target" className={`scroll-mt-24 ${activeSection === 'last-close' ? 'block' : 'hidden'}`}>
        <SectionCard title="Last Close" kicker="Today">
          {closings[0] ? (
            <div className="space-y-4">
              <div className="rounded-3xl bg-stone-50 p-5">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-ink">{closings[0].businessDate.slice(0, 10)}</p>
                    <p className="text-sm text-slate-600">{closings[0].closedBy?.fullName ?? 'Manager'}</p>
                  </div>
                  <StatusPill value="CLOSED" />
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-2xl bg-stone-50 px-4 py-4">
                  <p className="text-xs uppercase tracking-[0.16em] text-slate-500">Sales</p>
                  <p className="mt-2 text-lg font-semibold text-ink">{formatBirr(Number(closings[0].totalSales))}</p>
                </div>
                <div className="rounded-2xl bg-stone-50 px-4 py-4">
                  <p className="text-xs uppercase tracking-[0.16em] text-slate-500">Expenses</p>
                  <p className="mt-2 text-lg font-semibold text-ink">{formatBirr(Number(closings[0].totalExpenses))}</p>
                </div>
                <div className="rounded-2xl bg-stone-50 px-4 py-4">
                  <p className="text-xs uppercase tracking-[0.16em] text-slate-500">Money in</p>
                  <p className="mt-2 text-lg font-semibold text-ink">{formatBirr(Number(closings[0].paymentsReceived))}</p>
                </div>
                <div className="rounded-2xl bg-stone-50 px-4 py-4">
                  <p className="text-xs uppercase tracking-[0.16em] text-slate-500">Stock value</p>
                  <p className="mt-2 text-lg font-semibold text-ink">{formatBirr(Number(closings[0].stockValue))}</p>
                </div>
              </div>
            </div>
          ) : (
            <p className="text-sm text-slate-600">No day close yet.</p>
          )}
        </SectionCard>
        </div>
      </div>
    </div>
  );
}
