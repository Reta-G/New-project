'use client';

import { useEffect, useMemo, useState } from 'react';
import { MetricCard } from '../../components/metric-card';
import { SectionCard } from '../../components/section-card';
import { apiDownload, apiGet } from '../../lib/api';
import { formatBirr } from '../../lib/format';

type ReportRange = 'today' | 'month' | 'quarter' | 'year' | 'all';
type ReportSection = 'summary' | 'sales' | 'stock' | 'expense' | 'receivables';

type ReportSummary = {
  range: ReportRange;
  label: string;
  totalSales: number;
  totalExpenses: number;
  totalReceived: number;
  totalPaidOut: number;
  cashBalance: number;
  salesCount: number;
};

type ReportDetail = ReportSummary & {
  expenseCount: number;
  sales: Array<{
    id: string;
    invoiceNumber: string;
    customer: string;
    saleDate: string;
    totalPrice: number;
    paidAmount: number;
    unpaidAmount: number;
    paymentMethod: string;
    recordedBy: string;
    recordedRole: string;
    items: Array<{
      id: string;
      product: string;
      quantity: number;
      unit: string;
      unitPrice: number;
      totalPrice: number;
    }>;
  }>;
  receivables: Array<{ invoiceNumber: string; customer: string; balanceDue: number }>;
  stockRecords: Array<{
    id: string;
    product: string;
    brand?: string;
    type: string;
    quantity: number;
    stockEffect: number;
    date: string;
    notes?: string;
  }>;
  expenses: Array<{
    id: string;
    category: string;
    description: string;
    amount: number;
    paidTo?: string;
    expenseDate: string;
    recordedBy: string;
    recordedRole: string;
  }>;
};

const emptySummaries: ReportSummary[] = [
  {
    range: 'today',
    label: 'Today',
    totalSales: 0,
    totalExpenses: 0,
    totalReceived: 0,
    totalPaidOut: 0,
    cashBalance: 0,
    salesCount: 0,
  },
  {
    range: 'month',
    label: 'This month',
    totalSales: 0,
    totalExpenses: 0,
    totalReceived: 0,
    totalPaidOut: 0,
    cashBalance: 0,
    salesCount: 0,
  },
  {
    range: 'quarter',
    label: 'Last 3 months',
    totalSales: 0,
    totalExpenses: 0,
    totalReceived: 0,
    totalPaidOut: 0,
    cashBalance: 0,
    salesCount: 0,
  },
  {
    range: 'year',
    label: 'This year',
    totalSales: 0,
    totalExpenses: 0,
    totalReceived: 0,
    totalPaidOut: 0,
    cashBalance: 0,
    salesCount: 0,
  },
  {
    range: 'all',
    label: 'All time',
    totalSales: 0,
    totalExpenses: 0,
    totalReceived: 0,
    totalPaidOut: 0,
    cashBalance: 0,
    salesCount: 0,
  },
];

function createEmptyDetail(range: ReportRange): ReportDetail {
  const summary = emptySummaries.find((item) => item.range === range) ?? emptySummaries[0];

  return {
    ...summary,
    expenseCount: 0,
    sales: [],
    receivables: [],
    stockRecords: [],
    expenses: [],
  };
}

