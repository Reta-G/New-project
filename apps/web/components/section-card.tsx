import { PropsWithChildren } from 'react';

export function SectionCard({
  title,
  kicker,
  children,
}: PropsWithChildren<{ title: string; kicker?: string }>) {
  return (
    <section className="min-w-0 overflow-hidden rounded-[28px] border border-white/70 bg-white/85 p-4 shadow-card backdrop-blur sm:p-6">
      {kicker ? <p className="text-xs font-semibold uppercase tracking-[0.22em] text-forest/70">{kicker}</p> : null}
      <h2 className="mt-2 text-xl font-semibold text-ink">{title}</h2>
      <div className="mt-5 min-w-0">{children}</div>
    </section>
  );
}
