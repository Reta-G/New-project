'use client';

import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { AccessDenied } from '../../components/access-denied';
import { SectionCard } from '../../components/section-card';
import { apiGet, apiPatch } from '../../lib/api';
import { formatBirr } from '../../lib/format';
import { canAccessInventory, canAccessManagerArea } from '../../lib/permissions';
import { useSession } from '../../lib/session';
import { ProductRecord } from '../../lib/types';

function formatStockUnits(product: ProductRecord, baseUnits: number) {
  if (product.bottlesPerPack <= 1) {
    return `${baseUnits} bottles`;
  }

  const packs = Math.floor(baseUnits / product.bottlesPerPack);
  const bottles = baseUnits % product.bottlesPerPack;

  if (!packs) {
    return `${bottles} bottles`;
  }

  if (!bottles) {
    return `${packs} packs`;
  }

  return `${packs} packs + ${bottles} bottles`;
}

export default function InventoryPage() {
  const searchParams = useSearchParams();
  const { user, loading } = useSession();
  const [products, setProducts] = useState<ProductRecord[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [savingProductId, setSavingProductId] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [priceDrafts, setPriceDrafts] = useState<Record<string, { bottle: string; pack: string; crate: string }>>({});
  const focusedProductId = searchParams.get('productId');
  const focusMode = searchParams.get('focus');
  const stockedProducts = products.filter((product) => product.stockOnHandBase > 0);
  const visibleProducts = canAccessManagerArea(user?.role)
    ? products
    : stockedProducts.some((product) => product.id === focusedProductId)
      ? stockedProducts
      : [
          ...stockedProducts,
          ...products.filter((product) => product.id === focusedProductId),
        ];
  const filteredProducts = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();
    if (!query) {
      return visibleProducts;
    }

    return visibleProducts.filter((product) =>
      [product.name, product.brand, product.category?.name, product.sku]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(query)),
    );
  }, [searchTerm, visibleProducts]);

  useEffect(() => {
    if (canAccessInventory(user?.role)) {
      apiGet<ProductRecord[]>('/inventory/products')
        .then((result) => {
          setProducts(result);
          setPriceDrafts((current) => {
            const next = { ...current };
            for (const product of result) {
              if (!next[product.id]) {
                next[product.id] = {
                  bottle: product.sellingPriceBottle != null ? String(product.sellingPriceBottle) : '',
                  pack: product.sellingPricePack != null ? String(product.sellingPricePack) : '',
                  crate: product.sellingPriceCrate != null ? String(product.sellingPriceCrate) : '',
                };
              }
            }
            return next;
          });
        })
        .catch((fetchError) => setError(fetchError instanceof Error ? fetchError.message : 'Unable to load inventory'));
    }
  }, [user?.role]);

  useEffect(() => {
    if (!focusedProductId || !visibleProducts.length) {
      return;
    }

    const row = document.getElementById(`inventory-product-${focusedProductId}`);
    row?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [focusedProductId, visibleProducts.length]);

  async function savePrices(productId: string) {
    const draft = priceDrafts[productId];
    try {
      setSavingProductId(productId);
      setError(null);
      await apiPatch(`/inventory/products/${productId}/prices`, {
        sellingPriceBottle: draft.bottle ? Number(draft.bottle) : undefined,
        sellingPricePack: draft.pack ? Number(draft.pack) : undefined,
        sellingPriceCrate: draft.crate ? Number(draft.crate) : undefined,
      });
      setMessage('Price saved.');
      const refreshed = await apiGet<ProductRecord[]>('/inventory/products');
      setProducts(refreshed);
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Unable to save price');
    } finally {
      setSavingProductId(null);
    }
  }

  if (!loading && !canAccessInventory(user?.role)) {
    return <AccessDenied message="Inventory view is available to Admin, Manager, and Sales because it helps confirm stock and current prices." />;
  }

  return (
    <SectionCard title="Stock Inventory" kicker="Current stock and price">
      {message ? <p className="mb-3 text-sm text-forest">{message}</p> : null}
      {error ? <p className="text-sm text-rose-700">{error}</p> : null}
      <div className="mb-4">
        <label className="grid gap-2 text-sm font-medium text-ink">
          <span>Search stock</span>
          <input
            value={searchTerm}
            onChange={(event) => setSearchTerm(event.target.value)}
            placeholder="Find by product, brand, category, or code"
            className="w-full min-w-0 rounded-2xl border border-stone-200 bg-stone-50 px-4 py-3"
          />
        </label>
      </div>
      {filteredProducts.length ? (
        <div className="grid gap-4 xl:grid-cols-2">
          {filteredProducts.map((product) => (
            <article
              key={product.id}
              id={`inventory-product-${product.id}`}
              className={`rounded-3xl border border-stone-200 bg-stone-50 p-4 sm:p-5 ${
                focusedProductId === product.id ? (focusMode === 'prices' ? 'border-sky-300 bg-sky-50/90' : 'border-amber-300 bg-amber-50/90') : ''
              }`}
            >
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0">
                  <h3 className="text-base font-semibold text-ink">{product.name}</h3>
                  <p className="mt-1 text-sm text-slate-600">
                    {product.brand ?? 'No brand'} | {product.category?.name ?? 'Uncategorized'}
                  </p>
                  <p className="mt-2 text-sm font-medium text-ink">{formatStockUnits(product, product.stockOnHandBase)}</p>
                </div>
                <p className="rounded-full bg-white px-3 py-2 text-xs font-semibold uppercase tracking-[0.14em] text-slate-600">
                  {product.sku}
                </p>
              </div>

              <div className="mt-4 grid gap-3 sm:grid-cols-3">
                <div className="rounded-2xl bg-white px-4 py-3">
                  <p className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-500">Bottle price</p>
                  <p className="mt-2 text-sm font-semibold text-ink">{product.sellingPriceBottle != null ? formatBirr(product.sellingPriceBottle) : 'Set price'}</p>
                </div>
                <div className="rounded-2xl bg-white px-4 py-3">
                  <p className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-500">Pack price</p>
                  <p className="mt-2 text-sm font-semibold text-ink">{product.sellingPricePack != null ? formatBirr(product.sellingPricePack) : 'Set price'}</p>
                </div>
                <div className="rounded-2xl bg-white px-4 py-3">
                  <p className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-500">Crate price</p>
                  <p className="mt-2 text-sm font-semibold text-ink">{product.sellingPriceCrate != null ? formatBirr(product.sellingPriceCrate) : 'Set price'}</p>
                </div>
              </div>

              {canAccessManagerArea(user?.role) ? (
                <div className="mt-4 grid gap-3 rounded-2xl bg-white px-4 py-4">
                  <div className="grid gap-3 md:grid-cols-3">
                    <label className="grid gap-2 text-sm font-medium text-ink">
                      <span>Bottle price</span>
                      <input
                        type="number"
                        min="0"
                        placeholder="Bottle"
                        value={priceDrafts[product.id]?.bottle ?? ''}
                        onChange={(event) =>
                          setPriceDrafts((current) => ({
                            ...current,
                            [product.id]: {
                              ...(current[product.id] ?? { bottle: '', pack: '', crate: '' }),
                              bottle: event.target.value,
                            },
                          }))
                        }
                        className="w-full min-w-0 rounded-xl border border-stone-200 bg-stone-50 px-3 py-2 text-sm"
                      />
                    </label>
                    <label className="grid gap-2 text-sm font-medium text-ink">
                      <span>Pack price</span>
                      <input
                        type="number"
                        min="0"
                        placeholder="Pack"
                        value={priceDrafts[product.id]?.pack ?? ''}
                        onChange={(event) =>
                          setPriceDrafts((current) => ({
                            ...current,
                            [product.id]: {
                              ...(current[product.id] ?? { bottle: '', pack: '', crate: '' }),
                              pack: event.target.value,
                            },
                          }))
                        }
                        className="w-full min-w-0 rounded-xl border border-stone-200 bg-stone-50 px-3 py-2 text-sm"
                      />
                    </label>
                    <label className="grid gap-2 text-sm font-medium text-ink">
                      <span>Crate price</span>
                      <input
                        type="number"
                        min="0"
                        placeholder="Crate"
                        value={priceDrafts[product.id]?.crate ?? ''}
                        onChange={(event) =>
                          setPriceDrafts((current) => ({
                            ...current,
                            [product.id]: {
                              ...(current[product.id] ?? { bottle: '', pack: '', crate: '' }),
                              crate: event.target.value,
                            },
                          }))
                        }
                        className="w-full min-w-0 rounded-xl border border-stone-200 bg-stone-50 px-3 py-2 text-sm"
                      />
                    </label>
                  </div>
                  <button
                    type="button"
                    onClick={() => savePrices(product.id)}
                    disabled={savingProductId === product.id}
                    className="w-full rounded-full bg-forest px-4 py-3 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
                  >
                    {savingProductId === product.id ? 'Saving...' : 'Save prices'}
                  </button>
                </div>
              ) : null}
            </article>
          ))}
        </div>
      ) : (
        <p className="text-sm text-slate-600">
          {searchTerm.trim()
            ? 'No stock items match this search.'
            : 'No stocked items yet. Product names can still be ready in dropdowns before the first stock entry.'}
        </p>
      )}
    </SectionCard>
  );
}
