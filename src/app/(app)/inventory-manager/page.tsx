'use client';

import React from 'react';
import Link from 'next/link';
import { ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { OgeemoIcon, type OgeemoIconName } from '@/components/icons/ogeemo-icons';

interface InventoryDestination {
  title: string;
  description: string;
  href: string;
  icon: OgeemoIconName;
}

const INVENTORY_DESTINATIONS: InventoryDestination[] = [
  {
    title: 'Inventory Central',
    description: 'Track stock levels, add products or supplies, and review stock movements.',
    href: '/inventory-manager/track',
    icon: 'inventory',
  },
  {
    title: 'Point of Sale',
    description: 'Ring up in-person sales, calculate tax, and automatically update inventory.',
    href: '/inventory-manager/pos',
    icon: 'point-of-sale',
  },
  {
    title: 'Inventory Guide',
    description: 'Step-by-step walkthrough for adding items, adjusting stock, and reading history.',
    href: '/learn/guides/inventory',
    icon: 'knowledge-base',
  },
];

export default function InventoryManagerPage() {
  return (
    <div className="mx-auto w-full max-w-5xl space-y-8 px-4 py-6 sm:px-8 sm:py-8">
      <header className="flex flex-wrap items-center justify-between gap-4 print:hidden">
        <div className="flex items-center gap-4">
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-2 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
            <OgeemoIcon name="inventory" className="h-10 w-10" framed={false} />
          </div>
          <div className="space-y-0.5">
            <h1 className="text-2xl sm:text-3xl font-bold font-headline tracking-tight text-slate-900 dark:text-slate-100 leading-tight">
              Inventory Manager
            </h1>
            <p className="text-sm sm:text-base text-slate-500 dark:text-slate-400">
              Track retail products, office supplies, and project materials from one workspace.
            </p>
          </div>
        </div>

        <Button
          asChild
          className="h-10 rounded-xl bg-[#0c6b53] hover:bg-[#095542] text-white px-4 font-medium shadow-xs"
        >
          <Link href="/inventory-manager/track">Open Inventory Central</Link>
        </Button>
      </header>

      <section className="space-y-4">
        <div className="space-y-0.5">
          <h2 className="text-base font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Inventory Tools
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            Manage stock quantities, process sales, or browse the setup guide.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {INVENTORY_DESTINATIONS.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="group flex items-center gap-4 rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)] transition-all duration-150 hover:-translate-y-0.5 hover:border-[#0c6b53]/40 dark:hover:border-emerald-500/40 hover:shadow-[0_8px_20px_-10px_rgba(15,23,42,0.14)]"
            >
              <div className="shrink-0 flex items-center justify-center">
                <OgeemoIcon name={item.icon} className="h-11 w-11" framed={false} />
              </div>
              <div className="h-11 w-px shrink-0 bg-slate-200/85 dark:bg-slate-800" aria-hidden="true" />
              <div className="min-w-0 flex-1 space-y-1">
                <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100 group-hover:text-[#0c6b53] dark:group-hover:text-emerald-400 transition-colors leading-snug">
                  {item.title}
                </h3>
                <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 leading-snug">
                  {item.description}
                </p>
              </div>
              <ChevronRight className="h-4 w-4 shrink-0 text-slate-300 dark:text-slate-600 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-[#0c6b53] dark:group-hover:text-emerald-400" />
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
