'use client';

import React, { Suspense } from 'react';
import { LoaderCircle } from 'lucide-react';
import { ProjectListView } from '@/components/tasks/project-list-view';

export default function AllProjectsListPage() {
  return (
    <Suspense
      fallback={
        <div className="flex h-screen w-full items-center justify-center">
          <LoaderCircle className="h-10 w-10 animate-spin text-primary" />
        </div>
      }
    >
      <ProjectListView />
    </Suspense>
  );
}
