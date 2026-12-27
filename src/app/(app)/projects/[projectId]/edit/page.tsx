'use client';

import React, { Suspense, useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { LoaderCircle } from 'lucide-react';
import { useAuth } from '@/context/auth-context';
import { useToast } from '@/hooks/use-toast';
import { useActivityReferenceData } from '@/hooks/use-activity-reference-data';
import { getProjectById, type Project } from '@/services/project-service';
import { CreateWorkScreen } from '@/components/time/create-work-screen';
import { getProjectPath } from '@/lib/project-url';

function EditProjectPageInner() {
  const router = useRouter();
  const params = useParams();
  const { toast } = useToast();
  const { user, isLoading: isAuthLoading } = useAuth();
  const refData = useActivityReferenceData(!isAuthLoading);

  const projectParam = params?.projectId as string;
  const [resolvedProject, setResolvedProject] = useState<Project | null>(null);
  const [isResolving, setIsResolving] = useState(true);

  useEffect(() => {
    if (isAuthLoading) return;
    if (!user || !projectParam) {
      setIsResolving(false);
      return;
    }

    let cancelled = false;
    setIsResolving(true);
    getProjectById(projectParam)
      .then((found) => {
        if (cancelled) return;
        if (!found) {
          toast({
            variant: 'destructive',
            title: 'Project not found',
            description: 'Could not find the project to edit.',
          });
          router.push('/projects');
          return;
        }
        setResolvedProject(found);
      })
      .catch((error: any) => {
        if (cancelled) return;
        toast({
          variant: 'destructive',
          title: 'Could not load project',
          description: error?.message || 'Please try again.',
        });
        router.push('/projects');
      })
      .finally(() => {
        if (!cancelled) setIsResolving(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isAuthLoading, user, projectParam, router, toast]);

  if (isAuthLoading || refData.isLoading || isResolving || !resolvedProject) {
    return (
      <div className="flex h-full w-full items-center justify-center p-8">
        <LoaderCircle className="h-9 w-9 animate-spin text-primary" />
      </div>
    );
  }

  const workspacePath = getProjectPath(resolvedProject);

  return (
    <CreateWorkScreen
      initialWorkType="project"
      projectToEditId={resolvedProject.id}
      data={refData}
      backLabel={resolvedProject.name}
      onBack={() => router.push(workspacePath)}
      onSaved={() => router.push(workspacePath)}
      onProjectCreated={(newProject) => router.push(getProjectPath(newProject))}
      onProjectUpdated={(updatedId) => router.push(`/projects/${updatedId}`)}
    />
  );
}

export default function EditProjectPage() {
  return (
    <Suspense
      fallback={
        <div className="flex h-full w-full items-center justify-center p-8">
          <LoaderCircle className="h-9 w-9 animate-spin text-primary" />
        </div>
      }
    >
      <EditProjectPageInner />
    </Suspense>
  );
}
