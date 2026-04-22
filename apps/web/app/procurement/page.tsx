'use client';

import { useEffect, useState } from 'react';
import { AccessDenied } from '../../components/access-denied';
import { SectionCard } from '../../components/section-card';
import { apiGet } from '../../lib/api';
import { formatBirr } from '../../lib/format';
import { canAccessManagerArea } from '../../lib/permissions';
import { useSession } from '../../lib/session';
import { PurchaseRecord } from '../../lib/types';

type Supplier = { id: string; name: string; contactPerson?: string; phone?: string };

export default function ProcurementPage() {
  const { user, loading } = useSession();
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [purchases, setPurchases] = useState<PurchaseRecord[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (canAccessManagerArea(user?.role)) {
      apiGet<Supplier[]>('/procurement/suppliers')
        .then(setSuppliers)
        .catch((fetchError) => setError(fetchError instanceof Error ? fetchError.message : 'Unable to load suppliers'));
      apiGet<PurchaseRecord[]>('/procurement/purchases')
        .then(setPurchases)
        .catch((fetchError) => setError(fetchError instanceof Error ? fetchError.message : 'Unable to load purchases'));
    }
  }, [user?.role]);

  if (!loading && !canAccessManagerArea(user?.role)) {
    return <AccessDenied message="Procurement and GRN management are visible only to Admin and Manager." />;
  }

  return (
    <div className="grid min-w-0 gap-6 xl:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
      <SectionCard title="Supplier Directory" kicker="Ethiopia beverage sources">
        {error ? <p className="mb-4 text-sm text-rose-700">{error}</p> : null}
        <div className="space-y-3">
          {suppliers.length ? suppliers.map((supplier) => (
            <div key={supplier.id} className="rounded-2xl bg-stone-50 px-4 py-4">
              <p className="font-medium text-ink">{supplier.name}</p>
              <p className="text-sm text-slate-600">
                {supplier.contactPerson ?? 'No contact'} {supplier.phone ? `- ${supplier.phone}` : ''}
              </p>
            </div>
          )) : <p className="text-sm text-slate-600">No suppliers added yet.</p>}
        </div>
      </SectionCard>

      <SectionCard title="Recent GRNs and Procurement" kicker="Incoming stock">
        {purchases.length ? (
          <table>
            <thead>
              <tr>
                <th>GRN</th>
                <th>Supplier</th>
                <th>Subtotal</th>
                <th>Balance</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {purchases.map((purchase) => (
                <tr key={purchase.id}>
                  <td>{purchase.grnNumber}</td>
                  <td>{purchase.supplier.name}</td>
                  <td>{formatBirr(Number(purchase.subtotal))}</td>
                  <td>{formatBirr(Number(purchase.balanceDue))}</td>
                  <td>{purchase.status}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="text-sm text-slate-600">No procurement records yet.</p>
        )}
      </SectionCard>
    </div>
  );
}
