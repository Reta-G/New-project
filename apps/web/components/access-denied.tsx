import { SectionCard } from './section-card';

export function AccessDenied({ title = 'Access Restricted', message }: { title?: string; message: string }) {
  return (
    <SectionCard title={title} kicker="Permissions">
      <p className="text-sm text-slate-700">{message}</p>
    </SectionCard>
  );
}