export default function ReportsPage() {
  const [selectedRange, setSelectedRange] = useState<ReportRange>('today');
  const [activeSection, setActiveSection] = useState<ReportSection>('summary');
  const [summaries, setSummaries] = useState<ReportSummary[]>(emptySummaries);
  const [detail, setDetail] = useState<ReportDetail>(createEmptyDetail('today'));
  const [error, setError] = useState<string | null>(null);
  const [downloading, setDownloading] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');

  useEffect(() => {
    apiGet<ReportSummary[]>('/reporting/periods')
      .then(setSummaries)
      .catch((fetchError) => setError(fetchError instanceof Error ? fetchError.message : 'Unable to load report periods'));
  }, []);

  useEffect(() => {
    apiGet<ReportDetail>(`/reporting/period?range=${selectedRange}`)
      .then(setDetail)
      .catch((fetchError) => setError(fetchError instanceof Error ? fetchError.message : 'Unable to load report detail'));
  }, [selectedRange]);

  const selectedSummary = summaries.find((item) => item.range === selectedRange) ?? summaries[0];
  const filteredSales = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();
    if (!query) {
      return detail.sales;
    }

    return detail.sales.filter((sale) =>
      [sale.customer, sale.invoiceNumber, sale.recordedBy, sale.recordedRole, ...sale.items.flatMap((item) => [item.product, item.unit])]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(query)),
    );
  }, [detail.sales, searchTerm]);
  const filteredStockRecords = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();
    if (!query) {
      return detail.stockRecords;
    }

    return detail.stockRecords.filter((item) =>
      [item.product, item.brand, item.type, item.notes]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(query)),
    );
  }, [detail.stockRecords, searchTerm]);
  const filteredExpenses = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();
    if (!query) {
      return detail.expenses;
    }

    return detail.expenses.filter((item) =>
      [item.category, item.description, item.paidTo, item.recordedBy, item.recordedRole]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(query)),
    );
  }, [detail.expenses, searchTerm]);
  const filteredReceivables = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();
    if (!query) {
      return detail.receivables;
    }

    return detail.receivables.filter((item) =>
      [item.customer, item.invoiceNumber]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(query)),
    );
  }, [detail.receivables, searchTerm]);

  async function handleDownload() {
    if (selectedRange === 'all') {
      return;
    }

    try {
      setDownloading(true);
      setError(null);

      const { blob, fileName } = await apiDownload(`/reporting/period/pdf?range=${selectedRange}`);
      const objectUrl = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = objectUrl;
      link.download = fileName ?? `zelalem-${selectedRange}-report.pdf`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(objectUrl);
    } catch (downloadError) {
      setError(downloadError instanceof Error ? downloadError.message : 'Unable to download report');
    } finally {
      setDownloading(false);
    }
  }

  return (
    <div className="space-y-6">
      <SectionCard title="Reports" kicker="Saved for years">
        {error ? <p className="mb-4 text-sm text-rose-700">{error}</p> : null}
        <div className="grid grid-cols-5 gap-2 sm:gap-3">
          {summaries.map((summary) => (
            <button
              key={summary.range}
              type="button"
              onClick={() => setSelectedRange(summary.range)}
              className={`shrink-0 rounded-2xl border px-3 py-3 text-left transition ${
                selectedRange === summary.range
                  ? 'border-forest bg-forest/10'
                  : 'border-stone-200 bg-stone-50 hover:border-stone-300'
              } min-w-0 text-[10px] sm:text-xs lg:text-sm`}
            >
              <p className="text-[10px] uppercase tracking-[0.14em] text-slate-500 sm:text-xs sm:tracking-[0.16em]">{summary.label}</p>
              <p className="mt-2 text-base font-semibold text-ink sm:text-lg">{formatBirr(summary.totalSales)}</p>
              <p className="mt-1 text-xs text-slate-600 sm:text-sm">{summary.salesCount} sales</p>
            </button>
          ))}
        </div>
      </SectionCard>

      <div className="grid grid-cols-2 gap-3 md:gap-4 lg:grid-cols-4">
        <MetricCard label={`${selectedSummary.label} Sales`} value={formatBirr(detail.totalSales)} accent="forest" />
        <MetricCard label={`${selectedSummary.label} Expenses`} value={formatBirr(detail.totalExpenses)} accent="ember" />
        <MetricCard label="Money Received" value={formatBirr(detail.totalReceived)} accent="ocean" />
        <MetricCard label="Cash Balance" value={formatBirr(detail.cashBalance)} accent="citrus" />
      </div>
      <div className="grid grid-cols-5 gap-2 sm:gap-3">
        {[
          ['summary', 'Summary'],
          ['sales', 'Sales details'],
          ['stock', 'Stock records'],
          ['expense', 'Expense report'],
          ['receivables', 'Customers who owe'],
        ].map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setActiveSection(id as ReportSection)}
            className={`shrink-0 rounded-2xl px-4 py-3 text-left font-semibold shadow-card transition ${
              activeSection === id ? 'bg-forest text-white' : 'bg-white text-ink hover:bg-stone-100'
            } min-w-0 text-[10px] sm:text-xs lg:text-sm`}
          >
            {label}
          </button>
        ))}
      </div>

      {activeSection !== 'summary' ? (
        <div>
          <label className="grid gap-2 text-sm font-medium text-ink">
            <span>Search report details</span>
            <input
              value={searchTerm}
              onChange={(event) => setSearchTerm(event.target.value)}
              placeholder={
                activeSection === 'sales'
                  ? 'Find by customer, invoice, item, or recorder'
                  : activeSection === 'stock'
                    ? 'Find by item, brand, type, or note'
                    : activeSection === 'expense'
                      ? 'Find by type, detail, paid to, or recorder'
                      : 'Find by customer or invoice'
              }
              className="w-full min-w-0 rounded-2xl border border-stone-200 bg-stone-50 px-4 py-3"
            />
          </label>
        </div>
      ) : null}

      <div id="report-summary-target" className={`grid min-w-0 gap-6 scroll-mt-24 2xl:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] ${activeSection === 'summary' ? 'grid' : 'hidden'}`}>
        <SectionCard title="Download PDF" kicker="Choose report">
          <div className="grid gap-3">
            {selectedRange === 'all' ? (
              <div className="rounded-2xl border border-stone-200 bg-stone-100 px-4 py-4 text-sm text-slate-700">
                All time report stays inside the system only. It is too large to download as PDF.
              </div>
            ) : (
              <button
                type="button"
                onClick={handleDownload}
                disabled={downloading}
                className="rounded-2xl bg-forest px-4 py-4 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-60"
              >
                {downloading ? 'Preparing PDF...' : `Download ${selectedSummary.label} PDF`}
              </button>
            )}
          </div>
        </SectionCard>

        <SectionCard title={`${selectedSummary.label} Summary`} kicker="On screen">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-2xl bg-stone-50 px-4 py-4">
              <p className="text-xs uppercase tracking-[0.16em] text-slate-500">Sales count</p>
              <p className="mt-2 text-lg font-semibold text-ink">{detail.salesCount}</p>
            </div>
            <div className="rounded-2xl bg-stone-50 px-4 py-4">
              <p className="text-xs uppercase tracking-[0.16em] text-slate-500">Expense count</p>
              <p className="mt-2 text-lg font-semibold text-ink">{detail.expenseCount}</p>
            </div>
          </div>
        </SectionCard>
      </div>

      <div className={`grid min-w-0 gap-6 2xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] ${activeSection === 'sales' || activeSection === 'stock' || activeSection === 'expense' ? 'grid' : 'hidden'}`}>
        <div id="report-sales-target" className={`scroll-mt-24 ${activeSection === 'sales' ? 'block' : 'hidden'}`}>
        <SectionCard title="Sales Details" kicker={selectedSummary.label}>
          {filteredSales.length ? (
            <div className="space-y-3">
              {filteredSales.map((sale) => (
                <div key={sale.id} className="min-w-0 rounded-2xl bg-stone-50 px-4 py-4">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0">
                      <p className="font-medium text-ink">{sale.customer}</p>
                      <p className="break-words text-sm text-slate-600">{sale.invoiceNumber}</p>
                    </div>
                    <div className="text-sm sm:text-right">
                      <p className="font-semibold text-ink">{formatBirr(sale.totalPrice)}</p>
                      <p className="text-slate-500">{new Date(sale.saleDate).toLocaleDateString()}</p>
                    </div>
                  </div>
                  <p className="mt-3 break-words text-sm text-slate-700">
                    Recorded by {sale.recordedBy} ({sale.recordedRole}) | Method {sale.paymentMethod}
                  </p>
                  <div className="mt-3 space-y-2">
                    {sale.items.map((item) => (
                      <div key={item.id} className="min-w-0 rounded-2xl bg-white px-3 py-3 text-sm text-slate-700">
                        <p className="font-medium text-ink">{item.product}</p>
                        <p className="break-words">{item.quantity} {item.unit} at {formatBirr(item.unitPrice)}</p>
                        <p>Total {formatBirr(item.totalPrice)}</p>
                      </div>
                    ))}
                  </div>
                  <div className="mt-3 grid gap-2 rounded-2xl bg-white px-3 py-3 text-sm text-slate-700 sm:grid-cols-3">
                    <p>Paid {formatBirr(sale.paidAmount)}</p>
                    <p>Unpaid {formatBirr(sale.unpaidAmount)}</p>
                    <p>Sale total {formatBirr(sale.totalPrice)}</p>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-slate-600">
              {searchTerm.trim() ? 'No sales match this search.' : 'No sales found for this period.'}
            </p>
          )}
        </SectionCard>
        </div>

        <div id="report-stock-target" className={`scroll-mt-24 ${activeSection === 'stock' ? 'block' : 'hidden'}`}>
        <SectionCard title="Stock Records" kicker={selectedSummary.label}>
          {filteredStockRecords.length ? (
            <div className="grid gap-4 xl:grid-cols-2">
              {filteredStockRecords.map((item) => (
                <article key={item.id} className="rounded-3xl border border-stone-200 bg-stone-50 p-4 sm:p-5">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0">
                      <h3 className="text-base font-semibold text-ink">{item.product}</h3>
                      <p className="mt-1 text-sm text-slate-600">{item.brand ?? 'No brand'}</p>
                    </div>
                    <p className="rounded-full bg-white px-3 py-2 text-xs font-semibold uppercase tracking-[0.14em] text-slate-600">{item.type}</p>
                  </div>
                  <div className="mt-4 grid gap-3 sm:grid-cols-3">
                    <div className="rounded-2xl bg-white px-4 py-3">
                      <p className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-500">Quantity</p>
                      <p className="mt-2 text-sm text-ink">{item.quantity}</p>
                    </div>
                    <div className="rounded-2xl bg-white px-4 py-3">
                      <p className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-500">Effect</p>
                      <p className="mt-2 text-sm text-ink">{item.stockEffect > 0 ? `+${item.stockEffect}` : item.stockEffect}</p>
                    </div>
                    <div className="rounded-2xl bg-white px-4 py-3">
                      <p className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-500">Date</p>
                      <p className="mt-2 text-sm text-ink">{new Date(item.date).toLocaleDateString()}</p>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <p className="text-sm text-slate-600">
              {searchTerm.trim() ? 'No stock record matches this search.' : 'No stock records found for this period.'}
            </p>
          )}
        </SectionCard>
        </div>

        <div id="report-expense-target" className={`scroll-mt-24 ${activeSection === 'expense' ? 'block' : 'hidden'}`}>
        <SectionCard title="Expense Report" kicker={selectedSummary.label}>
          {filteredExpenses.length ? (
            <div className="grid gap-4 xl:grid-cols-2">
              {filteredExpenses.map((item) => (
                <article key={item.id} className="rounded-3xl border border-stone-200 bg-stone-50 p-4 sm:p-5">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0">
                      <h3 className="text-base font-semibold text-ink">{item.description}</h3>
                      <p className="mt-1 text-sm text-slate-600">{item.category}</p>
                    </div>
                    <p className="rounded-full bg-white px-3 py-2 text-sm font-semibold text-ink">{formatBirr(item.amount)}</p>
                  </div>
                  <div className="mt-4 grid gap-3 sm:grid-cols-2">
                    <div className="rounded-2xl bg-white px-4 py-3">
                      <p className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-500">Recorded by</p>
                      <p className="mt-2 text-sm text-ink">{item.recordedBy}</p>
                      <p className="text-xs text-slate-500">{item.recordedRole}</p>
                    </div>
                    <div className="rounded-2xl bg-white px-4 py-3">
                      <p className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-500">Paid to</p>
                      <p className="mt-2 text-sm text-ink">{item.paidTo ?? 'Not shown'}</p>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <p className="text-sm text-slate-600">
              {searchTerm.trim() ? 'No expense matches this search.' : 'No expenses found for this period.'}
            </p>
          )}
        </SectionCard>
        </div>
      </div>

      <div id="report-receivables-target" className={`scroll-mt-24 ${activeSection === 'receivables' ? 'block' : 'hidden'}`}>
      <SectionCard title="Customers Who Owe" kicker={selectedSummary.label}>
        <div className="grid gap-3 justify-items-center md:grid-cols-2 md:justify-items-stretch xl:grid-cols-3">
          {filteredReceivables.length ? filteredReceivables.map((item) => (
            <div key={item.invoiceNumber} className="w-full max-w-sm rounded-2xl bg-stone-50 px-4 py-4 md:max-w-none">
              <p className="font-medium text-ink">{item.customer}</p>
              <p className="text-sm text-slate-600">{item.invoiceNumber}</p>
              <p className="mt-2 text-sm font-semibold text-rose-700">{formatBirr(item.balanceDue)}</p>
            </div>
          )) : <p className="w-full text-sm text-slate-600">{searchTerm.trim() ? 'No customer balance matches this search.' : 'No customer balances found for this view.'}</p>}
        </div>
      </SectionCard>
      </div>
    </div>
  );
}
