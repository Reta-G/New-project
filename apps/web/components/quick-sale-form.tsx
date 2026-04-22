'use client';

import { FormEvent, useEffect, useMemo, useState } from 'react';
import { apiPost } from '../lib/api';
import { formatBirr } from '../lib/format';
import { ProductRecord, UserRecord, VehicleRecord } from '../lib/types';
import { useOfflineQueue } from '../store/use-offline-queue';

type QuickSaleFormProps = {
  products: ProductRecord[];
  vehicles: VehicleRecord[];
  drivers: UserRecord[];
};

function formatStockReady(product?: ProductRecord) {
  if (!product) {
    return '0 bottles';
  }

  if (product.bottlesPerPack <= 1) {
    return `${product.stockOnHandBase} bottles`;
  }

  const packs = Math.floor(product.stockOnHandBase / product.bottlesPerPack);
  const bottles = product.stockOnHandBase % product.bottlesPerPack;

  if (!packs) {
    return `${bottles} bottles`;
  }

  if (!bottles) {
    return `${packs} packs`;
  }

  return `${packs} packs + ${bottles} bottles`;
}

function isNetworkError(error: unknown) {
  return (
    error instanceof TypeError ||
    (error instanceof Error && /failed to fetch|networkerror|load failed/i.test(error.message))
  );
}

