'use client';

import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

type OfflineAction = {
  id: string;
  type: 'sale';
  createdAt: string;
  payload: unknown;
};

type OfflineQueueState = {
  pending: OfflineAction[];
  enqueue: (action: Omit<OfflineAction, 'id' | 'createdAt'>) => void;
  remove: (id: string) => void;
  clear: () => void;
};

export const useOfflineQueue = create<OfflineQueueState>()(
  persist(
    (set) => ({
      pending: [],
      enqueue: (action) =>
        set((state) => ({
          pending: [
            ...state.pending,
            {
              ...action,
              id: crypto.randomUUID(),
              createdAt: new Date().toISOString(),
            },
          ],
        })),
      remove: (id) =>
        set((state) => ({
          pending: state.pending.filter((item) => item.id !== id),
        })),
      clear: () => set({ pending: [] }),
    }),
    {
      name: 'zele-offline-queue',
      storage: createJSONStorage(() => localStorage),
    },
  ),
);
