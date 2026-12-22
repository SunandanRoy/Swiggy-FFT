import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import '@fontsource-variable/figtree';
import './globals.css';
import { Shell } from '@/components/Shell';
import { PlanProvider } from '@/lib/usePlan';
import { SwiggyProvider } from '@/lib/swiggyContext';
import { StoreProvider } from '@/lib/store';

export const metadata: Metadata = { title: 'MacroCFO', description: 'Close this week’s protein gap for the least money.', robots: { index: false } };
export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en"><body><StoreProvider><SwiggyProvider><PlanProvider><Shell>{children}</Shell></PlanProvider></SwiggyProvider></StoreProvider></body></html>
  );
}
