'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { format, isBefore, startOfDay } from 'date-fns';
import { ChevronRight, Plus } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { OgeemoIcon, type OgeemoIconName } from '@/components/icons/ogeemo-icons';
import { useAuth } from '@/context/auth-context';
import { getProjects, type Project } from '@/services/project-service';
import { getContacts, type Contact } from '@/services/contact-service';
import { getProjectPath } from '@/lib/project-url';
import {
  readRecentProjectIds,
  recordRecentProjectVisit,
  selectRecentProjects,
} from '@/lib/recent-projects';
import { subscribeToCopilotWorkflowEvent } from '@/lib/copilot-workflow-events';
import type { ProjectStatus } from '@/types/calendar-types';
import { cn } from '@/lib/utils';

const STATUS_LABEL: Record<ProjectStatus, string> = {
  active: 'Active',
  'on-hold': 'On hold',
  planning: 'Planning',
  completed: 'Completed',
};

const STATUS_BADGE_CLASS: Record<ProjectStatus, string> = {
  active: 'bg-[#e6f4ee] text-[#0c6b53] dark:bg-emerald-950/60 dark:text-emerald-300',
  'on-hold': 'bg-[#fdf1dc] text-[#9a6314] dark:bg-amber-950/60 dark:text-amber-300',
  planning: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
  completed: 'bg-slate-100 text-slate-500 dark:bg-slate-800/70 dark:text-slate-400',
};

