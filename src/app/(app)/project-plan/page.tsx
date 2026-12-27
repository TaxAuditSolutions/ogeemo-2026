
'use client';

import dynamic from 'next/dynamic';
import { LoaderCircle, ArrowLeft, X } from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import React, { Suspense, useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import Link from 'next/link';
import { type Project, getProjectById } from '@/services/project-service';
import { getProjectPath } from '@/lib/project-url';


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
      getProjectById(projectId).then(data => {
        setProject(data);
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
            <h2 className="text-xl font-semibold">No Project Selected</h2>
            <p className="text-muted-foreground">Please return to the project list and select a project to plan.</p>
              <Button asChild variant="outline" className="mt-4">
                <Link href="/projects">
                    <ArrowLeft className="mr-2 h-4 w-4" />
                    Back to Projects
                </Link>
            </Button>
         </div>
       </div>
     );
  }

  return (
    <div className="w-full h-full px-12 mx-auto py-6 flex flex-col items-center">
      <header className="w-full max-w-7xl flex justify-between items-center mb-6 relative">
        <Button asChild variant="outline">
            <Link href="/projects">
                <ArrowLeft className="mr-2 h-4 w-4" />
                Back to Projects
            </Link>
        </Button>
        <div className="text-center">
            <h1 className="text-4xl font-bold font-headline text-primary">Project Planner</h1>
            {isLoading ? (
              <div className="h-12 w-64 bg-gray-200 animate-pulse rounded-md mx-auto mt-2" />
            ) : (
              <div className="bg-white border-2 border-black rounded-md px-4 py-2 mt-2">
                  <h2 className="text-2xl font-semibold text-black">{project?.name}</h2>
              </div>
            )}
        </div>
        <div className="w-48 flex justify-end items-center gap-2">
          {projectId && (
            <Button asChild variant="outline">
                <Link href={project ? getProjectPath(project, 'tasks') : `/projects/${projectId}/tasks`}>
                     <ArrowLeft className="mr-2 h-4 w-4" /> Back to Task Board
                </Link>
            </Button>
          )}
           <Button asChild variant="ghost" size="icon">
                <Link href="/projects" aria-label="Close Planner">
                    <X className="h-5 w-5" />
                </Link>
            </Button>
        </div>
      </header>
      <div className="w-full flex-1 flex justify-center">
        <ProjectStepsView projectId={projectId} />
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
