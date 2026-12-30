'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import dynamic from 'next/dynamic';
import { format, isBefore, isSameDay, startOfDay } from 'date-fns';
import {
  Calendar as CalendarIcon,
  Check,
  CheckCircle2,
  ChevronRight,
  Clock,
  ExternalLink,
  ListChecks,
  LoaderCircle,
  Plus,
  Route,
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
import { LogTimeDialog } from '@/components/reports/log-time-dialog';
import type { Contact } from '@/data/contacts';
import type { Event as TaskEvent, Project } from '@/types/calendar-types';
import type { Worker } from '@/services/payroll-service';
import type { TimeLog } from '@/services/timelog-service';
import { cn } from '@/lib/utils';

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

function formatHoursAndMinutes(seconds: number): string {
  if (!seconds || seconds <= 0) return '0 h 0 min';
  const totalMinutes = Math.round(seconds / 60);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours > 0 && minutes > 0) return `${hours} h ${minutes} min`;
  if (hours > 0) return `${hours} h 0 min`;
  return `${minutes} min`;
}

function formatShortPersonName(name?: string | null): string | null {
  if (!name?.trim()) return null;
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) {
    return `${parts[0][0].toUpperCase()}. ${parts[parts.length - 1]}`;
  }
  return parts[0];
}

function getPriorityLabel(project: Project): string {
  if (project.importance === 'A' || project.urgency === 'urgent') return 'High';
  if (project.importance === 'C') return 'Low';
  return 'Standard';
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
  workers: Worker[];
  totalWorkedSeconds: number;
  togglingTaskId?: string | null;
  onToggleTaskComplete: (task: TaskEvent) => void;
  onAddTask: () => void;
  onNavigateTab: (tab: ProjectDetailTabId) => void;
  onOpenEditProject: () => void;
}

