'use client';

import React from 'react';
import Link from 'next/link';
import { Plus } from 'lucide-react';
import {
  OgeemoIcon,
  OgeemoInfoIcon,
  type OgeemoIconName,
} from '@/components/icons/ogeemo-icons';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export type ProjectTopView = 'hub' | 'list' | 'board' | 'ideas';

interface ProjectViewsHeaderProps {
  activeView: ProjectTopView;
  title?: string;
  subtitle?: string;
  icon?: OgeemoIconName;
  /** Optional contextual action rendered beside the view switcher (e.g. Organize Ideas). */
  extraAction?: React.ReactNode;
}

const DEFAULT_META: Record<
  ProjectTopView,
  { title: string; subtitle: string; icon: OgeemoIconName }
> = {
  hub: {
    title: 'Projects',
    subtitle: 'What would you like to do?',
    icon: 'projects',
  },
  list: {
    title: 'Projects List',
    subtitle: 'Search, filter, and sort all projects',
    icon: 'projects',
  },
  board: {
    title: 'Project Board',
    subtitle: 'Drag projects across stages or click any card to open its workspace',
    icon: 'project-status',
  },
  ideas: {
    title: 'Idea Board',
    subtitle: 'Capture ideas quickly and promote promising ones into projects',
    icon: 'idea-board',
  },
};

const VIEW_ITEMS: ReadonlyArray<{ id: ProjectTopView; label: string; href: string }> = [
  { id: 'hub', label: 'Projects', href: '/projects' },
  { id: 'list', label: 'Projects List', href: '/projects/list' },
  { id: 'board', label: 'Project Board', href: '/project-status' },
  { id: 'ideas', label: 'Ideas', href: '/idea-board' },
];

export function ProjectViewsHeader({
  activeView,
  title,
  subtitle,
  icon,
  extraAction,
}: ProjectViewsHeaderProps) {
  const defaults = DEFAULT_META[activeView];
  const resolvedTitle = title ?? defaults.title;
  const resolvedSubtitle = subtitle ?? defaults.subtitle;
  const resolvedIcon = icon ?? defaults.icon;

  return (
    <header className="print:hidden flex flex-wrap items-center justify-between gap-4 border-b border-slate-200/80 dark:border-slate-800 pb-6">
      <div className="flex min-w-0 items-center gap-4">
        <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-2 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
          <OgeemoIcon name={resolvedIcon} className="h-10 w-10" framed={false} />
        </div>
        <div className="min-w-0">
          <h1 className="text-2xl sm:text-3xl font-bold font-headline tracking-tight leading-tight text-slate-900 dark:text-slate-100">
            {resolvedTitle}
          </h1>
          {resolvedSubtitle && (
            <p className="mt-0.5 text-sm sm:text-base text-slate-500 dark:text-slate-400">
              {resolvedSubtitle}
            </p>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2.5">
        {extraAction}

        <nav
          aria-label="Project views"
          className="inline-flex items-center rounded-xl border border-slate-200/85 dark:border-slate-800 bg-[#eef5f2]/80 dark:bg-slate-900 p-1"
        >
          {VIEW_ITEMS.map((item) => {
            const isActive = item.id === activeView;
            if (isActive) {
              return (
                <span
                  key={item.id}
                  aria-current="page"
                  className="rounded-lg bg-white dark:bg-slate-800 px-3 py-1.5 text-xs font-semibold text-[#0c6b53] dark:text-emerald-300 shadow-[0_1px_2px_rgba(15,23,42,0.06)] whitespace-nowrap"
                >
                  {item.label}
                </span>
              );
            }
            return (
              <Link
                key={item.id}
                href={item.href}
                className={cn(
                  'rounded-lg px-3 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-400 transition-colors hover:text-[#0c6b53] dark:hover:text-emerald-300 whitespace-nowrap',
                )}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        <Button
          asChild
          variant="ghost"
          size="icon"
          className="h-10 w-10 rounded-xl text-slate-500 hover:bg-emerald-50/70 hover:text-[#0c6b53] dark:hover:bg-emerald-950/30 dark:hover:text-emerald-300"
        >
          <Link href="/learn/guides/projects" aria-label="Project Management Guide">
            <OgeemoInfoIcon className="h-4.5 w-4.5" />
          </Link>
        </Button>

        <Button
          asChild
          className="h-10 rounded-xl bg-[#0c6b53] hover:bg-[#095542] text-white px-4 text-sm font-semibold shadow-xs whitespace-nowrap"
        >
          <Link href="/projects/create">
            <Plus className="mr-1.5 h-4 w-4" /> Create a Project
          </Link>
        </Button>
      </div>
    </header>
  );
}
