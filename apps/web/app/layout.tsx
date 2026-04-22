import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { DM_Sans, Space_Grotesk } from 'next/font/google';
import { AppShell } from '../components/app-shell';
import { SessionProvider } from '../components/session-provider';
import './globals.css';

const bodyFont = DM_Sans({ subsets: ['latin'], variable: '--app-font-body' });
const displayFont = Space_Grotesk({ subsets: ['latin'], variable: '--app-font-display' });

export const metadata: Metadata = {
  title: 'Zelalem ERP',
  description: 'ERP system for Zelalem Beer and Beverage Distribution',
};

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  // Next.js app router keeps the operator UI fast to iterate on, while Tailwind
  // and Zustand keep the frontend lightweight enough for field teams and
  // offline-friendly form flows.
  return (
    <html lang="en" className={`${bodyFont.variable} ${displayFont.variable}`}>
      <body>
        <SessionProvider>
          <AppShell>{children}</AppShell>
        </SessionProvider>
      </body>
    </html>
  );
}
