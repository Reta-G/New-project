'use client';

import type { ReactNode } from 'react';
import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { apiGet, getToken, SESSION_EVENT } from '../lib/api';
import { getStoredUser, saveStoredUser } from '../lib/session-storage';
import { SessionUser } from '../lib/types';

type SessionContextValue = {
  user: SessionUser | null;
  loading: boolean;
};

const SessionContext = createContext<SessionContextValue>({
  user: null,
  loading: true,
});

export function SessionProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const syncSession = () => {
      const token = getToken();
      const cachedUser = getStoredUser();

      if (!token) {
        setUser(null);
        setLoading(false);
        return;
      }

      if (cachedUser) {
        setUser(cachedUser);
        setLoading(false);
      } else {
        setLoading(true);
      }

      apiGet<SessionUser>('/auth/me')
        .then((result) => {
          saveStoredUser(result);
          setUser(result);
          setLoading(false);
        })
        .catch(() => {
          setUser(null);
          setLoading(false);
        });
    };

    syncSession();
    window.addEventListener(SESSION_EVENT, syncSession);
    window.addEventListener('storage', syncSession);

    return () => {
      window.removeEventListener(SESSION_EVENT, syncSession);
      window.removeEventListener('storage', syncSession);
    };
  }, []);

  const value = useMemo(() => ({ user, loading }), [user, loading]);

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSessionContext() {
  return useContext(SessionContext);
}