export function ProjectOverviewTab({
  project,
  linkedContact,
  workTasks,
  workers,
  totalWorkedSeconds,
  togglingTaskId,
  onToggleTaskComplete,
  onAddTask,
  onNavigateTab,
  onOpenEditProject,
}: ProjectOverviewTabProps) {
  const today = useMemo(() => startOfDay(new Date()), []);
  const workerNameById = useMemo(
    () => new Map(workers.map((w) => [w.id, formatShortPersonName(w.name) || w.name])),
    [workers],
  );

  const completedTasksCount = useMemo(
    () => workTasks.filter((t) => t.status === 'done').length,
    [workTasks],
  );

  const taskCompletionPct = useMemo(() => {
    if (workTasks.length === 0) return 0;
    return Math.round((completedTasksCount / workTasks.length) * 100);
  }, [completedTasksCount, workTasks.length]);

  const openTasks = useMemo(() => {
    const list = workTasks.filter((t) => t.status !== 'done');
    return list.sort((a, b) => {
      const aDate = toValidDate(a.dueDate || a.start);
      const bDate = toValidDate(b.dueDate || b.start);
      if (aDate && bDate) {
        const diff = aDate.getTime() - bDate.getTime();
        if (diff !== 0) return diff;
      } else if (aDate) {
        return -1;
      } else if (bDate) {
        return 1;
      }
      return (a.position || 0) - (b.position || 0) || a.title.localeCompare(b.title);
    });
  }, [workTasks]);

  const nextScheduledWork = useMemo(() => {
    type Candidate = {
      title: string;
      date: Date;
      hasExplicitTime: boolean;
    };

    const candidates: Candidate[] = [];

    for (const task of openTasks) {
      const start = toValidDate(task.start);
      if (start) {
        const h = start.getHours();
        const m = start.getMinutes();
        const hasExplicitTime = !(h === 0 && m === 0) && !(h === 12 && m === 0 && !task.isScheduled);
        candidates.push({ title: task.title, date: start, hasExplicitTime });
      }
    }

    for (const step of project.steps || []) {
      if (step.isCompleted || !step.title) continue;
      const start = toValidDate(step.startTime);
      if (start) {
        const h = start.getHours();
        const m = start.getMinutes();
        candidates.push({
          title: step.title,
          date: start,
          hasExplicitTime: !(h === 0 && m === 0),
        });
      }
    }

    if (candidates.length === 0) {
      // Fallback to open tasks that have a due date if nothing is explicitly scheduled
      for (const task of openTasks) {
        const due = toValidDate(task.dueDate);
        if (due) {
          candidates.push({ title: task.title, date: due, hasExplicitTime: false });
        }
      }
    }

    if (candidates.length === 0) return null;

    candidates.sort((a, b) => a.date.getTime() - b.date.getTime());
    const upcoming = candidates.find((c) => !isBefore(startOfDay(c.date), today));
    return upcoming || candidates[0];
  }, [openTasks, project.steps, today]);

  const clientDisplayName = linkedContact
    ? linkedContact.businessName?.trim() || linkedContact.name?.trim() || null
    : null;
  const locationDisplay = project.location?.trim() || clientDisplayName || 'Not set';
  const priorityLabel = getPriorityLabel(project);
  const visibleOpenTasks = openTasks.slice(0, 3);

  return (
    <div className="space-y-5">
      {/* Unified 3-Column KPI Summary Strip */}
      <section
        aria-label="Project key metrics"
        className="grid grid-cols-1 divide-y divide-slate-200/80 dark:divide-slate-800 rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.03)] md:grid-cols-3 md:divide-x md:divide-y-0"
      >
        {/* 1. Tasks completed */}
        <button
          type="button"
          onClick={() => onNavigateTab('tasks')}
          className="group flex items-start gap-4 px-5 py-5 sm:px-6 text-left transition-colors hover:bg-emerald-50/30 dark:hover:bg-emerald-950/15 first:rounded-t-2xl md:first:rounded-l-2xl md:first:rounded-tr-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary/40"
        >
          <OgeemoIcon name="to-do-list" framed={false} className="mt-0.5 h-10 w-10 shrink-0" />
          <div className="min-w-0 flex-1">
            <p className="text-xs sm:text-[13px] font-medium text-slate-500 dark:text-slate-400">
              Tasks completed
            </p>
            <p className="mt-1 text-2xl font-bold tracking-tight tabular-nums text-slate-900 dark:text-slate-100 group-hover:text-[#0c6b53] dark:group-hover:text-emerald-300 transition-colors">
              {completedTasksCount} of {workTasks.length}
            </p>
            <div className="mt-3 max-w-[180px]">
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#e3efe9] dark:bg-slate-800">
                <div
                  className="h-full rounded-full bg-[#0c6b53] dark:bg-emerald-500 transition-all duration-300"
                  style={{ width: `${taskCompletionPct}%` }}
                />
              </div>
            </div>
          </div>
        </button>

        {/* 2. Next scheduled work */}
        <button
          type="button"
          onClick={() => onNavigateTab('schedule')}
          className="group flex items-start gap-4 px-5 py-5 sm:px-6 text-left transition-colors hover:bg-emerald-50/30 dark:hover:bg-emerald-950/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary/40"
        >
          <OgeemoIcon name="calendar" framed={false} className="mt-0.5 h-10 w-10 shrink-0" />
          <div className="min-w-0 flex-1">
            <p className="text-xs sm:text-[13px] font-medium text-slate-500 dark:text-slate-400">
              Next scheduled work
            </p>
            {nextScheduledWork ? (
              <>
                <p className="mt-1 truncate text-2xl font-bold tracking-tight tabular-nums text-slate-900 dark:text-slate-100 group-hover:text-[#0c6b53] dark:group-hover:text-emerald-300 transition-colors">
                  {format(nextScheduledWork.date, 'MMM d, yyyy')}
                </p>
                <p className="mt-1.5 truncate text-xs sm:text-[13px] text-slate-500 dark:text-slate-400 tabular-nums">
                  {nextScheduledWork.title}
                  {nextScheduledWork.hasExplicitTime
                    ? ` · ${format(nextScheduledWork.date, 'h:mm a')}`
                    : ''}
                </p>
              </>
            ) : (
              <>
                <p className="mt-1 text-xl font-bold tracking-tight text-slate-700 dark:text-slate-300">
                  None scheduled
                </p>
                <p className="mt-1.5 text-xs sm:text-[13px] text-slate-500 dark:text-slate-400">
                  Schedule a task to see upcoming work
                </p>
              </>
            )}
          </div>
        </button>

        {/* 3. Actual time recorded */}
        <button
          type="button"
          onClick={() => onNavigateTab('time')}
          className="group flex items-start gap-4 px-5 py-5 sm:px-6 text-left transition-colors hover:bg-emerald-50/30 dark:hover:bg-emerald-950/15 last:rounded-b-2xl md:last:rounded-r-2xl md:last:rounded-bl-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary/40"
        >
          <OgeemoIcon
            name="employee-time-log-report"
            framed={false}
            className="mt-0.5 h-10 w-10 shrink-0"
          />
          <div className="min-w-0 flex-1">
            <p className="text-xs sm:text-[13px] font-medium text-slate-500 dark:text-slate-400">
              Actual time recorded
            </p>
            <p className="mt-1 text-2xl font-bold tracking-tight tabular-nums text-slate-900 dark:text-slate-100 group-hover:text-[#0c6b53] dark:group-hover:text-emerald-300 transition-colors">
              {formatHoursAndMinutes(totalWorkedSeconds)}
            </p>
          </div>
        </button>
      </section>

      {/* Main Asymmetric Two-Column Overview */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 items-stretch">
        {/* Left (~2/3): Outstanding work */}
        <section
          aria-label="Outstanding work"
          className="flex flex-col rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 shadow-[0_1px_2px_rgba(15,23,42,0.03)] lg:col-span-8"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
            <h3 className="text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100">
              Outstanding work
            </h3>
            <Button
              type="button"
              onClick={onAddTask}
              className="h-10 rounded-xl bg-[#0c6b53] hover:bg-[#095542] text-white px-5 text-sm font-semibold shadow-xs whitespace-nowrap shrink-0"
            >
              <Plus className="mr-1.5 h-4 w-4" />
              Add task
            </Button>
          </div>

          {visibleOpenTasks.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center py-10 text-center">
              <CheckCircle2 className="h-9 w-9 text-[#0c6b53]/70 dark:text-emerald-400/70" />
              <p className="mt-2.5 text-sm font-semibold text-slate-900 dark:text-slate-100">
                {workTasks.length === 0 ? 'No tasks added yet' : 'All project tasks are complete'}
              </p>
              <p className="mt-1 text-xs sm:text-sm text-slate-500 dark:text-slate-400 max-w-sm">
                {workTasks.length === 0
                  ? 'Add your first task to assign work and track progress on this project.'
                  : 'Use Add task above to create follow-up work or open Tasks & Assignments to review completed items.'}
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {visibleOpenTasks.map((task) => {
                const assignee = task.workerId ? workerNameById.get(task.workerId) : null;
                const due = toValidDate(task.dueDate);
                const start = toValidDate(task.start);
                const displayDate = due || start;
                const isDueToday = Boolean(displayDate && isSameDay(displayDate, today));
                const isOverdue = Boolean(displayDate && isBefore(startOfDay(displayDate), today));
                const isScheduledItem = Boolean(task.isScheduled || start);
                const isBusy = togglingTaskId === task.id;

                let statusText = 'Not scheduled';
                if (displayDate) {
                  const datePart = format(displayDate, 'MMM d');
                  if (isDueToday) {
                    statusText = `${datePart} · Due today`;
                  } else if (isOverdue) {
                    statusText = `${datePart} · Overdue`;
                  } else if (isScheduledItem) {
                    statusText = `${datePart} · Scheduled`;
                  } else {
                    statusText = `${datePart} · Not scheduled`;
                  }
                }

                return (
                  <div
                    key={task.id}
                    className="group flex items-center gap-3.5 py-4 first:pt-4 transition-colors"
                  >
                    <button
                      type="button"
                      role="checkbox"
                      aria-checked={false}
                      aria-label={`Mark "${task.title}" complete`}
                      disabled={isBusy}
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleTaskComplete(task);
                      }}
                      className={cn(
                        'flex h-5 w-5 shrink-0 items-center justify-center rounded-[5px] border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-transparent transition-colors hover:border-[#0c6b53] hover:text-[#0c6b53]/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 disabled:opacity-60',
                      )}
                    >
                      {isBusy ? (
                        <LoaderCircle className="h-3.5 w-3.5 animate-spin text-[#0c6b53]" />
                      ) : (
                        <Check className="h-3.5 w-3.5 stroke-[2.5]" />
                      )}
                    </button>

                    <Link
                      href={`/event-manager?eventId=${task.id}`}
                      className="flex min-w-0 flex-1 items-center justify-between gap-4 rounded-lg -my-1.5 py-1.5 px-1 transition-colors hover:bg-emerald-50/35 dark:hover:bg-emerald-950/20"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-[15px] font-medium text-slate-900 dark:text-slate-100 group-hover:text-[#0c6b53] dark:group-hover:text-emerald-300 transition-colors">
                          {task.title}
                        </p>
                        <p className="mt-0.5 truncate text-xs sm:text-[13px] text-slate-500 dark:text-slate-400">
                          {assignee ? `Assigned to ${assignee}` : 'Unassigned'}
                        </p>
                      </div>

                      <div className="flex shrink-0 items-center gap-2.5">
                        <span
                          className={cn(
                            'text-xs sm:text-[13px] tabular-nums whitespace-nowrap',
                            isDueToday || isOverdue
                              ? 'font-medium text-[#b4432f] dark:text-rose-400'
                              : 'text-slate-500 dark:text-slate-400',
                          )}
                        >
                          {statusText}
                        </span>
                        <ChevronRight className="h-4 w-4 text-slate-400 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-[#0c6b53] dark:group-hover:text-emerald-300" />
                      </div>
                    </Link>
                  </div>
                );
              })}
            </div>
          )}

          {openTasks.length > 0 && (
            <div className="mt-auto border-t border-slate-100 dark:border-slate-800 pt-4">
              <button
                type="button"
                onClick={() => onNavigateTab('tasks')}
                className="inline-flex items-center gap-1 text-sm font-semibold text-[#0c6b53] dark:text-emerald-400 transition-opacity hover:opacity-80"
              >
                <span>
                  View all {openTasks.length} open {openTasks.length === 1 ? 'task' : 'tasks'}
                </span>
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          )}
        </section>

        {/* Right (~1/3): Project details */}
        <section
          aria-label="Project details"
          className="flex flex-col rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 shadow-[0_1px_2px_rgba(15,23,42,0.03)] lg:col-span-4"
        >
          <h3 className="pb-4 border-b border-slate-100 dark:border-slate-800 text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Project details
          </h3>

          <dl className="mt-4 space-y-5">
            <div>
              <dt className="text-xs sm:text-[13px] font-medium text-slate-500 dark:text-slate-400">
                Description
              </dt>
              <dd className="mt-1.5 text-sm sm:text-[15px] leading-relaxed text-slate-800 dark:text-slate-200 whitespace-pre-wrap">
                {project.description?.trim() ? (
                  project.description.trim()
                ) : (
                  <button
                    type="button"
                    onClick={onOpenEditProject}
                    className="text-left text-sm text-slate-400 hover:text-[#0c6b53] transition-colors"
                  >
                    No description added yet. Click to add project details.
                  </button>
                )}
              </dd>
            </div>

            <div>
              <dt className="text-xs sm:text-[13px] font-medium text-slate-500 dark:text-slate-400">
                Location
              </dt>
              <dd className="mt-1 text-sm sm:text-[15px] font-medium text-slate-900 dark:text-slate-100">
                {locationDisplay}
              </dd>
            </div>

            <div>
              <dt className="text-xs sm:text-[13px] font-medium text-slate-500 dark:text-slate-400">
                Priority
              </dt>
              <dd className="mt-1 text-sm sm:text-[15px] font-medium text-slate-900 dark:text-slate-100">
                {priorityLabel}
              </dd>
            </div>
          </dl>
        </section>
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
        <div className="inline-flex items-center gap-1 rounded-xl border border-slate-200/70 dark:border-slate-700/80 bg-[#eef5f2]/85 dark:bg-slate-800/80 p-1">
          <button
            type="button"
            onClick={() => setViewMode('board')}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap',
              viewMode === 'board'
                ? 'bg-white dark:bg-slate-900 text-[#0c6b53] dark:text-emerald-300 shadow-xs'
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
              'inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap',
              viewMode === 'planner'
                ? 'bg-white dark:bg-slate-900 text-[#0c6b53] dark:text-emerald-300 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100',
            )}
          >
            <Route className="h-3.5 w-3.5" />
            Steps Planner
          </button>
        </div>

        <div className="flex items-center gap-2">
          <Button
            asChild
            variant="outline"
            size="sm"
            className="h-9 rounded-xl border-slate-200/90 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-[#0c6b53] dark:text-emerald-300 hover:border-[#0c6b53]/40 hover:bg-emerald-50/70 hover:text-[#095542] whitespace-nowrap"
          >
            <Link href={viewMode === 'board' ? `${projectPath || `/projects/${projectId}`}/tasks` : `/project-plan?projectId=${projectId}`}>
              Open full screen
              <ExternalLink className="ml-1.5 h-3.5 w-3.5" />
            </Link>
          </Button>
        </div>
      </div>

      {viewMode === 'board' ? (
        <ProjectTasksView projectId={projectId} embedded />
      ) : (
        <div className="overflow-hidden rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          <ProjectStepsView projectId={projectId} embedded />
        </div>
      )}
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
    <section className="overflow-hidden rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 px-5 py-4">
        <div>
          <h3 className="text-[16px] font-bold text-slate-900 dark:text-slate-100">Project schedule</h3>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {scheduleItems.length} scheduled {scheduleItems.length === 1 ? 'item' : 'items'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            asChild
            size="sm"
            className="h-9 rounded-xl bg-[#0c6b53] hover:bg-[#095542] text-white px-4 text-xs font-semibold shadow-xs whitespace-nowrap"
          >
            <Link href={`/event-manager?projectId=${project.id}`}>
              <Plus className="mr-1.5 h-3.5 w-3.5" />
              Schedule task
            </Link>
          </Button>
          <Button
            asChild
            variant="outline"
            size="sm"
            className="h-9 rounded-xl border-slate-200/90 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-[#0c6b53] dark:text-emerald-300 hover:border-[#0c6b53]/40 hover:bg-emerald-50/70 hover:text-[#095542] whitespace-nowrap"
          >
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
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onNavigateTab('tasks')}
              className="rounded-xl border-slate-200/90 dark:border-slate-700 text-[#0c6b53] dark:text-emerald-300 hover:border-[#0c6b53]/40 hover:bg-emerald-50/70"
            >
              Manage tasks
            </Button>
          </div>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="border-b border-slate-200/70 dark:border-slate-800 bg-[#eef5f2] dark:bg-slate-800/60 hover:bg-[#eef5f2] dark:hover:bg-slate-800/60">
                <TableHead className="h-10 pl-5 text-xs font-semibold text-[#23433a] dark:text-slate-200">
                  Date
                </TableHead>
                <TableHead className="h-10 text-xs font-semibold text-[#23433a] dark:text-slate-200">
                  Item
                </TableHead>
                <TableHead className="h-10 text-xs font-semibold text-[#23433a] dark:text-slate-200">
                  Type
                </TableHead>
                <TableHead className="h-10 text-xs font-semibold text-[#23433a] dark:text-slate-200">
                  Assigned
                </TableHead>
                <TableHead className="h-10 pr-5 text-right text-xs font-semibold text-[#23433a] dark:text-slate-200">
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
                    className="group cursor-pointer border-b border-slate-100 dark:border-slate-800/80 transition-colors hover:bg-emerald-50/35 dark:hover:bg-emerald-950/20"
                  >
                    <TableCell className="py-3 pl-5 text-xs font-medium tabular-nums whitespace-nowrap text-slate-700 dark:text-slate-300">
                      {format(item.date, 'MMM d, yyyy')}
                    </TableCell>
                    <TableCell className="py-3 text-sm font-semibold text-slate-900 dark:text-slate-100 group-hover:text-[#0c6b53] dark:group-hover:text-emerald-300 transition-colors">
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
                              ? 'font-semibold text-[#0c6b53] dark:text-emerald-400'
                              : item.isOverdue
                                ? 'font-semibold text-rose-700 dark:text-rose-400'
                                : 'text-slate-600 dark:text-slate-400',
                          )}
                        >
                          {item.isOverdue ? `${item.statusLabel} · Overdue` : item.statusLabel}
                        </span>
                        <ChevronRight className="h-3.5 w-3.5 text-slate-300 transition-transform group-hover:translate-x-0.5 group-hover:text-[#0c6b53] dark:text-slate-600 dark:group-hover:text-emerald-300" />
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
        <section className="rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-[15px] font-bold text-slate-900 dark:text-slate-100">Task completion</h3>
            <span className="text-sm font-bold tabular-nums text-[#0c6b53] dark:text-emerald-400">{taskPct}%</span>
          </div>
          <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-[#e3efe9] dark:bg-slate-800">
            <div
              className="h-full rounded-full bg-[#0c6b53] dark:bg-emerald-500 transition-all duration-300"
              style={{ width: `${taskPct}%` }}
            />
          </div>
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
              <p className="text-lg font-bold tabular-nums text-[#0c6b53] dark:text-emerald-400">{doneCount}</p>
              <p className="text-xs text-slate-500 dark:text-slate-400">Completed</p>
            </div>
          </div>
        </section>

        {/* Planned Steps Progress */}
        <section className="rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-[15px] font-bold text-slate-900 dark:text-slate-100">Planned steps</h3>
            <span className="text-sm font-bold tabular-nums text-[#0c6b53] dark:text-emerald-400">{stepPct}%</span>
          </div>
          <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-[#e3efe9] dark:bg-slate-800">
            <div
              className="h-full rounded-full bg-[#0c6b53] dark:bg-emerald-500 transition-all duration-300"
              style={{ width: `${stepPct}%` }}
            />
          </div>
          <p className="mt-3 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {completedSteps} of {steps.length} planned {steps.length === 1 ? 'step' : 'steps'} completed
          </p>
          <div className="mt-4 border-t border-slate-100 dark:border-slate-800 pt-3">
            {steps.length === 0 ? (
              <div className="flex items-center justify-between">
                <p className="text-xs text-slate-500 dark:text-slate-400">No steps planned yet.</p>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => onNavigateTab('tasks')}
                  className="h-8 rounded-xl border-slate-200/90 dark:border-slate-700 text-xs font-semibold text-[#0c6b53] dark:text-emerald-300 hover:border-[#0c6b53]/40 hover:bg-emerald-50/70"
                >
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
                          step.isCompleted ? 'text-[#0c6b53] dark:text-emerald-400' : 'text-slate-300 dark:text-slate-700',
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
      <section className="overflow-hidden rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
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
              className="h-9 rounded-xl bg-[#0c6b53] hover:bg-[#095542] text-white px-4 text-xs font-semibold shadow-xs whitespace-nowrap"
            >
              <Clock className="mr-1.5 h-3.5 w-3.5" />
              Log time
            </Button>
            {(project.contactId || project.clientId) && (
              <Button
                asChild
                variant="outline"
                size="sm"
                className="h-9 rounded-xl border-slate-200/90 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-[#0c6b53] dark:text-emerald-300 hover:border-[#0c6b53]/40 hover:bg-emerald-50/70 hover:text-[#095542] whitespace-nowrap"
              >
                <Link href={`/reports/work-activity?contactId=${project.contactId || project.clientId}`}>
                  Work report
                  <ExternalLink className="ml-1.5 h-3.5 w-3.5" />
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
              <Button
                type="button"
                size="sm"
                onClick={() => setIsLogTimeOpen(true)}
                className="h-9 rounded-xl bg-[#0c6b53] hover:bg-[#095542] text-white px-4 text-xs font-semibold shadow-xs"
              >
                <Clock className="mr-1.5 h-3.5 w-3.5" />
                Log first entry
              </Button>
            </div>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="border-b border-slate-200/70 dark:border-slate-800 bg-[#eef5f2] dark:bg-slate-800/60 hover:bg-[#eef5f2] dark:hover:bg-slate-800/60">
                  <TableHead className="h-10 pl-5 text-xs font-semibold text-[#23433a] dark:text-slate-200">
                    Date
                  </TableHead>
                  <TableHead className="h-10 text-xs font-semibold text-[#23433a] dark:text-slate-200">
                    Work description
                  </TableHead>
                  <TableHead className="h-10 text-xs font-semibold text-[#23433a] dark:text-slate-200">
                    Worker
                  </TableHead>
                  <TableHead className="h-10 text-xs font-semibold text-[#23433a] dark:text-slate-200">
                    Billing
                  </TableHead>
                  <TableHead className="h-10 pr-5 text-right text-xs font-semibold text-[#23433a] dark:text-slate-200">
                    Hours
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((row) => (
                  <TableRow
                    key={row.id}
                    className="border-b border-slate-100 dark:border-slate-800/80 transition-colors hover:bg-emerald-50/35 dark:hover:bg-emerald-950/20"
                  >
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
                            ? 'font-semibold text-[#0c6b53] dark:text-emerald-400'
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