function parseProjectDate(value?: Date | string | null): Date | null {
  if (!value) return null;
  const d = value instanceof Date ? value : new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

function getContactDisplayName(contact?: Contact | null): string {
  if (!contact) return '';
  return contact.businessName?.trim() || contact.name?.trim() || '';
}

const QUICK_ACCESS_ITEMS: ReadonlyArray<{
  id: string;
  label: string;
  description: string;
  href: string;
  icon: OgeemoIconName;
}> = [
  {
    id: 'projects-list',
    label: 'Projects List',
    description: 'Search, filter, and sort all projects',
    href: '/projects/list',
    icon: 'projects',
  },
  {
    id: 'project-board',
    label: 'Project Board',
    description: 'Track project status by stage',
    href: '/project-status',
    icon: 'project-status',
  },
  {
    id: 'idea-board',
    label: 'Idea Board',
    description: 'Capture ideas before launching projects',
    href: '/idea-board',
    icon: 'idea-board',
  },
];

export function ProjectsHubView() {
  const router = useRouter();
  const { user, isLoading: isAuthLoading } = useAuth();

  const [projects, setProjects] = useState<Project[]>([]);
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [recentIds, setRecentIds] = useState<string[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const loadData = useCallback(async () => {
    if (!user?.uid) {
      setIsLoading(false);
      return;
    }
    setIsLoading(true);
    try {
      const [fetchedProjects, fetchedContacts] = await Promise.all([
        getProjects(user.uid).catch(() => [] as Project[]),
        getContacts().catch(() => [] as Contact[]),
      ]);
      setProjects(fetchedProjects);
      setContacts(fetchedContacts);
      setRecentIds(readRecentProjectIds(user.uid));
    } finally {
      setIsLoading(false);
    }
  }, [user?.uid]);

  useEffect(() => {
    if (!isAuthLoading) {
      void loadData();
    }
  }, [isAuthLoading, loadData]);

  useEffect(
    () =>
      subscribeToCopilotWorkflowEvent('copilot:data_changed', ({ areas }) => {
        if (areas.includes('projects') || areas.includes('calendar')) void loadData();
      }),
    [loadData],
  );

  const contactById = useMemo(
    () => new Map(contacts.map((contact) => [contact.id, contact])),
    [contacts],
  );

  const recentProjects = useMemo(
    () => selectRecentProjects(projects, recentIds, 3),
    [projects, recentIds],
  );

  const today = useMemo(() => startOfDay(new Date()), []);

  const handleOpenProject = (project: Project) => {
    recordRecentProjectVisit(project.id, user?.uid);
    router.push(getProjectPath(project));
  };

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-6 sm:px-8 sm:py-8 space-y-8">
      {/* Header matching Activity Manager & Julie's Projects mockup */}
      <header className="flex items-center gap-4">
        <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-2 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
          <OgeemoIcon name="projects" className="h-10 w-10" framed={false} />
        </div>
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold font-headline tracking-tight text-slate-900 dark:text-slate-100">
            Projects
          </h1>
          <p className="mt-0.5 text-sm sm:text-base text-slate-500 dark:text-slate-400">
            What would you like to do?
          </p>
        </div>
      </header>

      {/* Primary 2-Card Action Row */}
      <section aria-label="Primary project actions" className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {/* Create a Project */}
        <button
          type="button"
          onClick={() => router.push('/projects/create')}
          className="group flex w-full items-center gap-5 sm:gap-6 rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 px-6 py-6 sm:px-7 sm:py-7 text-left shadow-[0_1px_3px_rgba(15,23,42,0.04)] transition-all duration-150 hover:-translate-y-0.5 hover:border-[#0c6b53]/40 hover:shadow-[0_8px_20px_-10px_rgba(15,23,42,0.14)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
        >
          <div className="relative flex h-16 w-16 sm:h-[72px] sm:w-[72px] shrink-0 items-center justify-center transition-transform duration-150 group-hover:scale-[1.03]">
            <OgeemoIcon name="projects" className="h-full w-full" framed={false} />
            <span
              aria-hidden="true"
              className="absolute -bottom-0.5 -right-0.5 flex h-6 w-6 items-center justify-center rounded-full border-2 border-white dark:border-slate-900 bg-[#0c6b53] text-white shadow-xs"
            >
              <Plus className="h-3.5 w-3.5 stroke-[2.75]" />
            </span>
          </div>

          <div
            className="h-14 w-px shrink-0 bg-slate-200/85 dark:bg-slate-800"
            aria-hidden="true"
          />

          <div className="min-w-0 flex-1">
            <h2 className="text-base sm:text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100 group-hover:text-[#0c6b53] dark:group-hover:text-emerald-300 transition-colors">
              Create a Project
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
              Establish a new project and start planning the work.
            </p>
          </div>

          <ChevronRight className="h-5 w-5 shrink-0 text-slate-400 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-[#0c6b53] dark:group-hover:text-emerald-300" />
        </button>

        {/* Manage Projects */}
        <button
          type="button"
          onClick={() => router.push('/projects/list')}
          className="group flex w-full items-center gap-5 sm:gap-6 rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 px-6 py-6 sm:px-7 sm:py-7 text-left shadow-[0_1px_3px_rgba(15,23,42,0.04)] transition-all duration-150 hover:-translate-y-0.5 hover:border-[#0c6b53]/40 hover:shadow-[0_8px_20px_-10px_rgba(15,23,42,0.14)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
        >
          <div className="flex h-16 w-16 sm:h-[72px] sm:w-[72px] shrink-0 items-center justify-center transition-transform duration-150 group-hover:scale-[1.03]">
            <OgeemoIcon name="project-status" className="h-full w-full" framed={false} />
          </div>

          <div
            className="h-14 w-px shrink-0 bg-slate-200/85 dark:bg-slate-800"
            aria-hidden="true"
          />

          <div className="min-w-0 flex-1">
            <h2 className="text-base sm:text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100 group-hover:text-[#0c6b53] dark:group-hover:text-emerald-300 transition-colors">
              Manage Projects
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
              Find existing projects, review status and manage work.
            </p>
          </div>

          <ChevronRight className="h-5 w-5 shrink-0 text-slate-400 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-[#0c6b53] dark:group-hover:text-emerald-300" />
        </button>
      </section>

      {/* Recent Projects List */}
      <section aria-label="Recent projects" className="space-y-3.5">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Recent projects
          </h2>
          {projects.length > 0 && (
            <Link
              href="/projects/list"
              className="text-xs sm:text-sm font-medium text-[#0c6b53] dark:text-emerald-400 hover:underline whitespace-nowrap"
            >
              View all ({projects.length}) →
            </Link>
          )}
        </div>

        <div className="overflow-hidden rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          {isLoading || isAuthLoading ? (
            <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {[0, 1, 2].map((i) => (
                <div key={i} className="flex items-center justify-between gap-4 px-5 py-4 animate-pulse">
                  <div className="flex items-center gap-3.5">
                    <div className="h-9 w-9 rounded-lg bg-slate-200/75 dark:bg-slate-800" />
                    <div className="space-y-2">
                      <div className="h-4 w-48 rounded bg-slate-200/80 dark:bg-slate-800" />
                      <div className="h-3 w-32 rounded bg-slate-100 dark:bg-slate-800/70" />
                    </div>
                  </div>
                  <div className="h-6 w-20 rounded-full bg-slate-100 dark:bg-slate-800" />
                  <div className="h-4 w-24 rounded bg-slate-100 dark:bg-slate-800" />
                </div>
              ))}
            </div>
          ) : recentProjects.length > 0 ? (
            <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {recentProjects.map((project) => {
                const statusKey: ProjectStatus = project.status || 'planning';
                const contact = project.contactId ? contactById.get(project.contactId) : null;
                const clientName = getContactDisplayName(contact) || 'Internal project';
                const targetDate = parseProjectDate(project.endDate);
                const isOverdue = Boolean(
                  targetDate &&
                    statusKey !== 'completed' &&
                    isBefore(startOfDay(targetDate), today),
                );

                return (
                  <button
                    key={project.id}
                    type="button"
                    onClick={() => handleOpenProject(project)}
                    className="group grid w-full grid-cols-[minmax(0,1fr)_auto] sm:grid-cols-[minmax(0,1fr)_120px_140px_24px] items-center gap-3 sm:gap-4 px-5 py-4 text-left transition-colors duration-150 hover:bg-emerald-50/35 dark:hover:bg-emerald-950/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary/40"
                  >
                    {/* Project + Client */}
                    <div className="flex min-w-0 items-center gap-3.5">
                      <OgeemoIcon name="projects" framed={false} className="h-9 w-9 shrink-0" />
                      <div className="min-w-0">
                        <p className="truncate text-[15px] font-semibold text-slate-900 dark:text-slate-100 group-hover:text-[#0c6b53] dark:group-hover:text-emerald-300 transition-colors">
                          {project.name}
                        </p>
                        <p className="mt-0.5 truncate text-xs sm:text-[13px] text-slate-500 dark:text-slate-400">
                          {clientName}
                        </p>
                      </div>
                    </div>

                    {/* Status */}
                    <div className="hidden sm:flex justify-center">
                      <span
                        className={cn(
                          'inline-flex min-w-[82px] items-center justify-center rounded-full px-3 py-1 text-xs font-medium whitespace-nowrap',
                          STATUS_BADGE_CLASS[statusKey],
                        )}
                      >
                        {STATUS_LABEL[statusKey]}
                      </span>
                    </div>

                    {/* Target Date + Overdue */}
                    <div className="hidden sm:block text-left">
                      {targetDate ? (
                        <div>
                          <span className="block text-sm font-medium tabular-nums text-slate-700 dark:text-slate-200 whitespace-nowrap">
                            {format(targetDate, 'MMM d, yyyy')}
                          </span>
                          {isOverdue && (
                            <span className="mt-0.5 block text-xs font-semibold text-rose-700 dark:text-rose-400">
                              Overdue
                            </span>
                          )}
                        </div>
                      ) : (
                        <span className="text-sm text-slate-400 dark:text-slate-500">
                          Not set
                        </span>
                      )}
                    </div>

                    {/* Chevron */}
                    <div className="flex items-center justify-end">
                      <ChevronRight className="h-4.5 w-4.5 text-slate-400 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-[#0c6b53] dark:group-hover:text-emerald-300" />
                    </div>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center gap-3 px-6 py-12 text-center">
              <OgeemoIcon name="projects" framed={false} className="h-11 w-11 opacity-85" />
              <div className="space-y-1">
                <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  No projects yet
                </p>
                <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 max-w-md">
                  Create your first project to organize tasks, schedules, time records, notes, and documents in one Project Workspace.
                </p>
              </div>
              <Button
                asChild
                size="sm"
                className="mt-1 rounded-lg bg-[#0c6b53] hover:bg-[#095542] text-white"
              >
                <Link href="/projects/create">
                  <Plus className="mr-1.5 h-4 w-4" /> Create a Project
                </Link>
              </Button>
            </div>
          )}
        </div>
      </section>

      {/* Quiet Quick Access Footer Strip (Activity Manager pattern) */}
      <section
        aria-label="Quick access"
        className="border-t border-slate-200/85 dark:border-slate-800 pt-6 space-y-3.5"
      >
        <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
          Quick access
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
          {QUICK_ACCESS_ITEMS.map((item) => (
            <Link
              key={item.id}
              href={item.href}
              className="group flex items-center gap-3.5 rounded-xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-3.5 text-left shadow-[0_1px_2px_rgba(15,23,42,0.03)] transition-all duration-150 hover:-translate-y-0.5 hover:border-[#0c6b53]/35 hover:shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
            >
              <OgeemoIcon name={item.icon} className="h-8 w-8 shrink-0" framed={false} />
              <div className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold text-slate-900 dark:text-slate-100 group-hover:text-[#0c6b53] dark:group-hover:text-emerald-300 transition-colors">
                  {item.label}
                </span>
                <span className="block truncate text-xs text-slate-500 dark:text-slate-400">
                  {item.description}
                </span>
              </div>
              <ChevronRight className="h-4 w-4 shrink-0 text-slate-400 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-[#0c6b53] dark:group-hover:text-emerald-300" />
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
