import { LoaderCircle } from 'lucide-react';

export function CalendarSkeleton() {
  return (
    <div className="w-full h-full flex flex-col gap-4 px-4 sm:px-6 py-4 bg-slate-50/40 dark:bg-background">
      {/* Header skeleton */}
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="h-11 w-11 rounded-xl bg-slate-200/70 dark:bg-slate-800 animate-pulse" />
          <div className="space-y-1.5">
            <div className="h-6 w-28 rounded bg-slate-200/70 dark:bg-slate-800 animate-pulse" />
            <div className="h-3.5 w-44 rounded bg-slate-200/60 dark:bg-slate-800/70 animate-pulse" />
          </div>
        </div>
        <div className="h-9 w-36 rounded-md bg-slate-200/70 dark:bg-slate-800 animate-pulse" />
      </div>

      {/* Controls skeleton */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <div className="h-9 w-16 rounded-md bg-slate-200/70 dark:bg-slate-800 animate-pulse" />
          <div className="h-9 w-16 rounded-md bg-slate-200/70 dark:bg-slate-800 animate-pulse" />
          <div className="h-9 w-40 rounded-md bg-slate-200/70 dark:bg-slate-800 animate-pulse" />
        </div>
        <div className="flex items-center gap-2">
          <div className="h-9 w-44 rounded-lg bg-slate-200/70 dark:bg-slate-800 animate-pulse" />
          <div className="h-9 w-28 rounded-md bg-slate-200/70 dark:bg-slate-800 animate-pulse" />
          <div className="h-9 w-32 rounded-md bg-slate-200/70 dark:bg-slate-800 animate-pulse" />
        </div>
      </div>

      {/* Workspace split skeleton */}
      <div className="flex flex-1 min-h-[420px] gap-4">
        <div className="flex-1 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-950 flex items-center justify-center">
          <div className="flex flex-col items-center gap-3">
            <LoaderCircle className="h-8 w-8 animate-spin text-emerald-700" />
            <p className="text-xs font-medium text-slate-500">Loading Calendar...</p>
          </div>
        </div>
        <div className="hidden lg:block w-[272px] xl:w-[296px] rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-950 p-4 space-y-3">
          <div className="h-5 w-32 rounded bg-slate-200/70 dark:bg-slate-800 animate-pulse" />
          <div className="h-3 w-44 rounded bg-slate-200/60 dark:bg-slate-800/70 animate-pulse" />
          <div className="space-y-2.5 pt-2">
            <div className="h-16 rounded-lg bg-slate-100 dark:bg-slate-900 animate-pulse" />
            <div className="h-16 rounded-lg bg-slate-100 dark:bg-slate-900 animate-pulse" />
            <div className="h-16 rounded-lg bg-slate-100 dark:bg-slate-900 animate-pulse" />
          </div>
        </div>
      </div>
    </div>
  );
}
