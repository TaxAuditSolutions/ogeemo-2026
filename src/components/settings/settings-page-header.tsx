'use client';

import Link from 'next/link';
import React from 'react';
import { ChevronLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { OgeemoIcon } from '@/components/icons/ogeemo-icons';

interface SettingsPageHeaderProps {
  pageTitle: string;
}

export function SettingsPageHeader({ pageTitle }: SettingsPageHeaderProps) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
      <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-sm">
        <Link
          href="/settings"
          className="inline-flex items-center gap-1 font-medium text-[#0c6b53] dark:text-emerald-400 transition-opacity hover:opacity-80"
        >
          <ChevronLeft className="h-4 w-4" />
          <span>Back to Settings</span>
        </Link>
        <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">/</span>
        <span className="text-slate-500 dark:text-slate-400 truncate max-w-[240px] sm:max-w-none">
          {pageTitle}
        </span>
      </nav>

      <Button
        asChild
        variant="outline"
        size="sm"
        className="h-8 rounded-lg border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
      >
        <Link href="/about">
          <OgeemoIcon name="ogeemo-web" className="mr-1.5 h-4 w-4" framed={false} />
          About Ogeemo
        </Link>
      </Button>
    </div>
  );
}
