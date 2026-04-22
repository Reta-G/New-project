'use client';

import { useEffect, useState } from 'react';
import { useOfflineQueue } from '../store/use-offline-queue';

export function SyncBanner() {
  const pending = useOfflineQueue((state) => state.pending);
  const [online, setOnline] = useState(true);

  useEffect(() => {
    const sync = () => setOnline(window.navigator.onLine);
    sync();
    window.addEventListener('online', sync);
    window.addEventListener('offline', sync);
    return () => {
      window.removeEventListener('online', sync);
      window.removeEventListener('offline', sync);
    };
  }, []);

  if (online && pending.length === 0) {
    return null;
  }

  return (
    <div className="mb-4 rounded-2xl border border-amber-300/70 bg-amber-50 px-4 py-3 text-sm text-amber-900">
      {!online ? 'Offline mode is active. ' : null}
      {pending.length > 0 ? `${pending.length} sale action(s) are queued for sync.` : 'Reconnect to keep data in sync.'}
    </div>
  );
}
