'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import dynamic from 'next/dynamic';
import { format, isBefore, startOfDay } from 'date-fns';
import {
  Calendar as CalendarIcon,
  CheckCircle2,
  ChevronRight,
  Clock,
  ExternalLink,
  ListChecks,
  LoaderCircle,
  MapPin,
  Plus,
  Route,
  Upload,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { OgeemoIcon } from '@/components/icons/ogeemo-icons';
import { FileTypeBadgeIcon } from '@/components/files/file-type-badge-icon';
import { LogTimeDialog } from '@/components/reports/log-time-dialog';
import type { Contact } from '@/data/contacts';
import type { Event as TaskEvent, Project } from '@/types/calendar-types';
import type { Worker } from '@/services/payroll-service';
import type { TimeLog } from '@/services/timelog-service';
import type { UnifiedDocumentRow } from '@/lib/generated-documents';
import { cn, formatCurrency } from '@/lib/utils';

const ProjectTasksView = dynamic(
  () => import('@/components/tasks/project-tasks-view').then((mod) => mod.ProjectTasksView),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-64 w-full items-center justify-center">
        <LoaderCircle className="h-8 w-8 animate-spin text-primary" />
      </div>
    ),
  },
);

const ProjectStepsView = dynamic(
  () => import('@/components/tasks/project-steps-view').then((mod) => mod.default),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-64 w-full items-center justify-center">
        <LoaderCircle className="h-8 w-8 animate-spin text-primary" />
      </div>
    ),
  },
);

export type ProjectDetailTabId =
  | 'overview'
  | 'tasks'
  | 'schedule'
  | 'progress'
  | 'time'
  | 'notes-documents';

