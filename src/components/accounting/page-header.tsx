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
import { useAccountingWorkspace } from './accounting-workspace-shell';

interface AccountingPageHeaderProps {
  pageTitle: string;
  hubPath?: '/accounting' | '/accounting/bks' | '/reports' | '/accounting/tax';
  hubLabel?: string;
  showLoanManagerButton?: boolean;
}

export function AccountingPageHeader({
  pageTitle,
  hubPath = '/accounting',
  hubLabel: hubLabelProp,
  showLoanManagerButton = false,
}: AccountingPageHeaderProps) {
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const pathname = usePathname();
  const pageIcon = getOgeemoIconNameForHref(pathname || undefined);
  const { isInsideWorkspace, activeSection } = useAccountingWorkspace();

  const defaultHubLabels: Record<string, string> = {
    '/accounting': 'Accounting Hub',
    '/accounting/bks': 'BKS Welcome',
    '/reports': 'Reports',
    '/accounting/tax': 'Tax Center',
  };

  const hubLabel = hubLabelProp || defaultHubLabels[hubPath] || 'Accounting Hub';

  // Inside the unified Accounting Workspace shell, keep page headers ultra-clean:
  // the workspace bar already provides section tabs, sibling sub-views, Search, and Quick Create.
  if (isInsideWorkspace) {
    const showExternalHubBack = hubPath === '/reports' && pathname !== '/reports';

    return (
      <div className="print:hidden flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/75 dark:border-slate-800/80 pb-3">
        <div className="flex min-w-0 items-center gap-2.5">
          {pageIcon && (
            <OgeemoIcon name={pageIcon} framed={false} className="h-6 w-6 shrink-0" />
          )}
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

        {(showLoanManagerButton || showExternalHubBack) && (
          <div className="flex items-center gap-2 shrink-0">
            {showLoanManagerButton && (
              <Button
                asChild
                variant="outline"
                size="sm"
                className="h-8 rounded-lg border-slate-200 dark:border-slate-800 text-xs font-medium whitespace-nowrap"
              >
                <Link href="/accounting/loan-manager">
                  <ArrowLeft className="mr-1.5 h-3.5 w-3.5" />
                  Loan Manager
                </Link>
              </Button>
            )}
            {showExternalHubBack && (
              <Button
                asChild
                variant="outline"
                size="sm"
                className="h-8 rounded-lg border-slate-200 dark:border-slate-800 text-xs font-medium whitespace-nowrap"
              >
                <Link href={hubPath}>
                  <ArrowLeft className="mr-1.5 h-3.5 w-3.5" />
                  {hubLabel}
                </Link>
              </Button>
            )}
          </div>
        )}
      </div>
    );
  }

  return (
    <>
      <div className="print:hidden flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          {pageIcon && <OgeemoIcon name={pageIcon} className="h-7 w-7 shrink-0" />}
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
        <div className="flex items-center gap-2">
          {showLoanManagerButton && (
            <Button asChild variant="outline" size="sm">
              <Link href="/accounting/loan-manager">
                <OgeemoIcon name="loan-manager" className="mr-2 h-4 w-4" /> Back to Loan Manager
              </Link>
            </Button>
          )}
          <Button asChild variant="outline" size="sm">
            <Link href={hubPath}>
              <ArrowLeft className="mr-2 h-4 w-4" />
              Back to {hubLabel}
            </Link>
          </Button>
        </div>
      </div>
      <FinancialDiscoveryDialog isOpen={isSearchOpen} onOpenChange={setIsSearchOpen} />
    </>
  );
}
