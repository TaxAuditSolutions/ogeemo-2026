'use client';

import React, { Suspense, useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { LoaderCircle } from 'lucide-react';
import { ProjectDetailWorkspace } from '@/components/projects/project-detail-workspace';

function ProjectDetailPageInner() {
  const params = useParams();
  const router = useRouter();
  const projectId = params?.projectId as string;

  useEffect(() => {
    if (projectId === 'inbox') {
      router.replace('/projects/inbox/tasks');
    }
  }, [projectId, router]);

  if (!projectId || projectId === 'inbox') {
    return (
      <div className="flex h-full w-full items-center justify-center p-8">
        <LoaderCircle className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return <ProjectDetailWorkspace projectId={projectId} />;
}

export default function ProjectDetailPage() {
  return (
    <Suspense
      fallback={
        <div className="flex h-full w-full items-center justify-center p-8">
          <LoaderCircle className="h-8 w-8 animate-spin text-primary" />
        </div>
      }
    >
      <ProjectDetailPageInner />
    </Suspense>
  );
}
