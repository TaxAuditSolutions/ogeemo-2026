'use client';

import { useEffect, useState } from 'react';
import { useParams, usePathname, useRouter } from 'next/navigation';
import dynamic from 'next/dynamic';
import { LoaderCircle, ArrowLeft, ChevronRight, Route } from 'lucide-react';
import { Button } from '@/components/ui/button';
import Link from 'next/link';
import { getProjectById, type Project } from '@/services/project-service';
import { getProjectPath } from '@/lib/project-url';
import { registerPageTrailLabel, replaceTrailPath } from '@/components/layout/last-page-back';
import { OgeemoIcon } from '@/components/icons/ogeemo-icons';

const ProjectTasksView = dynamic(
  () => import('@/components/tasks/project-tasks-view').then((mod) => mod.ProjectTasksView),
  {
    loading: () => (
      <div className="flex h-full w-full items-center justify-center p-4">
        <LoaderCircle className="h-10 w-10 animate-spin text-primary" />
      </div>
    ),
  }
);

export default function ProjectTaskBoardPage() {
    const params = useParams();
    const pathname = usePathname();
    const router = useRouter();
    const projectParam = params.projectId as string;
    const [project, setProject] = useState<Project | null>(null);

    useEffect(() => {
        if (!projectParam || projectParam === 'inbox') return;
        let cancelled = false;
        getProjectById(projectParam)
            .then((resolved) => {
                if (cancelled || !resolved) return;
                setProject(resolved);
                const canonicalTasksPath = getProjectPath(resolved, 'tasks');
                registerPageTrailLabel(canonicalTasksPath, `${resolved.name} Board`);
                if (pathname && pathname !== canonicalTasksPath) {
                    replaceTrailPath(pathname, canonicalTasksPath, `${resolved.name} Board`);
                    router.replace(canonicalTasksPath, { scroll: false });
                }
            })
            .catch(() => {});
        return () => {
            cancelled = true;
        };
    }, [projectParam, pathname, router]);

    const workspaceHref = project ? getProjectPath(project) : `/projects/${projectParam}`;
    const plannerProjectId = project?.id || projectParam;

    return (
        <div className="mx-auto flex h-full w-full max-w-[1320px] flex-col space-y-5 px-4 py-6 sm:px-6 lg:px-8">
            <div className="space-y-3">
                <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs font-medium">
                    <Link href="/projects" className="text-primary transition-opacity hover:opacity-80">
                        Projects
                    </Link>
                    {projectParam !== 'inbox' && (
                        <>
                            <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
                            <Link href={workspaceHref} className="truncate text-primary transition-opacity hover:opacity-80">
                                {project?.name || 'Project Workspace'}
                            </Link>
                        </>
                    )}
                    <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
                    <span className="text-slate-500 dark:text-slate-400">Task Board</span>
                </nav>

                <header className="flex flex-wrap items-center justify-between gap-4">
                    <div className="flex min-w-0 items-center gap-3.5">
                        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs">
                            <OgeemoIcon name="to-do-list" framed={false} className="h-8 w-8" />
                        </div>
                        <div className="min-w-0">
                            <h1 className="truncate text-2xl sm:text-[26px] font-bold tracking-tight text-slate-900 dark:text-slate-100">
                                {project ? `${project.name} — Task Board` : 'Task Board'}
                            </h1>
                            <p className="mt-0.5 text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                                Full-screen task board · Drag cards across columns to update status
                            </p>
                        </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                        {projectParam !== 'inbox' && (
                            <Button asChild variant="outline" size="sm" className="h-9 rounded-xl text-xs font-medium whitespace-nowrap">
                                <Link href={`/project-plan?projectId=${plannerProjectId}`}>
                                    <Route className="mr-1.5 h-3.5 w-3.5" />
                                    Steps Planner
                                </Link>
                            </Button>
                        )}
                        <Button asChild variant="outline" size="sm" className="h-9 rounded-xl text-xs font-semibold text-primary whitespace-nowrap">
                            <Link href={projectParam !== 'inbox' ? workspaceHref : '/projects'}>
                                <ArrowLeft className="mr-1.5 h-3.5 w-3.5" />
                                {projectParam !== 'inbox' ? 'Back to Project Workspace' : 'Back to Projects'}
                            </Link>
                        </Button>
                    </div>
                </header>
            </div>

            <div className="flex flex-1 flex-col rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5">
                <ProjectTasksView projectId={project?.id || projectParam} embedded />
            </div>
        </div>
    );
}
