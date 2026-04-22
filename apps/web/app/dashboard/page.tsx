'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { MetricCard } from '../../components/metric-card';
import { SectionCard } from '../../components/section-card';
import { StatusPill } from '../../components/status-pill';
import { apiGet } from '../../lib/api';
import { formatBirr } from '../../lib/format';
import { isAdmin, isSales } from '../../lib/permissions';
import { useSession } from '../../lib/session';
import { DashboardData } from '../../lib/types';

const emptyDashboard: DashboardData = {
  todaySales: 0,
  todayExpenses: 0,
  cashBalance: 0,
  alerts: {
    lowStock: [],
    overdueInvoices: [],
    missingPrices: [],
    unpaidSalaries: [],
  },
  pendingDeliveries: [],
};

export default function DashboardPage() {
  const { user } = useSession();
  const [data, setData] = useState<DashboardData>(emptyDashboard);
  const [error, setError] = useState<string | null>(null);
  const [activeAlert, setActiveAlert] = useState<'low-stock' | 'customers-who-owe' | 'price-not-set' | 'unpaid-salary'>('low-stock');

  useEffect(() => {
    apiGet<DashboardData>('/dashboard')
      .then(setData)
      .catch((fetchError) => setError(fetchError instanceof Error ? fetchError.message : 'Unable to load dashboard'));
  }, []);

  const lowStockHref = (productId: string) =>
    isSales(user?.role)
      ? `/inventory?focus=stock&productId=${productId}`
      : `/records?focus=buy-stock&productId=${productId}`;

  const alertTabs = [
    {
      key: 'low-stock' as const,
      title: 'Low stock',
      tone: 'bg-amber-50 text-amber-900',
      activeTone: 'bg-amber-500 text-white shadow-sm',
      content: (
        <div className="mt-3 space-y-3">
          {data.alerts.lowStock.length ? data.alerts.lowStock.map((item) => (
            <Link
              key={item.productId}
              href={lowStockHref(item.productId)}
              className="block rounded-2xl bg-white px-4 py-3 transition hover:bg-amber-100/70"
            >
              <p className="font-medium text-ink">{item.product}</p>
              <p className="text-sm text-slate-600">
                {item.availableBaseUnits} left - reorder at {item.reorderLevel}
              </p>
              <p className="mt-2 text-xs font-semibold uppercase tracking-[0.16em] text-amber-700">
                {isSales(user?.role) ? 'Open stock view' : 'Open stock update'}
              </p>
            </Link>
          )) : <p className="rounded-2xl bg-white px-4 py-3 text-sm text-slate-600">No low stock alerts.</p>}
        </div>
      ),
    },
    {
      key: 'customers-who-owe' as const,
      title: 'Customers who owe',
      tone: 'bg-rose-50 text-rose-900',
      activeTone: 'bg-rose-500 text-white shadow-sm',
      content: (
        <div className="mt-3 space-y-3">
          {data.alerts.overdueInvoices.length ? data.alerts.overdueInvoices.map((item) => (
            <Link
              key={item.saleId}
              href={`/sales?focus=receivable&saleId=${item.saleId}`}
              className="block rounded-2xl bg-white px-4 py-3 transition hover:bg-rose-100/70"
            >
              <p className="font-medium text-ink">{item.customer}</p>
              <p className="text-sm text-slate-600">{item.invoiceNumber}</p>
              <p className="mt-1 text-sm font-semibold text-rose-700">{formatBirr(item.balanceDue)}</p>
              <p className="mt-2 text-xs font-semibold uppercase tracking-[0.16em] text-rose-700">Open payment update</p>
            </Link>
          )) : <p className="rounded-2xl bg-white px-4 py-3 text-sm text-slate-600">No unpaid sales right now.</p>}
        </div>
      ),
    },
    ...(isAdmin(user?.role) ? [{
      key: 'unpaid-salary' as const,
      title: 'Unpaid salary',
      tone: 'bg-orange-50 text-orange-900',
      activeTone: 'bg-orange-500 text-white shadow-sm',
      content: (
        <div className="mt-3 space-y-3">
          {data.alerts.unpaidSalaries.length ? data.alerts.unpaidSalaries.map((item) => (
            <Link
              key={item.employeeId}
              href={`/team?section=employee-status&view=alerts&employeeId=${item.employeeId}`}
              className="block rounded-2xl bg-white px-4 py-3 transition hover:bg-orange-100/70"
            >
              <p className="font-medium text-ink">{item.employee}</p>
              <p className="text-sm text-slate-600">{item.position} • {item.unpaidSalaryMonths} month(s) unpaid</p>
              <p className="mt-1 text-sm font-semibold text-orange-700">{formatBirr(item.unpaidSalaryAmount)}</p>
              <p className="mt-2 text-xs font-semibold uppercase tracking-[0.16em] text-orange-700">Open salary update</p>
            </Link>
          )) : <p className="rounded-2xl bg-white px-4 py-3 text-sm text-slate-600">No unpaid salary alerts.</p>}
        </div>
      ),
    }] : []),
    ...(!isSales(user?.role) ? [{
      key: 'price-not-set' as const,
      title: 'Price not set',
      tone: 'bg-sky-50 text-sky-900',
      activeTone: 'bg-sky-500 text-white shadow-sm',
      content: (
        <div className="mt-3 space-y-3">
          {data.alerts.missingPrices.length ? data.alerts.missingPrices.map((item) => (
            <Link
              key={item.productId}
              href={`/inventory?focus=prices&productId=${item.productId}`}
              className="block rounded-2xl bg-white px-4 py-3 transition hover:bg-sky-100/70"
            >
              <p className="font-medium text-ink">{item.product}</p>
              <p className="text-sm text-slate-600">Manager should set bottle, pack, or crate price.</p>
              <p className="mt-2 text-xs font-semibold uppercase tracking-[0.16em] text-sky-700">Open price setting</p>
            </Link>
          )) : <p className="rounded-2xl bg-white px-4 py-3 text-sm text-slate-600">All active items already have a price set.</p>}
        </div>
      ),
    }] : []),
  ];

  const selectedAlert = alertTabs.find((tab) => tab.key === activeAlert) ?? alertTabs[0];

  return (
    <div className="space-y-6">
      <section className="hero-dashboard overflow-hidden rounded-[34px] p-8 text-white shadow-card">
        <p className="text-xs uppercase tracking-[0.28em] text-white/70">Zelalem Operations</p>
        <h2 className="font-display mt-3 max-w-2xl text-3xl font-semibold sm:text-4xl">
          See sales, stock, cash, and today&apos;s work in one place.
        </h2>
      </section>

      <section className="grid grid-cols-2 gap-3 md:gap-4 lg:grid-cols-3">
        <MetricCard label={isSales(user?.role) ? 'My Sales Today' : 'Sales Today'} value={formatBirr(data.todaySales)} accent="forest" helper={isSales(user?.role) ? 'Only your sales for today.' : 'All sales for today.'} />
        <MetricCard label={isSales(user?.role) ? 'My Expenses Today' : 'Expenses Today'} value={formatBirr(data.todayExpenses)} accent="ember" helper={isSales(user?.role) ? 'Only expenses you recorded today.' : 'Fuel, pay, and other costs.'} />
        <MetricCard label={isSales(user?.role) ? 'My Cash Today' : 'Money Balance'} value={formatBirr(data.cashBalance)} accent="ocean" helper={isSales(user?.role) ? 'Money received from your day sales.' : 'Cash, bank, and Telebirr together.'} />
      </section>

      <section className="grid min-w-0 gap-6 xl:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
        <SectionCard title="Things To Check" kicker="Today">
          <div className="space-y-4">
            <div className={`grid gap-2 sm:gap-3 ${alertTabs.length === 4 ? 'grid-cols-4' : 'grid-cols-3'}`}>
              {alertTabs.map((tab) => {
                const isActive = tab.key === selectedAlert.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setActiveAlert(tab.key)}
                    className={`min-w-0 rounded-2xl px-3 py-3 text-left font-semibold transition ${isActive ? tab.activeTone : tab.tone} text-[10px] sm:text-xs lg:text-sm`}
                  >
                    {tab.title}
                  </button>
                );
              })}
            </div>
            <div className="rounded-3xl bg-stone-50 p-4">
              <h3 className="text-sm font-semibold text-ink">{selectedAlert.title}</h3>
              {selectedAlert.content}
            </div>
          </div>
        </SectionCard>

        <SectionCard title="Deliveries" kicker="Today">
          {error ? <p className="text-sm text-rose-700">{error}</p> : null}
          <div className="space-y-3">
            {data.pendingDeliveries.length ? data.pendingDeliveries.map((item) => (
              <div key={item.id} className="rounded-2xl bg-stone-50 px-4 py-4">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="font-medium text-ink">{item.customer}</p>
                    <p className="text-sm text-slate-600">
                      {item.area} - {item.vehicle}
                    </p>
                  </div>
                  <StatusPill value={item.status} />
                </div>
              </div>
            )) : <p className="rounded-2xl bg-stone-50 px-4 py-4 text-sm text-slate-600">No deliveries for today yet.</p>}
          </div>
        </SectionCard>
      </section>
    </div>
  );
}
