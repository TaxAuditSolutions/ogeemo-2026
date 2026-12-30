'use client';

import React, { Suspense } from 'react';
import dynamic from 'next/dynamic';
import { LoaderCircle } from 'lucide-react';

const WorkActivityView = dynamic(
  () => import('@/components/reports/work-activity-view').then((mod) => mod.WorkActivityView),
  {
    loading: () => (
      <div className="flex min-h-[60vh] w-full items-center justify-center">
        <div className="text-center space-y-3">
          <LoaderCircle className="h-8 w-8 animate-spin text-[#0c6b53] dark:text-emerald-400 mx-auto" />
          <p className="text-sm text-slate-500 dark:text-slate-400">Loading work activity report...</p>
        </div>
      </div>
    ),
  }
);

export default function WorkActivityPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[60vh] w-full items-center justify-center">
          <LoaderCircle className="h-8 w-8 animate-spin text-[#0c6b53] dark:text-emerald-400" />
        </div>
      }
    >
      <WorkActivityView />
    </Suspense>
  );
}