function toValidDate(value?: Date | string | null): Date | null {
  if (!value) return null;
  const d = value instanceof Date ? value : new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

function formatHoursFromSeconds(seconds: number): string {
  if (!seconds || seconds <= 0) return '0.0h';
  const hours = seconds / 3600;
  return `${hours.toFixed(hours >= 10 ? 1 : 2)}h`;
}

function getTaskStatusLabel(status: TaskEvent['status']): string {
  if (status === 'done') return 'Completed';
  if (status === 'inProgress') return 'In Progress';
  return 'To Do';
}

/* -------------------------------------------------------------------------- */
/* 1. Overview Tab                                                            */
/* -------------------------------------------------------------------------- */
interface ProjectOverviewTabProps {
  project: Project;
  linkedContact?: Contact;
  workTasks: TaskEvent[];
  notes: TaskEvent[];
  documents: UnifiedDocumentRow[];
  totalWorkedSeconds: number;
  onNavigateTab: (tab: ProjectDetailTabId) => void;
  onOpenEditProject: () => void;
}

export function ProjectOverviewTab({
  project,
  linkedContact,
  workTasks,
  notes,
  documents,
  totalWorkedSeconds,
  onNavigateTab,
  onOpenEditProject,
}: ProjectOverviewTabProps) {
  const completedTasks = workTasks.filter((t) => t.status === 'done').length;
  const openTasks = workTasks.filter((t) => t.status !== 'done');
  const steps = project.steps || [];
  const completedSteps = steps.filter((s) => s.isCompleted).length;

  const progressPercent = useMemo(() => {
    if (workTasks.length > 0) {
      return Math.round((completedTasks / workTasks.length) * 100);
    }
    if (steps.length > 0) {
      return Math.round((completedSteps / steps.length) * 100);
    }
    return 0;
  }, [workTasks.length, steps.length, completedTasks, completedSteps]);

  const recentNotes = notes.slice(0, 3);
  const recentDocs = documents.slice(0, 4);

  return (
    <div className="space-y-5">
      {/* Compact Key Operational Summary Strip */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <button
          type="button"
          onClick={() => onNavigateTab('tasks')}
          className="rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 text-left transition-colors hover:border-primary/40"
        >
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Open tasks</p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
            {openTasks.length}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {completedTasks} of {workTasks.length} completed
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab('progress')}
          className="rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 text-left transition-colors hover:border-primary/40"
        >
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Overall progress</p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
            {progressPercent}%
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {workTasks.length > 0
              ? `${completedTasks} of ${workTasks.length} ${workTasks.length === 1 ? 'task' : 'tasks'}${steps.length > 0 ? ` · ${completedSteps}/${steps.length} steps` : ''}`
              : `${completedSteps} of ${steps.length} planned ${steps.length === 1 ? 'step' : 'steps'}`}
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab('time')}
          className="rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 text-left transition-colors hover:border-primary/40"
        >
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Time recorded</p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
            {formatHoursFromSeconds(totalWorkedSeconds)}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {project.projectValue != null ? `Budget ${formatCurrency(project.projectValue)}` : 'Active time tracking'}
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab('notes-documents')}
          className="rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 text-left transition-colors hover:border-primary/40"
        >
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Notes &amp; documents</p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
            {notes.length + documents.length}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {notes.length} {notes.length === 1 ? 'note' : 'notes'} · {documents.length}{' '}
            {documents.length === 1 ? 'document' : 'documents'}
          </p>
        </button>
      </div>

      {/* Main Two-Column Overview */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Left: Project Scope + Client Record + Upcoming Work */}
        <div className="space-y-5 lg:col-span-7">
          <section className="rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
            <div className="flex items-center justify-between gap-3">
              <h3 className="text-[15px] font-bold text-slate-900 dark:text-slate-100">Project brief</h3>
              <Button type="button" variant="ghost" size="sm" onClick={onOpenEditProject} className="h-8 text-xs text-primary">
                Edit details
              </Button>
            </div>
            <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              {project.description?.trim() || 'No project description added yet. Use Edit project to add scope, instructions, or deliverables.'}
            </p>

            {project.location?.trim() && (
              <div className="mt-3 flex items-center gap-2 text-sm text-slate-600 dark:text-slate-300">
                <MapPin className="h-4 w-4 shrink-0 text-primary" />
                <span>{project.location.trim()}</span>
              </div>
            )}

            {linkedContact && (
              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 dark:border-slate-800 pt-4">
                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">Client contact</p>
                  <p className="mt-0.5 text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {linkedContact.businessName?.trim() || linkedContact.name}
                    {linkedContact.businessName && linkedContact.name && linkedContact.name !== linkedContact.businessName
                      ? ` · ${linkedContact.name}`
                      : ''}
                  </p>
                  {(linkedContact.email || linkedContact.cellPhone || linkedContact.businessPhone) && (
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      {[linkedContact.email, linkedContact.cellPhone || linkedContact.businessPhone]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                  )}
                </div>
                <Button asChild variant="outline" size="sm" className="h-8 rounded-lg text-xs whitespace-nowrap">
                  <Link href={`/contacts/${linkedContact.id}`}>
                    Open client record
                    <ChevronRight className="ml-1 h-3.5 w-3.5" />
                  </Link>
                </Button>
              </div>
            )}
          </section>

          <section className="rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
            <div className="flex items-center justify-between gap-3">
              <h3 className="text-[15px] font-bold text-slate-900 dark:text-slate-100">Active tasks</h3>
              <button
                type="button"
                onClick={() => onNavigateTab('tasks')}
                className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:opacity-80"
              >
                Open Tasks &amp; Assignments
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
            {openTasks.length === 0 ? (
              <p className="mt-3 text-sm text-slate-500 dark:text-slate-400">
                All project tasks are complete or none have been added yet.
              </p>
            ) : (
              <div className="mt-3 divide-y divide-slate-100 dark:divide-slate-800/80">
                {openTasks.slice(0, 5).map((task) => {
                  const due = toValidDate(task.dueDate || task.start);
                  return (
                    <Link
                      key={task.id}
                      href={`/event-manager?eventId=${task.id}`}
                      className="group -mx-2 flex items-center justify-between gap-3 rounded-lg px-2 py-2.5 transition-colors hover:bg-emerald-50/40 dark:hover:bg-emerald-950/20"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-slate-900 dark:text-slate-100 group-hover:text-primary transition-colors">
                          {task.title}
                        </p>
                        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                          {getTaskStatusLabel(task.status)}
                          {due ? ` · ${format(due, 'MMM d, yyyy')}` : ''}
                        </p>
                      </div>
                      <ChevronRight className="h-4 w-4 shrink-0 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:text-primary" />
                    </Link>
                  );
                })}
              </div>
            )}
          </section>
        </div>

        {/* Right: Recent Notes & Recent Documents Snapshot */}
        <div className="space-y-5 lg:col-span-5">
          <section className="rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <OgeemoIcon name="user-notes" framed={false} className="h-5 w-5" />
                <h3 className="text-[15px] font-bold text-slate-900 dark:text-slate-100">Recent notes</h3>
              </div>
              <button
                type="button"
                onClick={() => onNavigateTab('notes-documents')}
                className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:opacity-80"
              >
                View all
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
            {recentNotes.length === 0 ? (
              <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
                No file notes yet. Open Notes &amp; Documents to record the first note.
              </p>
            ) : (
              <div className="mt-3 space-y-2.5">
                {recentNotes.map((note) => {
                  const d = toValidDate(note.createdAt || note.updatedAt);
                  return (
                    <button
                      key={note.id}
                      type="button"
                      onClick={() => onNavigateTab('notes-documents')}
                      className="block w-full rounded-lg border border-slate-100 dark:border-slate-800 px-3 py-2.5 text-left transition-colors hover:bg-emerald-50/40 dark:hover:bg-emerald-950/20"
                    >
                      <p className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {note.title}
                      </p>
                      {(note.description || note.notes) && (
                        <p className="mt-0.5 line-clamp-1 text-xs text-slate-500 dark:text-slate-400">
                          {note.description || note.notes}
                        </p>
                      )}
                      {d && (
                        <p className="mt-1 text-[11px] text-slate-400 tabular-nums">
                          {format(d, 'MMM d, yyyy · h:mm a')}
                        </p>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </section>

          <section className="rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <OgeemoIcon name="document-manager" framed={false} className="h-5 w-5" />
                <h3 className="text-[15px] font-bold text-slate-900 dark:text-slate-100">Recent documents</h3>
              </div>
              <button
                type="button"
                onClick={() => onNavigateTab('notes-documents')}
                className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:opacity-80"
              >
                View all
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
            {recentDocs.length === 0 ? (
              <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
                No documents linked to this project yet.
              </p>
            ) : (
              <div className="mt-3 divide-y divide-slate-100 dark:divide-slate-800/80">
                {recentDocs.map((doc) => (
                  <button
                    key={doc.id}
                    type="button"
                    onClick={() => onNavigateTab('notes-documents')}
                    className="flex w-full items-center justify-between gap-2.5 py-2 text-left transition-colors hover:text-primary"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <FileTypeBadgeIcon badge={doc.fileBadge} />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">
                          {doc.title}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                          {doc.category} · {format(doc.date, 'MMM d, yyyy')}
                        </p>
                      </div>
                    </div>
                    <ChevronRight className="h-4 w-4 shrink-0 text-primary/70" />
                  </button>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 2. Tasks & Assignments Tab (Full Existing Board + Steps Planner Preserved) */
/* -------------------------------------------------------------------------- */
export function ProjectTasksAssignmentsTab({
  projectId,
  projectPath,
}: {
  projectId: string;
  projectPath?: string;
}) {
  const [viewMode, setViewMode] = useState<'board' | 'planner'>('board');

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 rounded-lg bg-slate-100 dark:bg-slate-800/80 p-1">
          <button
            type="button"
            onClick={() => setViewMode('board')}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap',
              viewMode === 'board'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100',
            )}
          >
            <ListChecks className="h-3.5 w-3.5" />
            Task Board
          </button>
          <button
            type="button"
            onClick={() => setViewMode('planner')}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap',
              viewMode === 'planner'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100',
            )}
          >
            <Route className="h-3.5 w-3.5" />
            Steps Planner
          </button>
        </div>

        <div className="flex items-center gap-2">
          <Button asChild variant="outline" size="sm" className="h-8 rounded-lg text-xs whitespace-nowrap">
            <Link href={viewMode === 'board' ? `${projectPath || `/projects/${projectId}`}/tasks` : `/project-plan?projectId=${projectId}`}>
              Open full screen
              <ExternalLink className="ml-1.5 h-3 w-3" />
            </Link>
          </Button>
        </div>
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
        {viewMode === 'board' ? (
          <ProjectTasksView projectId={projectId} embedded />
        ) : (
          <ProjectStepsView projectId={projectId} embedded />
        )}
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 3. Schedule Tab                                                            */
/* -------------------------------------------------------------------------- */
interface ProjectScheduleTabProps {
  project: Project;
  workTasks: TaskEvent[];
  workers: Worker[];
  onNavigateTab: (tab: ProjectDetailTabId) => void;
  onOpenEditProject?: () => void;
}

export function ProjectScheduleTab({
  project,
  workTasks,
  workers,
  onNavigateTab,
  onOpenEditProject,
}: ProjectScheduleTabProps) {
  const router = useRouter();
  const workerNameById = useMemo(() => new Map(workers.map((w) => [w.id, w.name])), [workers]);
  const today = startOfDay(new Date());

  const scheduleItems = useMemo(() => {
    const items: Array<{
      id: string;
      taskId?: string;
      title: string;
      kind: 'Task' | 'Step' | 'Milestone';
      date: Date;
      endDate?: Date | null;
      statusLabel: string;
      isDone: boolean;
      isOverdue: boolean;
      assignee?: string;
    }> = [];

    for (const task of workTasks) {
      const target = toValidDate(task.start || task.dueDate);
      if (!target) continue;
      const isDone = task.status === 'done';
      items.push({
        id: `task-${task.id}`,
        taskId: task.id,
        title: task.title,
        kind: 'Task',
        date: target,
        endDate: toValidDate(task.end),
        statusLabel: getTaskStatusLabel(task.status),
        isDone,
        isOverdue: !isDone && isBefore(target, today),
        assignee: task.workerId ? workerNameById.get(task.workerId) : undefined,
      });
    }

    for (const step of project.steps || []) {
      const start = toValidDate(step.startTime);
      if (!start || !step.title) continue;
      const isDone = Boolean(step.isCompleted);
      items.push({
        id: `step-${step.id || step.title}`,
        title: step.title,
        kind: 'Step',
        date: start,
        statusLabel: isDone ? 'Completed' : 'Planned step',
        isDone,
        isOverdue: !isDone && isBefore(start, today),
      });
    }

    const startMilestone = toValidDate(project.startDate);
    if (startMilestone) {
      items.push({
        id: 'milestone-start',
        title: 'Project start date',
        kind: 'Milestone',
        date: startMilestone,
        statusLabel: 'Milestone',
        isDone: isBefore(startMilestone, today),
        isOverdue: false,
      });
    }

    const endMilestone = toValidDate(project.endDate);
    if (endMilestone) {
      const completed = project.status === 'completed';
      items.push({
        id: 'milestone-end',
        title: 'Target completion',
        kind: 'Milestone',
        date: endMilestone,
        statusLabel: completed ? 'Completed' : 'Target deadline',
        isDone: completed,
        isOverdue: !completed && isBefore(endMilestone, today),
      });
    }

    return items.sort((a, b) => a.date.getTime() - b.date.getTime());
  }, [workTasks, project, workerNameById, today]);

  return (
    <section className="overflow-hidden rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 px-5 py-4">
        <div>
          <h3 className="text-[16px] font-bold text-slate-900 dark:text-slate-100">Project schedule</h3>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {scheduleItems.length} scheduled {scheduleItems.length === 1 ? 'item' : 'items'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button asChild variant="outline" size="sm" className="h-9 rounded-lg text-xs whitespace-nowrap">
            <Link href={`/event-manager?projectId=${project.id}`}>
              <Plus className="mr-1.5 h-3.5 w-3.5" />
              Schedule task
            </Link>
          </Button>
          <Button asChild variant="ghost" size="sm" className="h-9 rounded-lg text-xs text-primary whitespace-nowrap">
            <Link href="/calendar">
              <CalendarIcon className="mr-1.5 h-3.5 w-3.5" />
              Open Calendar
            </Link>
          </Button>
        </div>
      </div>

      {scheduleItems.length === 0 ? (
        <div className="px-5 py-14 text-center">
          <p className="text-sm font-medium text-slate-700 dark:text-slate-300">No dates scheduled yet.</p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Add project start/target dates or schedule tasks in Tasks &amp; Assignments to build the timeline.
          </p>
          <div className="mt-3 flex justify-center gap-2">
            <Button type="button" variant="outline" size="sm" onClick={() => onNavigateTab('tasks')}>
              Manage tasks
            </Button>
          </div>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="border-b border-slate-200/70 dark:border-slate-800 bg-[#f4f7f5] dark:bg-slate-800/60 hover:bg-[#f4f7f5] dark:hover:bg-slate-800/60">
                <TableHead className="h-10 pl-5 text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Date
                </TableHead>
                <TableHead className="h-10 text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Item
                </TableHead>
                <TableHead className="h-10 text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Type
                </TableHead>
                <TableHead className="h-10 text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Assigned
                </TableHead>
                <TableHead className="h-10 pr-5 text-right text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Status
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {scheduleItems.map((item) => {
                const handleOpenItem = () => {
                  if (item.kind === 'Task' && item.taskId) {
                    router.push(`/event-manager?eventId=${item.taskId}`);
                  } else if (item.kind === 'Step') {
                    onNavigateTab('tasks');
                  } else if (item.kind === 'Milestone') {
                    onOpenEditProject?.();
                  }
                };

                return (
                  <TableRow
                    key={item.id}
                    onClick={handleOpenItem}
                    className="group cursor-pointer border-b border-slate-100 dark:border-slate-800/80 transition-colors hover:bg-emerald-50/40 dark:hover:bg-emerald-950/20"
                  >
                    <TableCell className="py-3 pl-5 text-xs font-medium tabular-nums whitespace-nowrap text-slate-700 dark:text-slate-300">
                      {format(item.date, 'MMM d, yyyy')}
                    </TableCell>
                    <TableCell className="py-3 text-sm font-semibold text-slate-900 dark:text-slate-100 group-hover:text-primary transition-colors">
                      {item.title}
                    </TableCell>
                    <TableCell className="py-3 text-xs text-slate-500 dark:text-slate-400">
                      {item.kind}
                    </TableCell>
                    <TableCell className="py-3 text-xs text-slate-600 dark:text-slate-400">
                      {item.assignee || '—'}
                    </TableCell>
                    <TableCell className="py-3 pr-5 text-right text-xs font-medium whitespace-nowrap">
                      <span className="inline-flex items-center justify-end gap-1.5">
                        <span
                          className={cn(
                            item.isDone
                              ? 'text-primary'
                              : item.isOverdue
                                ? 'text-rose-600 dark:text-rose-400'
                                : 'text-slate-600 dark:text-slate-400',
                          )}
                        >
                          {item.isOverdue ? `${item.statusLabel} · Overdue` : item.statusLabel}
                        </span>
                        <ChevronRight className="h-3.5 w-3.5 text-slate-300 transition-transform group-hover:translate-x-0.5 group-hover:text-primary dark:text-slate-600" />
                      </span>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      )}
    </section>
  );
}

/* -------------------------------------------------------------------------- */
/* 4. Progress Tab                                                            */
/* -------------------------------------------------------------------------- */
interface ProjectProgressTabProps {
  project: Project;
  workTasks: TaskEvent[];
  onNavigateTab: (tab: ProjectDetailTabId) => void;
}

export function ProjectProgressTab({ project, workTasks, onNavigateTab }: ProjectProgressTabProps) {
  const todoCount = workTasks.filter((t) => t.status === 'todo').length;
  const inProgressCount = workTasks.filter((t) => t.status === 'inProgress').length;
  const doneCount = workTasks.filter((t) => t.status === 'done').length;
  const taskPct = workTasks.length > 0 ? Math.round((doneCount / workTasks.length) * 100) : 0;

  const steps = project.steps || [];
  const completedSteps = steps.filter((s) => s.isCompleted).length;
  const stepPct = steps.length > 0 ? Math.round((completedSteps / steps.length) * 100) : 0;

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* Tasks Progress */}
        <section className="rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-[15px] font-bold text-slate-900 dark:text-slate-100">Task completion</h3>
            <span className="text-sm font-bold tabular-nums text-primary">{taskPct}%</span>
          </div>
          <Progress value={taskPct} className="mt-3 h-2" />
          <div className="mt-4 grid grid-cols-3 gap-3 border-t border-slate-100 dark:border-slate-800 pt-4 text-center">
            <div>
              <p className="text-lg font-bold tabular-nums text-slate-900 dark:text-slate-100">{todoCount}</p>
              <p className="text-xs text-slate-500 dark:text-slate-400">To Do</p>
            </div>
            <div>
              <p className="text-lg font-bold tabular-nums text-slate-900 dark:text-slate-100">{inProgressCount}</p>
              <p className="text-xs text-slate-500 dark:text-slate-400">In Progress</p>
            </div>
            <div>
              <p className="text-lg font-bold tabular-nums text-primary">{doneCount}</p>
              <p className="text-xs text-slate-500 dark:text-slate-400">Completed</p>
            </div>
          </div>
        </section>

        {/* Planned Steps Progress */}
        <section className="rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-[15px] font-bold text-slate-900 dark:text-slate-100">Planned steps</h3>
            <span className="text-sm font-bold tabular-nums text-primary">{stepPct}%</span>
          </div>
          <Progress value={stepPct} className="mt-3 h-2" />
          <p className="mt-3 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {completedSteps} of {steps.length} planned {steps.length === 1 ? 'step' : 'steps'} completed
          </p>
          <div className="mt-4 border-t border-slate-100 dark:border-slate-800 pt-3">
            {steps.length === 0 ? (
              <div className="flex items-center justify-between">
                <p className="text-xs text-slate-500 dark:text-slate-400">No steps planned yet.</p>
                <Button type="button" variant="outline" size="sm" onClick={() => onNavigateTab('tasks')} className="h-8 text-xs">
                  Add steps
                </Button>
              </div>
            ) : (
              <div className="space-y-2">
                {steps.map((step, idx) => (
                  <div key={step.id || idx} className="flex items-center justify-between gap-2 text-sm">
                    <span className="flex min-w-0 items-center gap-2">
                      <CheckCircle2
                        className={cn(
                          'h-4 w-4 shrink-0',
                          step.isCompleted ? 'text-primary' : 'text-slate-300 dark:text-slate-700',
                        )}
                      />
                      <span
                        className={cn(
                          'truncate',
                          step.isCompleted
                            ? 'text-slate-500 line-through dark:text-slate-400'
                            : 'font-medium text-slate-800 dark:text-slate-200',
                        )}
                      >
                        {step.title || `Step ${idx + 1}`}
                      </span>
                    </span>
                    <span className="text-xs text-slate-400 tabular-nums shrink-0">
                      {step.isCompleted ? 'Done' : 'Pending'}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 5. Time & Work Records Tab                                                 */
/* -------------------------------------------------------------------------- */
interface ProjectTimeRecordsTabProps {
  project: Project;
  workTasks: TaskEvent[];
  timeLogs: TimeLog[];
  workers: Worker[];
  onRefresh: () => Promise<void> | void;
}

export function ProjectTimeRecordsTab({
  project,
  workTasks,
  timeLogs,
  workers,
  onRefresh,
}: ProjectTimeRecordsTabProps) {
  const [isLogTimeOpen, setIsLogTimeOpen] = useState(false);
  const workerNameById = useMemo(() => new Map(workers.map((w) => [w.id, w.name])), [workers]);

  const rows = useMemo(() => {
    const entries: Array<{
      id: string;
      date: Date;
      subject: string;
      workerName: string;
      durationSeconds: number;
      isBillable: boolean;
      billed: boolean;
      sourceLabel: string;
    }> = [];

    for (const task of workTasks) {
      const workerName = (task.workerId && workerNameById.get(task.workerId)) || 'Team';
      if (task.sessions && task.sessions.length > 0) {
        for (const session of task.sessions) {
          const d = toValidDate(session.startTime || task.updatedAt || task.createdAt) || new Date();
          entries.push({
            id: `session-${task.id}-${session.id}`,
            date: d,
            subject: session.notes?.trim() ? `${task.title} — ${session.notes}` : task.title,
            workerName,
            durationSeconds: session.durationSeconds || 0,
            isBillable: Boolean(task.isBillable),
            billed: Boolean(task.billedInvoiceId),
            sourceLabel: 'Task timer',
          });
        }
      } else if (task.duration && task.duration > 0) {
        const d = toValidDate(task.start || task.updatedAt || task.createdAt) || new Date();
        entries.push({
          id: `task-dur-${task.id}`,
          date: d,
          subject: task.title,
          workerName,
          durationSeconds: task.duration,
          isBillable: Boolean(task.isBillable),
          billed: Boolean(task.billedInvoiceId),
          sourceLabel: 'Task record',
        });
      }
    }

    for (const log of timeLogs) {
      entries.push({
        id: `log-${log.id}`,
        date: toValidDate(log.startTime || log.createdAt) || new Date(),
        subject: log.subject?.trim() || log.notes?.trim() || 'Time log entry',
        workerName: log.workerName || workerNameById.get(log.workerId) || 'Team',
        durationSeconds: log.durationSeconds || 0,
        isBillable: Boolean(log.isBillable),
        billed: Boolean(log.billedInvoiceId),
        sourceLabel: 'Time log',
      });
    }

    return entries.sort((a, b) => b.date.getTime() - a.date.getTime());
  }, [workTasks, timeLogs, workerNameById]);

  const totalSeconds = rows.reduce((sum, r) => sum + r.durationSeconds, 0);
  const billableSeconds = rows.filter((r) => r.isBillable).reduce((sum, r) => sum + r.durationSeconds, 0);

  return (
    <>
      <section className="overflow-hidden rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 px-5 py-4">
          <div>
            <h3 className="text-[16px] font-bold text-slate-900 dark:text-slate-100">Time &amp; work records</h3>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              Total {formatHoursFromSeconds(totalSeconds)} · Billable {formatHoursFromSeconds(billableSeconds)} ·{' '}
              {rows.length} {rows.length === 1 ? 'entry' : 'entries'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              onClick={() => setIsLogTimeOpen(true)}
              className="h-9 rounded-lg text-xs font-semibold whitespace-nowrap"
            >
              <Clock className="mr-1.5 h-3.5 w-3.5" />
              Log time
            </Button>
            {(project.contactId || project.clientId) && (
              <Button asChild variant="outline" size="sm" className="h-9 rounded-lg text-xs whitespace-nowrap">
                <Link href={`/reports/work-activity?contactId=${project.contactId || project.clientId}`}>
                  Work report
                  <ExternalLink className="ml-1.5 h-3 w-3" />
                </Link>
              </Button>
            )}
          </div>
        </div>

        {rows.length === 0 ? (
          <div className="px-5 py-14 text-center">
            <p className="text-sm font-medium text-slate-700 dark:text-slate-300">No time recorded yet.</p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Log completed work or track time against project tasks to see hours and billing status here.
            </p>
            <div className="mt-3 flex justify-center">
              <Button type="button" size="sm" onClick={() => setIsLogTimeOpen(true)}>
                <Clock className="mr-1.5 h-3.5 w-3.5" />
                Log first entry
              </Button>
            </div>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="border-b border-slate-200/70 dark:border-slate-800 bg-[#f4f7f5] dark:bg-slate-800/60 hover:bg-[#f4f7f5] dark:hover:bg-slate-800/60">
                  <TableHead className="h-10 pl-5 text-xs font-semibold text-slate-600 dark:text-slate-300">
                    Date
                  </TableHead>
                  <TableHead className="h-10 text-xs font-semibold text-slate-600 dark:text-slate-300">
                    Work description
                  </TableHead>
                  <TableHead className="h-10 text-xs font-semibold text-slate-600 dark:text-slate-300">
                    Worker
                  </TableHead>
                  <TableHead className="h-10 text-xs font-semibold text-slate-600 dark:text-slate-300">
                    Billing
                  </TableHead>
                  <TableHead className="h-10 pr-5 text-right text-xs font-semibold text-slate-600 dark:text-slate-300">
                    Hours
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((row) => (
                  <TableRow key={row.id} className="border-b border-slate-100 dark:border-slate-800/80">
                    <TableCell className="py-3 pl-5 text-xs tabular-nums whitespace-nowrap text-slate-700 dark:text-slate-300">
                      {format(row.date, 'MMM d, yyyy')}
                    </TableCell>
                    <TableCell className="py-3">
                      <p className="text-sm font-medium text-slate-900 dark:text-slate-100">{row.subject}</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">{row.sourceLabel}</p>
                    </TableCell>
                    <TableCell className="py-3 text-xs text-slate-600 dark:text-slate-400 whitespace-nowrap">
                      {row.workerName}
                    </TableCell>
                    <TableCell className="py-3 text-xs whitespace-nowrap">
                      <span
                        className={cn(
                          row.billed
                            ? 'font-semibold text-primary'
                            : row.isBillable
                              ? 'text-slate-700 dark:text-slate-300'
                              : 'text-slate-400 dark:text-slate-500',
                        )}
                      >
                        {row.billed ? 'Billed' : row.isBillable ? 'Billable' : 'Non-billable'}
                      </span>
                    </TableCell>
                    <TableCell className="py-3 pr-5 text-right text-xs font-semibold tabular-nums whitespace-nowrap text-slate-900 dark:text-slate-100">
                      {formatHoursFromSeconds(row.durationSeconds)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </section>

      {isLogTimeOpen && (
        <LogTimeDialog
          isOpen={isLogTimeOpen}
          onOpenChange={setIsLogTimeOpen}
          workers={workers}
          onTimeLogged={onRefresh}
          preselectedContactId={project.contactId || project.clientId || null}
        />
      )}
    </>
  );
}
