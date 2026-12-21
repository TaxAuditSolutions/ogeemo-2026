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
} from "@/components/ui/breadcrumb";
import { FinancialDiscoveryDialog } from './financial-discovery-dialog';
import { getAccountingBackLabel } from '@/lib/accounting-hub-options';

interface AccountingPageHeaderProps {
  pageTitle: string;
  hubPath?: string;
  hubLabel?: string;
}

export function InvoicePageHeader({ pageTitle, hubPath = "/accounting/accounts-receivable", hubLabel = "Accounts Receivable" }: AccountingPageHeaderProps) {
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const pathname = usePathname();
  const routeIcon = getOgeemoIconNameForHref(pathname) ?? 'create-invoice';

  return (
    <>
      <div className="flex items-center justify-between">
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
            <Button variant="ghost" size="icon" className="h-8 w-8 rounded-full hover:bg-primary/10 hover:text-primary transition-colors" onClick={() => setIsSearchOpen(true)}>
                <Search className="h-4 w-4" />
                <span className="sr-only">Financial Search</span>
            </Button>
        </div>
        <Button asChild variant="outline">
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
