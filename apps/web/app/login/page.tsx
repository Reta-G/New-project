'use client';

import Image from 'next/image';
import { FormEvent, useState } from 'react';
import { useRouter } from 'next/navigation';
import { loginRequest, saveSessionToken } from '../../lib/api';

export default function LoginPage() {
  const router = useRouter();
  const [message, setMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setMessage(null);

    const formData = new FormData(event.currentTarget);

    try {
      const response = await loginRequest(String(formData.get('email')), String(formData.get('password')));
      saveSessionToken(response.accessToken, response.user);
      setMessage(`Signed in as ${response.user.fullName} (${response.user.role}).`);
      router.push('/dashboard');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to sign in');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="grid w-full max-w-6xl gap-8 lg:grid-cols-[1.1fr_0.9fr]">
      <section className="hero-auth rounded-[36px] p-8 text-white shadow-card lg:p-10">
        <div className="max-w-md rounded-[28px] bg-white/10 p-4 backdrop-blur">
          <Image
            src="/zelalem-logo.png"
            alt="Zelalem Beer and Beverage Distribution logo"
            width={320}
            height={240}
            className="h-auto w-full"
            priority
          />
        </div>
        <p className="mt-8 text-xs font-semibold uppercase tracking-[0.28em] text-white/70">Zelalem Beer and Beverage Distribution</p>
        <h1 className="font-display mt-3 text-4xl font-semibold">
          Manage sales, stock, labour, cash, and daily closing.
        </h1>
      </section>

      <section className="rounded-[36px] bg-white/88 p-8 shadow-card">
        <p className="text-xs font-semibold uppercase tracking-[0.26em] text-forest/70">Secure Access</p>
        <h2 className="font-display mt-3 text-3xl font-semibold text-ink">
          Sign in to the Zelalem ERP workspace.
        </h2>
        <form className="mt-6 grid gap-4" onSubmit={handleSubmit}>
          <label className="grid gap-2 text-sm font-medium text-ink">
            Email
            <input
              name="email"
              type="email"
              autoComplete="email"
              defaultValue="admin@zelalem.et"
              suppressHydrationWarning
              className="rounded-2xl border border-stone-200 bg-stone-50 px-4 py-3"
            />
          </label>
          <label className="grid gap-2 text-sm font-medium text-ink">
            Password
            <input
              name="password"
              type="password"
              autoComplete="current-password"
              defaultValue="Password123!"
              suppressHydrationWarning
              className="rounded-2xl border border-stone-200 bg-stone-50 px-4 py-3"
            />
          </label>
          <button type="submit" disabled={submitting} className="rounded-full bg-forest px-6 py-3 text-sm font-semibold text-white">
            {submitting ? 'Signing in...' : 'Sign In'}
          </button>
        </form>
        <div className="mt-6 rounded-2xl bg-stone-100 px-4 py-4 text-sm text-slate-700">
          <p className="font-semibold text-ink">Default accounts</p>
          <p className="mt-2">Admin: admin@zelalem.et</p>
          <p>Manager: manager@zelalem.et</p>
          <p>Sales: sales@zelalem.et</p>
          <p className="mt-2">Password for seeded users: Password123!</p>
        </div>
        {message ? <p className="mt-4 rounded-2xl bg-stone-100 px-4 py-3 text-sm text-ink">{message}</p> : null}
      </section>
    </div>
  );
}
