import { MetricCardData } from '../lib/types';

const accentStyles: Record<MetricCardData['accent'], string> = {
  forest: 'from-forest to-forest/70 text-white',
  ocean: 'from-ocean to-ocean/70 text-white',
  ember: 'from-ember to-ember/75 text-white',
  citrus: 'from-citrus to-amber-300 text-ink',
};

export function MetricCard({ label, value, accent, helper }: MetricCardData) {
  return (
    <article
      className={`flex min-h-[138px] w-full min-w-0 flex-col justify-between rounded-[22px] bg-gradient-to-br p-3 shadow-card sm:min-h-[152px] sm:rounded-[24px] sm:p-4 md:min-h-[168px] md:rounded-[28px] md:p-5 ${accentStyles[accent]}`}
    >
      <div>
        <p className="text-[10px] uppercase tracking-[0.18em] opacity-75 sm:text-xs sm:tracking-[0.22em]">{label}</p>
        <p className="mt-2 text-xl font-semibold leading-tight sm:text-2xl md:mt-3 md:text-3xl">{value}</p>
      </div>
      {helper ? <p className="mt-3 text-xs leading-5 opacity-80 sm:text-sm md:mt-4 md:leading-6">{helper}</p> : null}
    </article>
  );
}
