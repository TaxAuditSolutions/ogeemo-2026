'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ChevronLeft } from 'lucide-react';
import { cn } from '@/lib/utils';
import { OgeemoIcon, getOgeemoIconNameForHref, type OgeemoIconName } from '@/components/icons/ogeemo-icons';

interface SectionHeaderParent {
  label: string;
  href: string;
}

interface SectionHeaderProps {
  /** Where the labelled back link goes — the page's parent destination. */
  parent: SectionHeaderParent;
  title: string;
  description?: string;
  /** Optional explicit Ogeemo icon override; otherwise inferred from current route. */
  icon?: OgeemoIconName;
  /** Right-hand slot for page-level actions (e.g. a secondary link). */
  actions?: React.ReactNode;
  className?: string;
}

export function SectionHeader({ parent, title, description, icon, actions, className }: SectionHeaderProps) {
  const pathname = usePathname();
  const resolvedIcon = icon ?? getOgeemoIconNameForHref(pathname);

  return (
    <header className={cn('space-y-4', className)}>
      <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-sm print:hidden">
        <Link
          href={parent.href}
          aria-label={`Back to ${parent.label}`}
          className="inline-flex items-center gap-1 font-medium text-[#0c6b53] dark:text-emerald-400 transition-opacity hover:opacity-80"
        >
          <ChevronLeft className="h-4 w-4" />
          <span>Back to {parent.label}</span>
        </Link>
        <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">/</span>
        <span className="text-slate-500 dark:text-slate-400 truncate max-w-[260px] sm:max-w-none">
          {title}
        </span>
      </nav>

      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          {resolvedIcon && (
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-2 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
              <OgeemoIcon name={resolvedIcon} className="h-10 w-10" framed={false} />
            </div>
          )}
          <div className="space-y-0.5">
            <h1 className="text-2xl sm:text-3xl font-bold font-headline tracking-tight text-slate-900 dark:text-slate-100 leading-tight">
              {title}
            </h1>
            {description && (
              <p className="max-w-3xl text-sm sm:text-base text-slate-500 dark:text-slate-400">
                {description}
              </p>
            )}
          </div>
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
    </header>
  );
}
