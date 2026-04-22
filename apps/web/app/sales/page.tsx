'use client';

import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { QuickSaleForm } from '../../components/quick-sale-form';
import { SectionCard } from '../../components/section-card';
import { apiGet, apiPost } from '../../lib/api';
import { formatBirr } from '../../lib/format';
import { ProductRecord, SaleReceivable, UserRecord, VehicleRecord } from '../../lib/types';

type PaymentDraft = {
  amount: string;
  method: 'CASH' | 'MOBILE_MONEY' | 'BANK';
  reference: string;
};

function createDraft(balanceDue: number): PaymentDraft {
  return {
    amount: String(balanceDue),
    method: 'CASH',
    reference: '',
  };
}

export default function SalesPage() {
  const searchParams = useSearchParams();
  const [products, setProducts] = useState<ProductRecord[]>([]);
  const [vehicles, setVehicles] = useState<VehicleRecord[]>([]);
  const [drivers, setDrivers] = useState<UserRecord[]>([]);
  const [receivables, setReceivables] = useState<SaleReceivable[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [paymentDrafts, setPaymentDrafts] = useState<Record<string, PaymentDraft>>({});
  const [collectingSaleId, setCollectingSaleId] = useState<string | null>(null);
  const [editingSaleId, setEditingSaleId] = useState<string | null>(null);
  const focusedSaleId = searchParams.get('saleId');
  const focusMode = searchParams.get('focus');

  const loadReceivables = () =>
    apiGet<SaleReceivable[]>('/sales/receivables')
      .then((result) => {
        setReceivables(result);
        setPaymentDrafts((current) => {
          const next = { ...current };
          for (const sale of result) {
            if (!next[sale.id]) {
              next[sale.id] = createDraft(sale.balanceDue);
            }
          }
          return next;
        });
      })
      .catch((fetchError) => setError(fetchError instanceof Error ? fetchError.message : 'Unable to load receivables'));

  useEffect(() => {
    apiGet<ProductRecord[]>('/inventory/products')
      .then(setProducts)
      .catch((fetchError) => setError(fetchError instanceof Error ? fetchError.message : 'Unable to load products'));
    apiGet<VehicleRecord[]>('/logistics/vehicles')
      .then(setVehicles)
      .catch((fetchError) => setError(fetchError instanceof Error ? fetchError.message : 'Unable to load vehicles'));
    apiGet<UserRecord[]>('/logistics/staff')
      .then(setDrivers)
      .catch((fetchError) => setError(fetchError instanceof Error ? fetchError.message : 'Unable to load staff'));
    loadReceivables();
  }, []);

  useEffect(() => {
    if (focusMode !== 'receivable' || !focusedSaleId || !receivables.length) {
      return;
    }

    const row = document.getElementById(`receivable-row-${focusedSaleId}`);
    row?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setEditingSaleId(focusedSaleId);
  }, [focusMode, focusedSaleId, receivables.length]);

  const editingSale = useMemo(
    () => receivables.find((sale) => sale.id === editingSaleId) ?? null,
    [editingSaleId, receivables],
  );
  const filteredReceivables = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();
    if (!query) {
      return receivables;
    }

    return receivables.filter((sale) =>
      [
        sale.customer.name,
        sale.invoiceNumber,
        ...(sale.items?.flatMap((item) => [item.product.name, item.unit]) ?? []),
      ]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(query)),
    );
  }, [receivables, searchTerm]);

  async function submitCollection() {
    if (!editingSale) {
      return;
    }

    const draft = paymentDrafts[editingSale.id] ?? createDraft(editingSale.balanceDue);

    try {
      setCollectingSaleId(editingSale.id);
      setMessage(null);
      setError(null);
      await apiPost(`/sales/${editingSale.id}/collect`, {
        amount: Number(draft.amount),
        method: draft.method,
        reference: draft.reference || undefined,
      });
      setMessage(`Payment saved for ${editingSale.customer.name}.`);
      setEditingSaleId(null);
      await loadReceivables();
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : 'Unable to save payment');
    } finally {
      setCollectingSaleId(null);
    }
  }

  return (
    <div className="space-y-6">
      <SectionCard title="Quick Sale" kicker="Fast entry">
        {error ? <p className="mb-4 text-sm text-rose-700">{error}</p> : null}
        {message ? <p className="mb-4 text-sm text-forest">{message}</p> : null}
        {products.length ? (
          <QuickSaleForm products={products} vehicles={vehicles} drivers={drivers} />
        ) : (
          <p className="text-sm text-slate-600">Add products first before recording sales.</p>
        )}
      </SectionCard>

      <SectionCard title="Customers Who Owe" kicker="Follow up">
        <div className="mb-4">
          <label className="grid gap-2 text-sm font-medium text-ink">
            <span>Search customer credit</span>
            <input
              value={searchTerm}
              onChange={(event) => setSearchTerm(event.target.value)}
              placeholder="Find by customer, invoice, or item"
              className="w-full min-w-0 rounded-2xl border border-stone-200 bg-stone-50 px-4 py-3"
            />
          </label>
        </div>
        {filteredReceivables.length ? (
          <div className="grid gap-4">
            {filteredReceivables.map((sale) => (
              <article
                key={sale.id}
                id={`receivable-row-${sale.id}`}
                className={`rounded-3xl border border-stone-200 bg-stone-50 p-4 sm:p-5 ${
                  focusedSaleId === sale.id && focusMode === 'receivable' ? 'border-rose-300 bg-rose-50/80' : ''
                }`}
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0">
                    <h3 className="text-base font-semibold text-ink">{sale.customer.name}</h3>
                    <p className="mt-1 break-words text-sm text-slate-600">{sale.invoiceNumber}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setEditingSaleId(sale.id)}
                    className="w-full rounded-full bg-forest px-4 py-3 text-sm font-semibold text-white sm:w-auto"
                  >
                    Update
                  </button>
                </div>

                <div className="mt-4 grid gap-3 md:grid-cols-2">
                  {sale.items?.map((item) => (
                    <div key={item.id} className="rounded-2xl bg-white px-4 py-4">
                      <p className="font-medium text-ink">{item.product.name}</p>
                      <div className="mt-2 grid gap-2 text-sm text-slate-700 sm:grid-cols-3">
                        <p>
                          <span className="block text-xs font-semibold uppercase tracking-[0.14em] text-slate-500">Quantity</span>
                          {item.quantity} {item.unit}
                        </p>
                        <p>
                          <span className="block text-xs font-semibold uppercase tracking-[0.14em] text-slate-500">Unit price</span>
                          {formatBirr(item.unitPrice)}
                        </p>
                        <p>
                          <span className="block text-xs font-semibold uppercase tracking-[0.14em] text-slate-500">Line total</span>
                          {formatBirr(item.lineTotal)}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="mt-4 grid gap-3 sm:grid-cols-3">
                  <div className="rounded-2xl bg-white px-4 py-3">
                    <p className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-500">Total price</p>
                    <p className="mt-2 text-sm font-semibold text-ink">{formatBirr(sale.subtotal ?? 0)}</p>
                  </div>
                  <div className="rounded-2xl bg-white px-4 py-3">
                    <p className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-500">Paid amount</p>
                    <p className="mt-2 text-sm font-semibold text-ink">{formatBirr(sale.paidAmount ?? 0)}</p>
                  </div>
                  <div className="rounded-2xl bg-white px-4 py-3">
                    <p className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-500">Unpaid amount</p>
                    <p className="mt-2 text-sm font-semibold text-rose-700">{formatBirr(sale.balanceDue)}</p>
                  </div>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <p className="text-sm text-slate-600">
            {searchTerm.trim() ? 'No customer credit matches this search.' : 'No customer balances right now.'}
          </p>
        )}
      </SectionCard>

      {editingSale ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4">
          <div className="w-full max-w-lg rounded-[28px] bg-white p-5 shadow-card sm:p-6">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-forest/70">Update customer payment</p>
            <h2 className="mt-2 text-xl font-semibold text-ink">{editingSale.customer.name}</h2>
            <p className="mt-1 text-sm text-slate-600">{editingSale.invoiceNumber}</p>

            <div className="mt-4 grid gap-3 rounded-2xl bg-stone-50 px-4 py-4 text-sm text-slate-700 sm:grid-cols-3">
              <p>Total price: {formatBirr(editingSale.subtotal ?? 0)}</p>
              <p>Paid amount: {formatBirr(editingSale.paidAmount ?? 0)}</p>
              <p className="font-semibold text-rose-700">Unpaid amount: {formatBirr(editingSale.balanceDue)}</p>
            </div>

            <div className="mt-4 grid gap-4">
              <label className="grid gap-2 text-sm font-medium text-ink">
                <span>Paid amount</span>
                <input
                  type="number"
                  min="0.01"
                  max={editingSale.balanceDue}
                  step="0.01"
                  value={paymentDrafts[editingSale.id]?.amount ?? String(editingSale.balanceDue)}
                  onChange={(event) =>
                    setPaymentDrafts((current) => ({
                      ...current,
                      [editingSale.id]: {
                        ...(current[editingSale.id] ?? createDraft(editingSale.balanceDue)),
                        amount: event.target.value,
                      },
                    }))
                  }
                  className="w-full min-w-0 rounded-2xl border border-stone-200 bg-stone-50 px-4 py-3"
                />
              </label>
              <label className="grid gap-2 text-sm font-medium text-ink">
                <span>Payment method</span>
                <select
                  value={paymentDrafts[editingSale.id]?.method ?? 'CASH'}
                  onChange={(event) =>
                    setPaymentDrafts((current) => ({
                      ...current,
                      [editingSale.id]: {
                        ...(current[editingSale.id] ?? createDraft(editingSale.balanceDue)),
                        method: event.target.value as PaymentDraft['method'],
                      },
                    }))
                  }
                  className="w-full min-w-0 rounded-2xl border border-stone-200 bg-stone-50 px-4 py-3"
                >
                  <option value="CASH">Cash</option>
                  <option value="MOBILE_MONEY">Telebirr</option>
                  <option value="BANK">Bank</option>
                </select>
              </label>
              <label className="grid gap-2 text-sm font-medium text-ink">
                <span>Reference number</span>
                <input
                  value={paymentDrafts[editingSale.id]?.reference ?? ''}
                  onChange={(event) =>
                    setPaymentDrafts((current) => ({
                      ...current,
                      [editingSale.id]: {
                        ...(current[editingSale.id] ?? createDraft(editingSale.balanceDue)),
                        reference: event.target.value,
                      },
                    }))
                  }
                  placeholder="Reference no. (optional)"
                  className="w-full min-w-0 rounded-2xl border border-stone-200 bg-stone-50 px-4 py-3"
                />
              </label>
            </div>

            <div className="mt-5 flex flex-col gap-3 sm:flex-row">
              <button
                type="button"
                onClick={() => submitCollection()}
                disabled={collectingSaleId === editingSale.id}
                className="rounded-full bg-forest px-5 py-3 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-60"
              >
                {collectingSaleId === editingSale.id ? 'Saving payment...' : 'Save payment'}
              </button>
              <button
                type="button"
                onClick={() => setEditingSaleId(null)}
                className="rounded-full border border-stone-200 px-5 py-3 text-sm font-semibold text-ink"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
