'use client';

import { useEffect, useState } from 'react';
import { SectionCard } from '../../components/section-card';
import { StatusPill } from '../../components/status-pill';
import { apiGet } from '../../lib/api';

type Delivery = {
  id: string;
  status: string;
  area: string;
  routeGroup?: string;
  vehicle: { plateNumber: string };
  driver: { fullName: string };
  sale: { customer: { name: string }; invoiceNumber: string };
};

export default function LogisticsPage() {
  const [deliveries, setDeliveries] = useState<Delivery[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiGet<Delivery[]>('/logistics/deliveries')
      .then(setDeliveries)
      .catch((fetchError) => setError(fetchError instanceof Error ? fetchError.message : 'Unable to load deliveries'));
  }, []);

  return (
    <SectionCard title="Delivery Board" kicker="Area coordination">
      {error ? <p className="mb-4 text-sm text-rose-700">{error}</p> : null}
      <div className="space-y-4">
        {deliveries.length ? deliveries.map((delivery) => (
          <div key={delivery.id} className="rounded-[24px] bg-stone-50 px-5 py-5">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <p className="text-lg font-semibold text-ink">{delivery.sale.customer.name}</p>
                <p className="text-sm leading-6 text-slate-600">
                  {delivery.sale.invoiceNumber} - {delivery.area} - {delivery.routeGroup ?? 'Ungrouped route'}
                </p>
                <p className="mt-2 text-sm leading-6 text-slate-500">
                  Vehicle {delivery.vehicle.plateNumber} - Coordinator {delivery.driver.fullName}
                </p>
              </div>
              <StatusPill value={delivery.status} />
            </div>
          </div>
        )) : <p className="text-sm text-slate-600">No deliveries assigned yet.</p>}
      </div>
    </SectionCard>
  );
}
