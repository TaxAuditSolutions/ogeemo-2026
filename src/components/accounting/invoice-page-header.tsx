'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import React, { useState } from 'react';
import { Button } from '@/components/ui/button';
import { ArrowLeft, Search } from 'lucide-react';
import { OgeemoIcon, getOgeemoIconNameForHref } from '@/components/icons/ogeemo-icons';
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from '@/components/ui/breadcrumb';
import { FinancialDiscoveryDialog } from './financial-discovery-dialog';
import { getAccountingBackLabel } from '@/lib/accounting-hub-options';
import { useAccountingWorkspace } from './accounting-workspace-shell';

interface AccountingPageHeaderProps {
  pageTitle: string;
  hubPath?: string;
  hubLabel?: string;
}

export function InvoicePageHeader({
  pageTitle,
  hubPath = '/accounting/accounts-receivable',
  hubLabel = 'Accounts Receivable',
}: AccountingPageHeaderProps) {
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const pathname = usePathname();
  const routeIcon = getOgeemoIconNameForHref(pathname) ?? 'create-invoice';
  const { isInsideWorkspace, activeSection } = useAccountingWorkspace();

  if (isInsideWorkspace) {
    // Only show a contextual back link for nested detail/editor routes (e.g. quote tracking, work order detail, create quote)
    const isNestedDetail = Boolean(
      pathname &&
        (pathname.includes('/tracking') ||
          pathname.includes('/templates') ||
          pathname.startsWith('/accounting/work-orders/') ||
          pathname === '/accounting/quotes/create'),
    );

    return (
      <div className="print:hidden flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/75 dark:border-slate-800/80 pb-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <OgeemoIcon name={routeIcon} framed={false} className="h-6 w-6 shrink-0" />
          <div className="flex min-w-0 items-center gap-2 text-sm">
            <span className="hidden sm:inline text-slate-500 dark:text-slate-400 whitespace-nowrap">
              {activeSection.label}
            </span>
            <span
              aria-hidden="true"
              className="hidden sm:inline text-slate-300 dark:text-slate-600"
            >
              /
            </span>
            <span className="truncate font-semibold text-slate-900 dark:text-slate-100">
              {pageTitle}
            </span>
          </div>
        </div>

        {isNestedDetail && hubPath && hubPath !== pathname && (
          <Button
            asChild
            variant="outline"
            size="sm"
            className="h-8 rounded-lg border-slate-200 dark:border-slate-800 text-xs font-medium whitespace-nowrap"
          >
            <Link href={hubPath} aria-label={`Return to ${hubLabel}`}>
              <ArrowLeft className="mr-1.5 h-3.5 w-3.5" />
              {hubLabel}
            </Link>
          </Button>
        )}
      </div>
    );
  }

  return (
    <>
      <div className="print:hidden flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <OgeemoIcon name={routeIcon} className="h-7 w-7" />
          <Breadcrumb>
            <BreadcrumbList>
              <BreadcrumbItem>
                <BreadcrumbLink asChild>
                  <Link href="/accounting">Accounting</Link>
                </BreadcrumbLink>
              </BreadcrumbItem>
              <BreadcrumbSeparator />
              <BreadcrumbItem>
                <BreadcrumbLink asChild>
                  <Link href={hubPath}>{hubLabel}</Link>
                </BreadcrumbLink>
              </BreadcrumbItem>
              <BreadcrumbSeparator />
              <BreadcrumbItem>
                <BreadcrumbPage>{pageTitle}</BreadcrumbPage>
              </BreadcrumbItem>
            </BreadcrumbList>
          </Breadcrumb>
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8 rounded-full hover:bg-primary/10 hover:text-primary transition-colors"
            onClick={() => setIsSearchOpen(true)}
          >
            <Search className="h-4 w-4" />
            <span className="sr-only">Financial Search</span>
          </Button>
        </div>
        <Button asChild variant="outline" size="sm">
          <Link href={hubPath} aria-label={`Return to ${hubLabel}`}>
            <ArrowLeft className="mr-2 h-4 w-4" />
            {getAccountingBackLabel(hubLabel)}
          </Link>
        </Button>
      </div>
      <FinancialDiscoveryDialog isOpen={isSearchOpen} onOpenChange={setIsSearchOpen} />
    </>
  );
}
