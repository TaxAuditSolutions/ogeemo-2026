'use client';

import dynamic from 'next/dynamic';
import { LoaderCircle } from 'lucide-react';
import { ReportsPageHeader } from '@/components/reports/page-header';

const IncomeStatementView = dynamic(
  () => import('@/components/accounting/income-statement-view').then(mod => mod.IncomeStatementView),
  {
    loading: () => (
      <div className="flex min-h-[50vh] w-full items-center justify-center p-4">
        <div className="flex flex-col items-center gap-3">
          <LoaderCircle className="h-8 w-8 animate-spin text-[#0c6b53] dark:text-emerald-400" />
          <p className="text-sm text-slate-500 dark:text-slate-400">Loading income statement...</p>
        </div>
      </div>
    ),
    ssr: false,
  }
);

export default function IncomeStatementPage() {
  return (
    <div className="mx-auto w-full max-w-5xl space-y-6 px-4 py-6 sm:px-8 sm:py-8">
      <ReportsPageHeader pageTitle="Income Statement (T2125)" hubPath="/accounting/tax" hubLabel="Tax Center" />
      <IncomeStatementView />
    </div>
  );
}
