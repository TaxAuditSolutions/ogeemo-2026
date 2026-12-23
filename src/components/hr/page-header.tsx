'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import React from 'react';
import { Button } from '@/components/ui/button';
import { ArrowLeft } from 'lucide-react';
import { OgeemoIcon, getOgeemoIconNameForHref } from '@/components/icons/ogeemo-icons';
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";

interface HrPageHeaderProps {
  pageTitle: string;
  hubPath?: '/hr-manager';
  hubLabel?: string;
}

export function HrPageHeader({ pageTitle, hubPath = '/hr-manager', hubLabel = "HR Hub" }: HrPageHeaderProps) {
  const pathname = usePathname();
  const routeIcon = getOgeemoIconNameForHref(pathname) ?? 'hr-hub';

  return (
    <div className="flex items-center justify-between">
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
         <Button asChild variant="outline">
            <Link href={hubPath} aria-label={`Back to ${hubLabel}`}>
                <ArrowLeft className="mr-2 h-4 w-4" />
                Back to {hubLabel}
            </Link>
         </Button>
         <Button asChild>
            <Link href={hubPath}>
                <OgeemoIcon name="hr-hub" className="mr-2 h-4 w-4" />
                Quick Navigation
            </Link>
         </Button>
      </div>
    </div>
  );
}
