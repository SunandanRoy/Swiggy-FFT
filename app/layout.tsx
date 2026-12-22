import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import '@fontsource-variable/schibsted-grotesk';
import './globals.css';
import { Shell } from '@/components/Shell';
import { LiveProvider } from '@/lib/live';
import { StoreProvider } from '@/lib/store';

export const metadata: Metadata = { title: 'MacroCFO', description: 'Close this week’s protein gap for the least money.', robots: { index: false } };
export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en"><body><StoreProvider><LiveProvider><Shell>{children}</Shell></LiveProvider></StoreProvider></body></html>
  );
}
