
'use client';

import React, { Suspense } from 'react';
import { LoaderCircle } from 'lucide-react';
import { AccountingHubView } from '@/components/accounting/accounting-hub-view';

export default function AccountingHubPage() {
  return (
    <Suspense
      fallback={
        <div className="flex h-full w-full items-center justify-center p-8">
          <LoaderCircle className="h-10 w-10 animate-spin text-primary" />
        </div>
      }
    >
      <AccountingHubView />
    </Suspense>
  );
}


