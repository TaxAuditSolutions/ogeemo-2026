
'use client';

import dynamic from 'next/dynamic';
import { LoaderCircle, ArrowLeft, ChevronRight, ListChecks } from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import React, { Suspense, useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import Link from 'next/link';
import { type Project, getProjectById } from '@/services/project-service';
import { getProjectPath } from '@/lib/project-url';
import { OgeemoIcon } from '@/components/icons/ogeemo-icons';
import { registerPageTrailLabel } from '@/components/layout/last-page-back';

const ProjectStepsView = dynamic(
  () => import('@/components/tasks/project-steps-view').then(mod => mod.default),
  {
    loading: () => (
      <div className="flex h-full w-full items-center justify-center p-4">
        <div className="flex flex-col items-center gap-4">
          <LoaderCircle className="h-10 w-10 animate-spin text-primary" />
          <p className="text-muted-foreground">Loading Project Planner...</p>
        </div>
      </div>
    ),
  }
);

function ProjectPlanPageContent() {
  const searchParams = useSearchParams();
  const projectId = searchParams.get('projectId');
  const [project, setProject] = useState<Project | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    if (projectId) {
      getProjectById(projectId)
        .then(data => {
          setProject(data);
          if (data) {
            registerPageTrailLabel(`/project-plan?projectId=${projectId}`, `${data.name} Planner`);
          }
          setIsLoading(false);
        })
        .catch(() => {
          setIsLoading(false);
        });
    } else {
      setIsLoading(false);
    }
  }, [projectId]);

  if (!projectId) {
     return (
       <div className="flex h-full w-full items-center justify-center p-4">
         <div className="text-center">
            <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-100">No Project Selected</h2>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              Please return to Projects and select a project to plan.
            </p>
              <Button asChild variant="outline" className="mt-4 rounded-xl">
                <Link href="/projects">
                    <ArrowLeft className="mr-2 h-4 w-4" />
                    Back to Projects
                </Link>
            </Button>
         </div>
       </div>
     );
  }

  const workspaceHref = project ? getProjectPath(project) : `/projects/${projectId}`;
  const tasksHref = project ? getProjectPath(project, 'tasks') : `/projects/${projectId}/tasks`;

  return (
    <div className="mx-auto flex h-full w-full max-w-[1160px] flex-col space-y-5 px-4 py-6 sm:px-6 lg:px-8">
      <div className="space-y-3">
        <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs font-medium">
          <Link href="/projects" className="text-primary transition-opacity hover:opacity-80">
            Projects
          </Link>
          <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
          <Link href={workspaceHref} className="truncate text-primary transition-opacity hover:opacity-80">
            {project?.name || 'Project Workspace'}
          </Link>
          <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
          <span className="text-slate-500 dark:text-slate-400">Steps Planner</span>
        </nav>

        <header className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex min-w-0 items-center gap-3.5">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs">
              <OgeemoIcon name="projects" framed={false} className="h-8 w-8" />
            </div>
            <div className="min-w-0">
              {isLoading ? (
                <div className="h-7 w-56 rounded bg-slate-200/80 dark:bg-slate-800 animate-pulse" />
              ) : (
                <h1 className="truncate text-2xl sm:text-[26px] font-bold tracking-tight text-slate-900 dark:text-slate-100">
                  {project ? `${project.name} — Steps Planner` : 'Steps Planner'}
                </h1>
              )}
              <p className="mt-0.5 text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                Outline steps in order · Every step syncs directly to the project task board
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button asChild variant="outline" size="sm" className="h-9 rounded-xl text-xs font-medium whitespace-nowrap">
              <Link href={tasksHref}>
                <ListChecks className="mr-1.5 h-3.5 w-3.5" />
                Task Board
              </Link>
            </Button>
            <Button asChild variant="outline" size="sm" className="h-9 rounded-xl text-xs font-semibold text-primary whitespace-nowrap">
              <Link href={workspaceHref}>
                <ArrowLeft className="mr-1.5 h-3.5 w-3.5" />
                Back to Project Workspace
              </Link>
            </Button>
          </div>
        </header>
      </div>

      <div className="w-full flex-1 flex justify-center">
        <ProjectStepsView projectId={project?.id || projectId} />
      </div>
    </div>
  );
}


export default function ProjectPlanPage() {
    return (
        <Suspense fallback={
            <div className="flex h-full w-full items-center justify-center p-4">
                <LoaderCircle className="h-10 w-10 animate-spin text-primary" />
            </div>
        }>
            <ProjectPlanPageContent />
        </Suspense>
    );
}
