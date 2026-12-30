'use client';

import Link from 'next/link';
import React from 'react';
import { ChevronLeft } from 'lucide-react';

interface HrPageHeaderProps {
  pageTitle: string;
  hubPath?: '/hr-manager';
  hubLabel?: string;
}

export function HrPageHeader({
  pageTitle,
  hubPath = '/hr-manager',
  hubLabel = 'HR Hub',
}: HrPageHeaderProps) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
      <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-sm">
        <Link
          href={hubPath}
          aria-label={`Back to ${hubLabel}`}
          className="inline-flex items-center gap-1 font-medium text-[#0c6b53] dark:text-emerald-400 transition-opacity hover:opacity-80"
        >
          <ChevronLeft className="h-4 w-4" />
          <span>Back to {hubLabel}</span>
        </Link>
        <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">/</span>
        <span className="text-slate-500 dark:text-slate-400 truncate max-w-[240px] sm:max-w-none">
          {pageTitle}
        </span>
      </nav>
    </div>
  );
}
