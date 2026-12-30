
'use client';

import dynamic from 'next/dynamic';
import { Skeleton } from '@/components/ui/skeleton';

const ProjectStatusSkeleton = () => (
    <div className="mx-auto w-full max-w-[1320px] space-y-6 px-4 py-6 sm:px-6 lg:px-8 animate-pulse">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200/80 dark:border-slate-800 pb-6">
            <div className="flex items-center gap-4">
                <Skeleton className="h-14 w-14 rounded-2xl" />
                <div className="space-y-2">
                    <Skeleton className="h-7 w-44 rounded-lg" />
                    <Skeleton className="h-4 w-72 rounded-md" />
                </div>
            </div>
            <Skeleton className="h-10 w-40 rounded-xl" />
        </div>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
            {[0, 1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-[380px] w-full rounded-2xl" />
            ))}
        </div>
    </div>
);


const ProjectStatusView = dynamic(
  () => import('@/components/tasks/project-status-view').then((mod) => mod.ProjectStatusView),
  {
    loading: () => <ProjectStatusSkeleton />,
  }
);


export default function ProjectStatusPage() {
  return <ProjectStatusView />;
}
