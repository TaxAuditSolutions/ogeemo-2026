'use client';

import React, { Suspense } from 'react';
import { LoaderCircle } from 'lucide-react';
import { ProjectsHubView } from '@/components/projects/projects-hub-view';

export default function ProjectsPage() {
  return (
    <Suspense
      fallback={
        <div className="flex h-screen w-full items-center justify-center">
          <LoaderCircle className="h-10 w-10 animate-spin text-primary" />
        </div>
      }
    >
      <ProjectsHubView />
    </Suspense>
  );
}
