'use client';

import React, { Suspense, useMemo } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { LoaderCircle } from 'lucide-react';
import { useAuth } from '@/context/auth-context';
import { useActivityReferenceData } from '@/hooks/use-activity-reference-data';
import { CreateWorkScreen } from '@/components/time/create-work-screen';
import { getProjectPath } from '@/lib/project-url';

function CreateProjectPageInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { isLoading: isAuthLoading } = useAuth();
  const refData = useActivityReferenceData(!isAuthLoading);

  const projectToEditId = searchParams?.get('projectId') || null;
  const contactId = searchParams?.get('contactId') || null;
  const initialTitle = searchParams?.get('title') || undefined;
  const initialDescription = searchParams?.get('description') || undefined;

  const initialValues = useMemo(
    () => ({
      ...(initialTitle ? { title: initialTitle } : {}),
      ...(initialDescription ? { description: initialDescription } : {}),
      ...(contactId ? { contactId } : {}),
    }),
    [initialTitle, initialDescription, contactId],
  );

  if (isAuthLoading || refData.isLoading) {
    return (
      <div className="flex h-full w-full items-center justify-center p-8">
        <LoaderCircle className="h-9 w-9 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <CreateWorkScreen
      initialWorkType="project"
      projectToEditId={projectToEditId}
      initialValues={initialValues}
      data={refData}
      backLabel="Projects"
      onBack={() => router.push('/projects')}
      onSaved={() => router.push('/event-manager')}
      onProjectCreated={(newProject) => router.push(getProjectPath(newProject))}
      onProjectUpdated={(projectId) => router.push(`/projects/${projectId}`)}
    />
  );
}

export default function CreateProjectPage() {
  return (
    <Suspense
      fallback={
        <div className="flex h-full w-full items-center justify-center p-8">
          <LoaderCircle className="h-9 w-9 animate-spin text-primary" />
        </div>
      }
    >
      <CreateProjectPageInner />
    </Suspense>
  );
}
