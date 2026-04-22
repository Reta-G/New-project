'use client';

import { useEffect, useMemo, useState } from 'react';
import { AccessDenied } from '../../components/access-denied';
import { MetricCard } from '../../components/metric-card';
import { SectionCard } from '../../components/section-card';
import { apiGet } from '../../lib/api';
import { formatBirr } from '../../lib/format';
import { canAccessManagerArea } from '../../lib/permissions';
import { useSession } from '../../lib/session';
import { ExpenseRecord } from '../../lib/types';

export default function ExpensesPage() {
  const { user, loading } = useSession();
  const [expenses, setExpenses] = useState<ExpenseRecord[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [activeView, setActiveView] = useState<'tracked' | 'fleet' | 'labour'>('tracked');
  const [searchTerm, setSearchTerm] = useState('');

  useEffect(() => {
    if (canAccessManagerArea(user?.role)) {
      apiGet<ExpenseRecord[]>('/expenses')
        .then(setExpenses)
        .catch((fetchError) => setError(fetchError instanceof Error ? fetchError.message : 'Unable to load expenses'));
    }
  }, [user?.role]);

  if (!loading && !canAccessManagerArea(user?.role)) {
    return <AccessDenied message="Expense management is restricted to Admin and Manager because it affects cash and labour control." />;
  }

  const total = expenses.reduce((sum, expense) => sum + Number(expense.amount), 0);
  const fleetExpenses = expenses.filter((item) => item.category === 'FUEL' || item.category === 'MAINTENANCE');
  const labourExpenses = expenses.filter((item) => item.category === 'SALARY' || item.category === 'DAILY_WAGE');
  const expenseViews = [
    {
      key: 'tracked' as const,
      title: 'Tracked Expenses',
      value: formatBirr(total),
      accent: 'ember' as const,
      helper: 'Fuel, labour, and operations.',
      tone: 'bg-rose-50 text-rose-900',
      activeTone: 'bg-rose-500 text-white shadow-sm',
      records: expenses,
      empty: 'No expenses recorded yet.',
    },
    {
      key: 'fleet' as const,
      title: 'Fleet and Fuel',
      value: formatBirr(fleetExpenses.reduce((sum, item) => sum + Number(item.amount), 0)),
      accent: 'ocean' as const,
      helper: 'Vehicle running cost visibility.',
      tone: 'bg-sky-50 text-sky-900',
      activeTone: 'bg-sky-500 text-white shadow-sm',
      records: fleetExpenses,
      empty: 'No fleet or fuel expenses recorded yet.',
    },
    {
      key: 'labour' as const,
      title: 'Labour Cost',
      value: formatBirr(labourExpenses.reduce((sum, item) => sum + Number(item.amount), 0)),
      accent: 'citrus' as const,
      helper: 'Daily wages and salary spend.',
      tone: 'bg-amber-50 text-amber-900',
      activeTone: 'bg-amber-500 text-white shadow-sm',
      records: labourExpenses,
      empty: 'No labour expenses recorded yet.',
    },
  ];
  const selectedView = expenseViews.find((item) => item.key === activeView) ?? expenseViews[0];
  const filteredRecords = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();
    if (!query) {
      return selectedView.records;
    }

    return selectedView.records.filter((expense) =>
      [expense.category, expense.description, expense.account?.name, expense.paidTo, expense.employee?.fullName]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(query)),
    );
  }, [searchTerm, selectedView.records]);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 md:gap-4 xl:grid-cols-3">
        {expenseViews.map((view) => (
          <button key={view.key} type="button" onClick={() => setActiveView(view.key)} className="text-left">
            <MetricCard label={view.title} value={view.value} accent={view.accent} helper={view.helper} />
          </button>
        ))}
      </div>

      <SectionCard title="Expense Log" kicker="Birr tracking">
        {error ? <p className="text-sm text-rose-700">{error}</p> : null}
        <div className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {expenseViews.map((view) => {
            const isActive = selectedView.key === view.key;
            return (
              <button
                key={view.key}
                type="button"
                onClick={() => setActiveView(view.key)}
                className={`rounded-2xl px-4 py-3 text-left text-sm font-semibold transition ${isActive ? view.activeTone : view.tone}`}
              >
                {view.title}
              </button>
            );
          })}
        </div>
        <div className="mb-4">
          <label className="grid gap-2 text-sm font-medium text-ink">
            <span>Search expense log</span>
            <input
              value={searchTerm}
              onChange={(event) => setSearchTerm(event.target.value)}
              placeholder="Find by type, detail, paid to, or account"
              className="w-full min-w-0 rounded-2xl border border-stone-200 bg-stone-50 px-4 py-3"
            />
          </label>
        </div>
        {filteredRecords.length ? (
          <div className="grid gap-4 xl:grid-cols-2">
            {filteredRecords.map((expense) => (
              <article key={expense.id} className="rounded-3xl border border-stone-200 bg-stone-50 p-4 sm:p-5">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0">
                    <h3 className="text-base font-semibold text-ink">{expense.description}</h3>
                    <p className="mt-1 text-sm text-slate-600">{expense.category}</p>
                  </div>
                  <p className="rounded-full bg-white px-3 py-2 text-sm font-semibold text-ink">{formatBirr(Number(expense.amount))}</p>
                </div>

                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  <div className="rounded-2xl bg-white px-4 py-3">
                    <p className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-500">Account</p>
                    <p className="mt-2 text-sm text-ink">{expense.account?.name ?? 'Unassigned'}</p>
                  </div>
                  <div className="rounded-2xl bg-white px-4 py-3">
                    <p className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-500">Paid to</p>
                    <p className="mt-2 text-sm text-ink">{expense.paidTo ?? expense.employee?.fullName ?? 'Not shown'}</p>
                  </div>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <p className="text-sm text-slate-600">
            {searchTerm.trim() ? 'No expense matches this search.' : selectedView.empty}
          </p>
        )}
      </SectionCard>
    </div>
  );
}
