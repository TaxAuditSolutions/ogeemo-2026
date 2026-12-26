import { Skeleton } from '@/components/ui/skeleton';

export function ContactsSkeleton() {
  return (
    <div className="mx-auto flex min-h-full w-full max-w-[1320px] flex-col px-4 py-6 sm:px-6 lg:px-8">
      <header className="mb-6 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <Skeleton className="h-12 w-12 rounded-xl" />
          <Skeleton className="h-8 w-36 rounded-lg" />
        </div>
        <Skeleton className="h-10 w-36 rounded-xl" />
      </header>

      <div className="flex flex-1 flex-col items-start gap-5 lg:flex-row">
        <aside className="w-full shrink-0 rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 lg:w-[264px]">
          <Skeleton className="mb-3 h-4 w-20" />
          <div className="space-y-1.5">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-10 w-full rounded-lg" />
            ))}
          </div>
          <div className="my-3 border-t border-slate-100 dark:border-slate-800" />
          <Skeleton className="h-10 w-full rounded-lg" />
          <Skeleton className="mt-3 h-9 w-full rounded-lg" />
        </aside>

        <section className="min-w-0 flex-1 w-full overflow-hidden rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900">
          <div className="flex flex-col gap-3 border-b border-slate-100 dark:border-slate-800 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-2">
              <Skeleton className="h-6 w-32" />
              <Skeleton className="h-3.5 w-20" />
            </div>
            <Skeleton className="h-9 w-full sm:w-72 rounded-lg" />
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800/80 px-5 py-2">
            {Array.from({ length: 7 }).map((_, i) => (
              <div key={i} className="flex items-center justify-between gap-4 py-4">
                <div className="space-y-1.5">
                  <Skeleton className="h-4 w-44" />
                  <Skeleton className="h-3 w-28" />
                </div>
                <Skeleton className="hidden h-4 w-44 sm:block" />
                <Skeleton className="hidden h-4 w-24 md:block" />
                <Skeleton className="hidden h-4 w-20 lg:block" />
                <Skeleton className="h-6 w-12" />
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
