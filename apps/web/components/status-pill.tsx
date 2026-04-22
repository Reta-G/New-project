export function StatusPill({ value }: { value: string }) {
  const tone =
    value === 'DELIVERED' || value === 'PAID' || value === 'CLOSED'
      ? 'bg-emerald-100 text-emerald-800'
      : value === 'IN_TRANSIT' || value === 'PARTIALLY_PAID'
        ? 'bg-amber-100 text-amber-800'
        : value === 'PENDING'
          ? 'bg-slate-100 text-slate-700'
          : 'bg-rose-100 text-rose-700';

  return <span className={`rounded-full px-3 py-1 text-xs font-semibold ${tone}`}>{value}</span>;
}
