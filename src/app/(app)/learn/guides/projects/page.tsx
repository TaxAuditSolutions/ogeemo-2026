'use client';

import Link from 'next/link';
import { ArrowLeft, ChevronRight, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { OgeemoIcon, type OgeemoIconName } from '@/components/icons/ogeemo-icons';
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion';

const WORKSPACE_SECTIONS: ReadonlyArray<{
  icon: OgeemoIconName;
  title: string;
  description: string;
}> = [
  {
    icon: 'projects',
    title: 'Project overview',
    description:
      'Your home screen for the project—showing the customer, project lead, start and target dates, status, recent activity, and quick links into every section.',
  },
  {
    icon: 'to-do-list',
    title: 'Tasks & assignments',
    description:
      'Organize actionable tasks on the Task Board or lay out repeatable project phases in the Steps Planner, assign team members, and move work from To Do to Done.',
  },
  {
    icon: 'calendar',
    title: 'Schedule',
    description:
      'Review dated tasks, scheduled appointments, and upcoming deadlines for this project—and put unscheduled project work directly onto your calendar.',
  },
  {
    icon: 'project-status',
    title: 'Progress',
    description:
      'Track completion percentage, open vs. finished tasks, and target date health at a glance so nothing slips behind schedule.',
  },
  {
    icon: 'employee-time-log-report',
    title: 'Time & work records',
    description:
      'See every logged hour, billable entry, and recorded work session tied to the project so time tracking and invoicing stay connected.',
  },
  {
    icon: 'user-notes',
    title: 'Notes & documents',
    description:
      'Keep project notes, uploaded files, and linked quotes, invoices, and work orders organized right alongside the work.',
  },
];

export default function ProjectInstructionsPage() {
  return (
    <div className="mx-auto w-full max-w-5xl space-y-6 px-4 py-6 sm:px-6 lg:px-8">
      <div className="space-y-3">
        <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs font-medium">
          <Link href="/projects" className="text-[#0c6b53] dark:text-emerald-400 transition-opacity hover:opacity-80">
            Projects
          </Link>
          <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
          <span className="text-slate-500 dark:text-slate-400">How to Use Project Management</span>
        </nav>

        <header className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex min-w-0 items-center gap-4">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-2 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
              <OgeemoIcon name="projects" framed={false} className="h-10 w-10" />
            </div>
            <div className="min-w-0">
              <h1 className="text-2xl sm:text-3xl font-bold font-headline tracking-tight text-slate-900 dark:text-slate-100">
                How to Use Project Management
              </h1>
              <p className="mt-0.5 text-sm sm:text-base text-slate-500 dark:text-slate-400">
                Everything for a project lives inside one unified Project Workspace
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              asChild
              variant="outline"
              size="sm"
              className="h-10 rounded-xl border-slate-200/90 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 text-xs font-semibold text-[#0c6b53] dark:text-emerald-300 hover:border-[#0c6b53]/40 hover:bg-emerald-50/70 hover:text-[#095542] whitespace-nowrap"
            >
              <Link href="/projects">
                <ArrowLeft className="mr-1.5 h-3.5 w-3.5" />
                Back to Projects
              </Link>
            </Button>
            <Button
              asChild
              size="sm"
              className="h-10 rounded-xl bg-[#0c6b53] hover:bg-[#095542] text-white px-4 text-xs font-semibold shadow-xs whitespace-nowrap"
            >
              <Link href="/projects/create">
                <Plus className="mr-1.5 h-4 w-4" />
                Create a Project
              </Link>
            </Button>
          </div>
        </header>
      </div>

      {/* Unified Project Workspace Map */}
      <section className="overflow-hidden rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/70 dark:border-slate-800 bg-[#eef5f2] dark:bg-slate-800/60 px-5 py-3.5">
          <div>
            <h2 className="text-sm font-bold text-[#23433a] dark:text-slate-100">Project Workspace</h2>
            <p className="mt-0.5 text-xs text-[#23433a]/80 dark:text-slate-300">
              Open any project from Projects to access all six connected areas in one place.
            </p>
          </div>
        </div>
        <div className="p-5 sm:p-6">
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            {WORKSPACE_SECTIONS.map((section) => (
              <div
                key={section.title}
                className="flex items-start gap-3.5 rounded-xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900/70 p-4 transition-colors hover:border-[#0c6b53]/35 hover:bg-emerald-50/25 dark:hover:bg-emerald-950/15"
              >
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-1.5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
                  <OgeemoIcon name={section.icon} framed={false} className="h-7 w-7" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                    {section.title}
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                    {section.description}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Supporting Workflows Accordion */}
      <section className="overflow-hidden rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
        <div className="border-b border-slate-200/70 dark:border-slate-800 bg-[#eef5f2] dark:bg-slate-800/60 px-5 py-3.5">
          <h2 className="text-sm font-bold text-[#23433a] dark:text-slate-100">Key Workflows</h2>
        </div>
        <div className="p-5 sm:p-6">
          <Accordion type="single" collapsible className="w-full" defaultValue="item-1">
            <AccordionItem value="item-1">
              <AccordionTrigger>
                <div className="flex items-center gap-3">
                  <OgeemoIcon name="projects" framed={false} className="h-5 w-5 shrink-0" />
                  <span className="font-semibold text-slate-900 dark:text-slate-100">Projects Landing Page &amp; Views</span>
                </div>
              </AccordionTrigger>
              <AccordionContent>
                <div className="prose prose-sm dark:prose-invert max-w-none pl-8">
                  <p>
                    The <Link href="/projects" className="text-[#0c6b53] dark:text-emerald-400 font-medium">Projects</Link> page is your master hub for creating projects, browsing recent work, and jumping into every view.
                  </p>
                  <ul>
                    <li>
                      <strong>Projects List:</strong> Search, filter, and sort projects by status, customer, or project lead.
                    </li>
                    <li>
                      <strong>Create Projects &amp; Templates:</strong> Click <strong>Create a Project</strong> to start from scratch or reuse a saved project template.
                    </li>
                    <li>
                      <strong>Switch Views:</strong> Use the top switcher to open the <Link href="/project-status" className="text-[#0c6b53] dark:text-emerald-400 font-medium">Project Board</Link> view (drag projects between Planning, Active, On Hold, and Completed) or the <Link href="/idea-board" className="text-[#0c6b53] dark:text-emerald-400 font-medium">Ideas</Link> board.
                    </li>
                  </ul>
                </div>
              </AccordionContent>
            </AccordionItem>

            <AccordionItem value="item-2" className="border-b-0">
              <AccordionTrigger>
                <div className="flex items-center gap-3">
                  <OgeemoIcon name="to-do-list" framed={false} className="h-5 w-5 shrink-0" />
                  <span className="font-semibold text-slate-900 dark:text-slate-100">Standalone Tasks (Inbox)</span>
                </div>
              </AccordionTrigger>
              <AccordionContent>
                <div className="prose prose-sm dark:prose-invert max-w-none pl-8">
                  <p>
                    The <Link href="/to-do" className="text-[#0c6b53] dark:text-emerald-400 font-medium">Tasks</Link> screen serves as your universal hub for all tasks—including quick, unassigned items not linked to a specific project yet. You can assign any task to a project whenever you are ready.
                  </p>
                  <p>
                    To remove a task, drag its card onto the <strong>Trash</strong> bin above the columns, or choose <strong>Move to Trash</strong> from the card&apos;s menu. A message offers <strong>Undo</strong> right away. Click the bin to open the trash, where you can <strong>Restore</strong> an item, delete one for good, or <strong>Empty trash</strong>. A task that is on an invoice or quote, or has recorded time, cannot be trashed; archive it instead.
                  </p>
                </div>
              </AccordionContent>
            </AccordionItem>
          </Accordion>

          <div className="mt-6 flex flex-wrap items-center justify-end gap-2.5 border-t border-slate-100 dark:border-slate-800 pt-5">
            <Button
              asChild
              variant="outline"
              className="h-10 rounded-xl border-slate-200/90 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 text-sm font-semibold text-[#0c6b53] dark:text-emerald-300 hover:border-[#0c6b53]/40 hover:bg-emerald-50/70 hover:text-[#095542]"
            >
              <Link href="/projects">Open Projects</Link>
            </Button>
            <Button
              asChild
              className="h-10 rounded-xl bg-[#0c6b53] hover:bg-[#095542] text-white px-5 text-sm font-semibold shadow-xs"
            >
              <Link href="/projects/create">
                <Plus className="mr-1.5 h-4 w-4" />
                Create a Project
              </Link>
            </Button>
          </div>
        </div>
      </section>
    </div>
  );
}
