'use client';

import Image from 'next/image';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { clearSessionToken } from '../lib/api';
import { roleLabel, visibleNavLinks } from '../lib/permissions';
import { useSession } from '../lib/session';

const links = [
  { href: '/dashboard', label: 'Dashboard' },
  { href: '/records', label: 'Records' },
  { href: '/sales', label: 'Quick Sale' },
  { href: '/inventory', label: 'Inventory' },
  { href: '/procurement', label: 'Procurement' },
  { href: '/expenses', label: 'Expenses' },
  { href: '/logistics', label: 'Logistics' },
  { href: '/reports', label: 'Reports' },
  { href: '/team', label: 'Team' },
];

function NavLinks({
  compact = false,
  onNavigate,
}: {
  compact?: boolean;
  onNavigate?: () => void;
}) {
  const pathname = usePathname();
  const { user, loading } = useSession();
  const allowedLinks = loading ? [] : visibleNavLinks(user?.role);

  return (
    <nav className={compact ? 'grid grid-cols-2 gap-2' : 'grid gap-2'}>
      {links.filter((link) => allowedLinks.includes(link.href)).map((link) => {
        const active = pathname === link.href;

        return (
          <Link
            key={link.href}
            href={link.href}
            onClick={onNavigate}
            className={`rounded-2xl px-4 py-3 text-sm font-medium transition ${
              active
                ? 'bg-forest text-white'
                : 'bg-stone-100/70 text-ink hover:bg-citrus/20'
            }`}
          >
            {link.label}
          </Link>
        );
      })}
    </nav>
  );
}

function LogoutButton({ onNavigate }: { onNavigate?: () => void }) {
  const router = useRouter();

  return (
    <button
      type="button"
      onClick={() => {
        clearSessionToken();
        router.push('/login');
        onNavigate?.();
      }}
      className="w-full rounded-2xl border border-stone-200 bg-white px-4 py-3 text-sm font-semibold text-ink"
    >
      Log Out
    </button>
  );
}

function SidebarContent() {
  const { user, loading } = useSession();

  return (
    <>
      <div className="mb-8">
        <div className="rounded-[24px] bg-gradient-to-br from-[#fff7ea] to-[#f5e7ca] p-4">
          <Image
            src="/zelalem-logo.png"
            alt="Zelalem Beer and Beverage Distribution logo"
            width={220}
            height={180}
            className="h-auto w-full"
            priority
          />
        </div>
        <p className="mt-4 text-xs font-semibold uppercase tracking-[0.28em] text-forest/70">Zelalem ERP</p>
        <h1 className="mt-2 text-2xl font-semibold text-ink">Beer and beverage distribution, built for fast daily control.</h1>
        <p className="mt-3 rounded-2xl bg-stone-100 px-3 py-2 text-sm text-slate-700">
          Signed in as <span className="font-semibold text-ink">{loading ? 'Loading...' : roleLabel(user)}</span>
        </p>
      </div>
      <NavLinks />
      <div className="mt-6">
        <LogoutButton />
      </div>
    </>
  );
}

export function Sidebar() {
  return (
    <aside className="rounded-[28px] border border-white/70 bg-white/80 p-5 shadow-card backdrop-blur">
      <SidebarContent />
    </aside>
  );
}

export function MobileMenu({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { user, loading } = useSession();

  if (!open) {
    return null;
  }

  return (
    <>
      <button
        type="button"
        aria-label="Close menu"
        className="fixed inset-0 z-30 bg-[#102233]/10 lg:hidden"
        onClick={onClose}
      />
      <div className="absolute left-0 right-0 top-full z-40 mt-3 rounded-[26px] border border-white/80 bg-white/95 p-4 shadow-card backdrop-blur lg:hidden">
        <div className="mb-4 flex items-center gap-3 rounded-2xl bg-stone-50 px-3 py-3">
          <div className="w-14 shrink-0 overflow-hidden rounded-2xl bg-gradient-to-br from-[#fff7ea] to-[#f5e7ca] p-2">
            <Image
              src="/zelalem-logo.png"
              alt="Zelalem Beer and Beverage Distribution logo"
              width={80}
              height={60}
              className="h-auto w-full"
              priority
            />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-forest/70">Zelalem ERP</p>
            <p className="truncate text-sm font-semibold text-ink">
              Signed in as {loading ? 'Loading...' : roleLabel(user)}
            </p>
          </div>
        </div>

        <NavLinks compact onNavigate={onClose} />

        <div className="mt-4">
          <LogoutButton onNavigate={onClose} />
        </div>
      </div>
    </>
  );
}
