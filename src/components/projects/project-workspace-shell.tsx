'use client';

import React from 'react';
import { OgeemoIcon, type OgeemoIconName } from '@/components/icons/ogeemo-icons';
import type { ProjectDetailTabId } from '@/components/projects/project-detail-tabs';
import { cn } from '@/lib/utils';

export const PROJECT_WORKSPACE_TABS: ReadonlyArray<{
  id: ProjectDetailTabId;
  label: string;
  icon: OgeemoIconName;
}> = [
  { id: 'overview', label: 'Project overview', icon: 'projects' },
  { id: 'tasks', label: 'Tasks & assignments', icon: 'to-do-list' },
  { id: 'schedule', label: 'Schedule', icon: 'calendar' },
  { id: 'progress', label: 'Progress', icon: 'project-status' },
  { id: 'time', label: 'Time & work records', icon: 'employee-time-log-report' },
  { id: 'notes-documents', label: 'Notes & documents', icon: 'user-notes' },
];

export const VALID_PROJECT_WORKSPACE_TABS = new Set<ProjectDetailTabId>(
  PROJECT_WORKSPACE_TABS.map((t) => t.id),
);

interface ProjectWorkspaceShellProps {
  activeTab: ProjectDetailTabId;
  onSelectTab: (tab: ProjectDetailTabId) => void;
  /** Optional contextual subtitle displayed cleanly beside the emerald Project Workspace heading. */
  subtitle?: string;
  /** Optional right-side control inside the emerald header bar (e.g. Switch project dropdown or scope label). */
  headerRight?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}

/**
 * Shared emerald-headered Project Workspace shell used on both the Projects
 * landing page (portfolio mode) and every individual project screen.
 * Keeps the exact 6 sections from the Ogeemo Project Workspace blueprint
 * aligned across the entire project management experience.
 */
export function ProjectWorkspaceShell({
  activeTab,
  onSelectTab,
  subtitle = 'Manage the project from one coordinated workspace.',
  headerRight,
  children,
  className,
}: ProjectWorkspaceShellProps) {
  return (
    <section
      aria-label="Project Workspace"
      className={cn(
        'flex flex-1 flex-col overflow-hidden rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900',
        className,
      )}
    >
      {/* Signature Deep-Emerald Project Workspace Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-[#0c6b53] dark:bg-[#095542] px-5 py-3.5 text-white">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white p-1 shadow-xs">
            <OgeemoIcon name="projects" framed={false} className="h-7 w-7" />
          </div>
          <div className="min-w-0">
            <h2 className="truncate text-base sm:text-[17px] font-bold tracking-tight leading-tight text-white">
              Project Workspace
            </h2>
            {subtitle && (
              <p className="mt-0.5 truncate text-xs text-emerald-100/90">
                {subtitle}
              </p>
            )}
          </div>
        </div>

        {headerRight && (
          <div className="flex items-center gap-2 shrink-0">{headerRight}</div>
        )}
      </div>

      {/* Horizontal 6-Icon Section Tab Strip */}
      <div className="overflow-x-auto border-b border-slate-200/85 dark:border-slate-800 bg-[#f6faf8] dark:bg-slate-900/95 px-3 sm:px-5">
        <nav
          aria-label="Project workspace sections"
          role="tablist"
          className="flex min-w-max items-center justify-between gap-1.5 sm:gap-2"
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
                  'group relative inline-flex items-center gap-2 px-3 py-3 text-sm transition-colors duration-150 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40',
                  isActive
                    ? 'font-semibold text-[#0c6b53] dark:text-emerald-300'
                    : 'font-medium text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100',
                )}
              >
                <OgeemoIcon
                  name={tab.icon}
                  framed={false}
                  className={cn(
                    'h-5 w-5 shrink-0 transition-transform duration-150',
                    isActive ? 'scale-[1.04]' : 'opacity-85 group-hover:opacity-100',
                  )}
                />
                <span>{tab.label}</span>
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-1 bottom-0 h-[2.5px] rounded-full bg-[#0c6b53] dark:bg-emerald-400"
                  />
                )}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Active Section Viewport */}
      <main className="flex-1 bg-slate-50/45 dark:bg-slate-950/35 p-4 sm:p-5">
        {children}
      </main>
    </section>
  );
}
