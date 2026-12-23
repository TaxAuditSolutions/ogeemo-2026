
'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import React from 'react';
import { Button } from '@/components/ui/button';
import { OgeemoIcon, getOgeemoIconNameForHref } from '@/components/icons/ogeemo-icons';
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";

interface ReportsPageHeaderProps {
  pageTitle: string;
  hubPath?: string;
  hubLabel?: string;
  showReportsHubButton?: boolean;
}

export function ReportsPageHeader({ pageTitle, hubPath = "/reports", hubLabel = "Reports Hub", showReportsHubButton = true }: ReportsPageHeaderProps) {
  const pathname = usePathname();
  const routeIcon = getOgeemoIconNameForHref(pathname) ?? 'reports-hub';
  const targetHub = hubPath.includes('hr') ? '/hr-manager' : hubPath;
  const targetLabel = hubPath.includes('hr') ? 'Quick Navigation' : hubLabel;
  const targetIcon = getOgeemoIconNameForHref(targetHub) ?? (hubPath.includes('hr') ? 'hr-hub' : 'reports-hub');

  return (
    <div className="flex items-center justify-between print:hidden">
      <div className="flex items-center gap-3">
        <OgeemoIcon name={routeIcon} className="h-7 w-7" />
        <Breadcrumb>
          <BreadcrumbList>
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
      </div>
      <div className="flex items-center gap-2">
        {showReportsHubButton && (
          <Button asChild variant="outline">
              <Link href="/reports">
                  <OgeemoIcon name="reports-hub" className="mr-2 h-4 w-4" />
                  Reports Hub
              </Link>
          </Button>
        )}
        <Button asChild>
            <Link href={targetHub}>
            <OgeemoIcon name={targetIcon} className="mr-2 h-4 w-4" />
            {targetLabel}
            </Link>
        </Button>
      </div>
    </div>
  );
}
