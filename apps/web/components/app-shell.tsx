'use client';

import type { ReactNode } from 'react';
import { useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { MobileMenu, Sidebar } from './sidebar';
import { SyncBanner } from './sync-banner';
import { useSession } from '../lib/session';

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const isLogin = pathname === '/login';
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const { user, loading } = useSession();

  useEffect(() => {
    setMobileMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!isLogin && !loading && !user) {
      router.replace('/login');
    }
  }, [isLogin, loading, router, user]);

  if (isLogin) {
    return <main className="mx-auto flex min-h-screen max-w-[1600px] items-center justify-center px-4 py-8">{children}</main>;
  }

  if (loading || !user) {
    return (
      <main className="mx-auto flex min-h-screen max-w-[1600px] items-center justify-center px-4 py-8">
        <div className="rounded-[24px] border border-white/70 bg-white/90 px-6 py-5 text-sm font-medium text-ink shadow-card">
          Checking your login...
        </div>
      </main>
    );
  }

  return (
    <main className="mx-auto min-h-screen max-w-[1600px] px-4 py-4 lg:grid lg:grid-cols-[320px_1fr] lg:gap-6 lg:px-6">
      <div className="hidden lg:block">
        <Sidebar />
      </div>

      <div className="space-y-4">
        <div className="relative lg:hidden">
          <div className="flex items-center justify-between rounded-[24px] border border-white/70 bg-white/85 px-4 py-3 shadow-card backdrop-blur">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.22em] text-forest/70">Zelalem ERP</p>
              <p className="text-sm font-semibold text-ink">Menu</p>
            </div>
            <button
              type="button"
              aria-label="Open menu"
              onClick={() => setMobileMenuOpen((current) => !current)}
              className="rounded-2xl border border-stone-200 bg-stone-50 p-3 text-ink"
            >
              <span className="block h-0.5 w-5 bg-current" />
              <span className="mt-1.5 block h-0.5 w-5 bg-current" />
              <span className="mt-1.5 block h-0.5 w-5 bg-current" />
            </button>
          </div>

          <MobileMenu open={mobileMenuOpen} onClose={() => setMobileMenuOpen(false)} />
        </div>

        <div className="rounded-[32px] border border-white/60 bg-white/30 p-4 shadow-card backdrop-blur lg:p-6">
          <SyncBanner />
          {children}
        </div>
      </div>
    </main>
  );
}
