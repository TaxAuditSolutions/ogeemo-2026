'use client';

import Link from 'next/link';
import React from 'react';
import { ChevronLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { OgeemoIcon, getOgeemoIconNameForHref } from '@/components/icons/ogeemo-icons';

interface ReportsPageHeaderProps {
  pageTitle: string;
  hubPath?: string;
  hubLabel?: string;
  showReportsHubButton?: boolean;
}

export function ReportsPageHeader({
  pageTitle,
  hubPath = '/reports',
  hubLabel = 'Reports Hub',
  showReportsHubButton = true,
}: ReportsPageHeaderProps) {
  const targetHub = hubPath.includes('hr') ? '/hr-manager' : hubPath;
  const isReportsHub = targetHub === '/reports';
  const backLabel = isReportsHub ? 'Back to Reports Hub' : `Back to ${hubLabel}`;
  const targetIcon = getOgeemoIconNameForHref(targetHub) ?? 'reports-hub';

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
      <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-sm">
        <Link
          href={targetHub}
          className="inline-flex items-center gap-1 font-medium text-[#0c6b53] dark:text-emerald-400 transition-opacity hover:opacity-80"
        >
          <ChevronLeft className="h-4 w-4" />
          <span>{backLabel}</span>
        </Link>
        <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">/</span>
        <span className="text-slate-500 dark:text-slate-400 truncate max-w-[240px] sm:max-w-none">
          {pageTitle}
        </span>
      </nav>

      {showReportsHubButton && !isReportsHub && (
        <Button
          asChild
          variant="outline"
          size="sm"
          className="h-8 rounded-lg border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
        >
          <Link href="/reports">
            <OgeemoIcon name="reports-hub" className="mr-1.5 h-4 w-4" framed={false} />
            Reports Hub
          </Link>
        </Button>
      )}

      {!isReportsHub && !showReportsHubButton && (
        <Button
          asChild
          variant="ghost"
          size="sm"
          className="h-8 rounded-lg text-slate-600 dark:text-slate-300"
        >
          <Link href={targetHub}>
            <OgeemoIcon name={targetIcon} className="mr-1.5 h-4 w-4" framed={false} />
            {hubLabel}
          </Link>
        </Button>
      )}
    </div>
  );
}
