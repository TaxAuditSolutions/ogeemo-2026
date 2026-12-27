'use client';

import Link from 'next/link';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { SectionHeader } from '@/components/layout/section-header';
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
    <div className="mx-auto max-w-4xl space-y-6 p-4 sm:p-6">
      <SectionHeader
        parent={{ label: 'Projects', href: '/projects' }}
        title="How to Use Project Management"
        description="Everything for a project lives inside one unified Project Workspace."
      />

      {/* Unified Project Workspace Map */}
      <Card className="overflow-hidden border-slate-200/85 dark:border-slate-800">
        <div className="flex items-center gap-3 bg-primary px-5 py-4 text-primary-foreground">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white p-1 shadow-xs">
            <OgeemoIcon name="projects" framed={false} className="h-7 w-7" />
          </div>
          <div>
            <h2 className="text-lg font-bold tracking-tight">Project Workspace</h2>
            <p className="text-xs text-primary-foreground/85">
              Open any project from Projects to access all six connected areas in one place.
            </p>
          </div>
        </div>
        <CardContent className="p-5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {WORKSPACE_SECTIONS.map((section) => (
              <div
                key={section.title}
                className="flex items-start gap-3 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 p-3.5"
              >
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200/70 dark:border-slate-800 bg-white dark:bg-slate-900 p-1">
                  <OgeemoIcon name={section.icon} framed={false} className="h-7 w-7" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {section.title}
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                    {section.description}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Supporting Workflows Accordion */}
      <Card className="border-slate-200/85 dark:border-slate-800">
        <CardContent className="p-6">
          <Accordion type="single" collapsible className="w-full" defaultValue="item-1">
            <AccordionItem value="item-1">
              <AccordionTrigger>
                <div className="flex items-center gap-3">
                  <OgeemoIcon name="projects" framed={false} className="h-5 w-5 shrink-0" />
                  <span className="font-semibold">Projects Landing Page &amp; Views</span>
                </div>
              </AccordionTrigger>
              <AccordionContent>
                <div className="prose prose-sm dark:prose-invert max-w-none pl-8">
                  <p>
                    The <Link href="/projects">Projects</Link> page is your master register of every project across your workspace.
                  </p>
                  <ul>
                    <li>
                      <strong>Filter &amp; Search:</strong> Quickly narrow the list by search text, open vs. completed status, customer, or project lead.
                    </li>
                    <li>
                      <strong>Create Projects &amp; Templates:</strong> Click <strong>+ New project</strong> to start from a blank project or reuse a saved project template.
                    </li>
                    <li>
                      <strong>Switch Views:</strong> Use the top switcher to jump to the <Link href="/project-status">Board</Link> view (drag projects between Planning, Active, On Hold, and Completed) or the <Link href="/idea-board">Ideas</Link> board.
                    </li>
                  </ul>
                </div>
              </AccordionContent>
            </AccordionItem>

            <AccordionItem value="item-2" className="border-b-0">
              <AccordionTrigger>
                <div className="flex items-center gap-3">
                  <OgeemoIcon name="to-do-list" framed={false} className="h-5 w-5 shrink-0" />
                  <span className="font-semibold">Standalone Tasks (Inbox)</span>
                </div>
              </AccordionTrigger>
              <AccordionContent>
                <div className="prose prose-sm dark:prose-invert max-w-none pl-8">
                  <p>
                    The <Link href="/to-do">Tasks</Link> screen serves as your universal hub for all tasks—including quick, unassigned items not linked to a specific project yet. You can assign any task to a project whenever you are ready.
                  </p>
                  <p>
                    To remove a task, drag its card onto the <strong>Trash</strong> bin above the columns, or choose <strong>Move to Trash</strong> from the card&apos;s menu. A message offers <strong>Undo</strong> right away. Click the bin to open the trash, where you can <strong>Restore</strong> an item, delete one for good, or <strong>Empty trash</strong>. A task that is on an invoice or quote, or has recorded time, cannot be trashed; archive it instead.
                  </p>
                </div>
              </AccordionContent>
            </AccordionItem>
          </Accordion>

          <div className="mt-6 flex flex-wrap items-center justify-end gap-2.5 border-t border-slate-200/80 dark:border-slate-800 pt-5">
            <Button asChild variant="outline">
              <Link href="/projects">Open Projects</Link>
            </Button>
            <Button asChild>
              <Link href="/projects/create">+ New project</Link>
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
