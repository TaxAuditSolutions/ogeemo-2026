'use client';

import React from 'react';
import type { ProjectDetailTabId } from '@/components/projects/project-detail-tabs';
import { cn } from '@/lib/utils';

export const PROJECT_WORKSPACE_TABS: ReadonlyArray<{
  id: ProjectDetailTabId;
  label: string;
}> = [
  { id: 'overview', label: 'Overview' },
  { id: 'tasks', label: 'Tasks & Assignments' },
  { id: 'schedule', label: 'Schedule' },
  { id: 'progress', label: 'Progress' },
  { id: 'time', label: 'Time & Work Records' },
  { id: 'notes-documents', label: 'Notes & Documents' },
];

export const VALID_PROJECT_WORKSPACE_TABS = new Set<ProjectDetailTabId>(
  PROJECT_WORKSPACE_TABS.map((t) => t.id),
);

interface ProjectWorkspaceShellProps {
  activeTab: ProjectDetailTabId;
  onSelectTab: (tab: ProjectDetailTabId) => void;
  children: React.ReactNode;
  className?: string;
}

/**
 * Clean single-elevation underline tab shell for individual Project pages.
 * Keeps all 6 workspace sections (Overview, Tasks & Assignments, Schedule,
 * Progress, Time & Work Records, Notes & Documents) directly on the canvas
 * without nested container frames.
 */
export function ProjectWorkspaceShell({
  activeTab,
  onSelectTab,
  children,
  className,
}: ProjectWorkspaceShellProps) {
  return (
    <section
      aria-label="Project Workspace"
      className={cn('flex flex-1 flex-col', className)}
    >
      {/* Horizontal Underline Tab Navigation */}
      <div className="overflow-x-auto border-b border-slate-200/85 dark:border-slate-800">
        <nav
          aria-label="Project workspace sections"
          role="tablist"
          className="flex min-w-max items-center justify-between gap-6 sm:gap-8"
        >
          {PROJECT_WORKSPACE_TABS.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => onSelectTab(tab.id)}
                className={cn(
                  'relative py-3 text-sm sm:text-[15px] transition-colors duration-150 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40',
                  isActive
                    ? 'font-semibold text-[#0c6b53] dark:text-emerald-300'
                    : 'font-medium text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100',
                )}
              >
                <span>{tab.label}</span>
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 bottom-0 h-[2.5px] rounded-full bg-[#0c6b53] dark:bg-emerald-400"
                  />
                )}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Active Section Viewport */}
      <main className="flex-1 pt-5">
        {children}
      </main>
    </section>
  );
}