export function QuickSaleForm({ products, vehicles, drivers }: QuickSaleFormProps) {
  const enqueue = useOfflineQueue((state) => state.enqueue);
  const [message, setMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [selectedProductId, setSelectedProductId] = useState(products[0]?.id ?? '');
  const [selectedVehicleId, setSelectedVehicleId] = useState(vehicles[0]?.id ?? '');
  const [selectedDriverId, setSelectedDriverId] = useState(drivers[0]?.id ?? '');
  const [selectedUnit, setSelectedUnit] = useState<'BOTTLE' | 'PACK' | 'CRATE'>('PACK');
  const [quantity, setQuantity] = useState('1');
  const [paymentMethod, setPaymentMethod] = useState('CASH');
  const [unitPrice, setUnitPrice] = useState(String(products[0]?.sellingPrice ?? 0));
  const [paidAmount, setPaidAmount] = useState(String(products[0]?.sellingPrice ?? 0));

  const product = useMemo(
    () => products.find((item) => item.id === selectedProductId) ?? products[0],
    [products, selectedProductId],
  );

  useEffect(() => {
    if (!product) {
      return;
    }

    const nextPrice =
      selectedUnit === 'CRATE'
        ? product.sellingPriceCrate ?? 0
        : selectedUnit === 'PACK'
          ? product.sellingPricePack ?? 0
          : product.sellingPriceBottle ?? 0;

    setUnitPrice(String(nextPrice));
    setPaidAmount(paymentMethod === 'CREDIT' ? '0' : String(nextPrice * Number(quantity || 1)));
  }, [paymentMethod, product, quantity, selectedUnit]);

  useEffect(() => {
    if (!product) {
      return;
    }

    if (selectedUnit === 'CRATE' && product.sellingPriceCrate == null) {
      setSelectedUnit(product.sellingPricePack != null ? 'PACK' : 'BOTTLE');
      return;
    }

    if (selectedUnit === 'PACK' && product.sellingPricePack == null) {
      setSelectedUnit(product.sellingPriceBottle != null ? 'BOTTLE' : 'CRATE');
    }
  }, [product, selectedUnit]);

  const availableUnits = [
    product?.sellingPriceBottle != null ? { value: 'BOTTLE' as const, label: 'Bottle' } : null,
    product?.sellingPricePack != null ? { value: 'PACK' as const, label: 'Pack' } : null,
    product?.sellingPriceCrate != null ? { value: 'CRATE' as const, label: 'Crate' } : null,
  ].filter(Boolean) as Array<{ value: 'BOTTLE' | 'PACK' | 'CRATE'; label: string }>;
  const lineTotal = Number(unitPrice || 0) * Number(quantity || 0);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setMessage(null);

    const formElement = event.currentTarget;
    const formData = new FormData(formElement);
    const customerName = String(formData.get('customerName') ?? '').trim();
    const deliveryArea = String(formData.get('deliveryArea') ?? '').trim();
    const hasDelivery = Boolean(selectedVehicleId && selectedDriverId && deliveryArea);
    const payload = {
      customerName,
      mode: formData.get('mode'),
      paymentMethod,
      paidAmount: Number(paidAmount),
      deliveryArea: deliveryArea || undefined,
      items: [
        {
          productId: selectedProductId,
          unit: selectedUnit,
          quantity: Number(quantity),
          unitPrice: Number(unitPrice),
        },
      ],
      delivery: hasDelivery
        ? {
            vehicleId: selectedVehicleId,
            driverId: selectedDriverId,
            scheduledDate: new Date().toISOString(),
            area: deliveryArea,
          }
        : undefined,
    };

    try {
      if (!window.navigator.onLine) {
        enqueue({ type: 'sale', payload });
        setMessage('Sale saved offline. It will send when internet comes back.');
      } else {
        await apiPost('/sales', payload);
        setMessage('Sale saved.');
        formElement.reset();
        setPaymentMethod('CASH');
        setUnitPrice(String(products[0]?.sellingPrice ?? 0));
        setPaidAmount(String(products[0]?.sellingPrice ?? 0));
        setSelectedProductId(products[0]?.id ?? '');
        setSelectedUnit(products[0]?.sellingPricePack != null ? 'PACK' : products[0]?.sellingPriceBottle != null ? 'BOTTLE' : 'CRATE');
        setQuantity('1');
      }
    } catch (error) {
      if (isNetworkError(error)) {
        enqueue({ type: 'sale', payload });
        setMessage('Internet problem. Sale saved offline and will send when connection comes back.');
      } else if (error instanceof Error && /Insufficient stock/i.test(error.message)) {
        setMessage(`${error.message}. Record stock first in Buy Stock or Stock Records, then save the sale again.`);
      } else {
        setMessage(error instanceof Error ? error.message : 'Unable to save sale.');
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form className="grid min-w-0 gap-4" onSubmit={handleSubmit}>
      <div className="grid min-w-0 gap-4 sm:grid-cols-2">
        <label className="grid min-w-0 gap-2 text-sm font-medium text-ink">
          Customer name
          <input
            name="customerName"
            required
            placeholder="Write customer name"
            className="w-full min-w-0 rounded-2xl border border-stone-200 bg-stone-50 px-4 py-3 text-base"
          />
        </label>
        <label className="grid min-w-0 gap-2 text-sm font-medium text-ink">
          Item
          <select
            value={selectedProductId}
            onChange={(event) => setSelectedProductId(event.target.value)}
            className="w-full min-w-0 rounded-2xl border border-stone-200 bg-stone-50 px-4 py-3 text-base"
          >
            {products.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="grid min-w-0 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <label className="grid min-w-0 gap-2 text-sm font-medium text-ink">
          Sale type
          <select name="mode" defaultValue="RETAIL" className="w-full min-w-0 rounded-2xl border border-stone-200 bg-stone-50 px-4 py-3 text-base">
            <option value="RETAIL">Small sale</option>
            <option value="WHOLESALE">Bulk sale</option>
          </select>
        </label>
        <label className="grid min-w-0 gap-2 text-sm font-medium text-ink">
          Unit
          <select
            name="unit"
            value={selectedUnit}
            onChange={(event) => setSelectedUnit(event.target.value as 'BOTTLE' | 'PACK' | 'CRATE')}
            className="w-full min-w-0 rounded-2xl border border-stone-200 bg-stone-50 px-4 py-3 text-base"
          >
            {availableUnits.map((unit) => (
              <option key={unit.value} value={unit.value}>
                {unit.label}
              </option>
            ))}
          </select>
        </label>
        <label className="grid min-w-0 gap-2 text-sm font-medium text-ink">
          Qty
          <input
            type="number"
            min="1"
            value={quantity}
            onChange={(event) => setQuantity(event.target.value)}
            className="w-full min-w-0 rounded-2xl border border-stone-200 bg-stone-50 px-4 py-3 text-base"
          />
        </label>
        <label className="grid min-w-0 gap-2 text-sm font-medium text-ink">
          Price for 1 unit
          <input
            type="number"
            min="0"
            value={unitPrice}
            onChange={(event) => setUnitPrice(event.target.value)}
            className="w-full min-w-0 rounded-2xl border border-stone-200 bg-stone-50 px-4 py-3 text-base"
          />
        </label>
      </div>

      <div className="grid min-w-0 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <label className="grid min-w-0 gap-2 text-sm font-medium text-ink">
          How paid
          <select
            value={paymentMethod}
            onChange={(event) => setPaymentMethod(event.target.value)}
            className="w-full min-w-0 rounded-2xl border border-stone-200 bg-stone-50 px-4 py-3 text-base"
          >
            <option value="CASH">Cash</option>
            <option value="MOBILE_MONEY">Telebirr</option>
            <option value="BANK">Bank</option>
            <option value="CREDIT">Credit</option>
          </select>
        </label>
        <label className="grid min-w-0 gap-2 text-sm font-medium text-ink">
          Paid now
          <input
            type="number"
            min="0"
            value={paidAmount}
            onChange={(event) => setPaidAmount(event.target.value)}
            className="w-full min-w-0 rounded-2xl border border-stone-200 bg-stone-50 px-4 py-3 text-base"
          />
        </label>
        <label className="grid min-w-0 gap-2 text-sm font-medium text-ink">
          Place
          <input
            name="deliveryArea"
            placeholder="Area or place"
            className="w-full min-w-0 rounded-2xl border border-stone-200 bg-stone-50 px-4 py-3 text-base"
          />
        </label>
      </div>

      <div className="grid min-w-0 gap-4 sm:grid-cols-2">
        <label className="grid min-w-0 gap-2 text-sm font-medium text-ink">
          Truck
          <select
            value={selectedVehicleId}
            onChange={(event) => setSelectedVehicleId(event.target.value)}
            className="w-full min-w-0 rounded-2xl border border-stone-200 bg-stone-50 px-4 py-3 text-base"
          >
            <option value="">No truck now</option>
            {vehicles.map((vehicle) => (
              <option key={vehicle.id} value={vehicle.id}>
                {vehicle.plateNumber}
              </option>
            ))}
          </select>
        </label>
        <label className="grid min-w-0 gap-2 text-sm font-medium text-ink">
          Sales or delivery person
          <select
            value={selectedDriverId}
            onChange={(event) => setSelectedDriverId(event.target.value)}
            className="w-full min-w-0 rounded-2xl border border-stone-200 bg-stone-50 px-4 py-3 text-base"
          >
            <option value="">No person now</option>
            {drivers.map((driver) => (
              <option key={driver.id} value={driver.id}>
                {driver.fullName}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <button
          type="submit"
          disabled={submitting || !availableUnits.length}
          className="w-full rounded-full bg-forest px-6 py-3 text-sm font-semibold text-white transition hover:bg-forest/90 disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
        >
          {submitting ? 'Saving...' : 'Save sale'}
        </button>
        <p className="min-w-0 text-sm break-words text-slate-600">
          Price now: {formatBirr(Number(unitPrice || 0))}. Total now: {formatBirr(lineTotal)}. Stock ready: {formatStockReady(product)}. If internet is down, the sale is kept offline.
        </p>
      </div>

      {!availableUnits.length ? (
        <p className="rounded-2xl bg-amber-50 px-4 py-3 text-sm text-amber-900">
          Manager should set the selling price for this item before recording a sale.
        </p>
      ) : null}

      {message ? <p className="rounded-2xl bg-stone-100 px-4 py-3 text-sm text-ink">{message}</p> : null}
    </form>
  );
}
