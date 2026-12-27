'use client';

import { useEffect, useState } from 'react';
import { useParams, usePathname, useRouter } from 'next/navigation';
import dynamic from 'next/dynamic';
import { LoaderCircle, ArrowLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';
import Link from 'next/link';
import { getProjectById, type Project } from '@/services/project-service';
import { getProjectPath } from '@/lib/project-url';
import { registerPageTrailLabel, replaceTrailPath } from '@/components/layout/last-page-back';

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
        <div className="p-4 sm:p-6 space-y-4 flex flex-col items-center h-full">
            <header className="w-full max-w-7xl flex justify-between items-center gap-2">
                <div className="flex items-center gap-2">
                    <Button asChild variant="outline">
                        <Link href="/projects">
                            <ArrowLeft className="mr-2 h-4 w-4" />
                            Back to Projects
                        </Link>
                    </Button>
                    {projectParam !== 'inbox' && (
                        <Button asChild variant="outline">
                            <Link href={workspaceHref}>
                                Project Workspace
                            </Link>
                        </Button>
                    )}
                </div>
                <div className="text-center">
                    <h1 className="text-4xl font-bold font-headline text-primary">
                        {project ? `${project.name} Board` : 'Project Board'}
                    </h1>
                </div>
                <div className="w-48 flex justify-end">
                    <Button asChild variant="outline">
                        <Link href={`/project-plan?projectId=${plannerProjectId}`}>
                            <ArrowLeft className="mr-2 h-4 w-4" /> Back to Planner
                        </Link>
                    </Button>
                </div>
            </header>
            
            <ProjectTasksView projectId={project?.id || projectParam} />
        </div>
    );
}
