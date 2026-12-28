'use client';

import React, { useMemo } from 'react';
import Link from 'next/link';
import { differenceInCalendarDays, format, isBefore, isSameDay, startOfDay } from 'date-fns';
import { CheckCircle2, ChevronRight, Info } from 'lucide-react';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import type { Event as TaskEvent, Project } from '@/types/calendar-types';
import type { Worker } from '@/services/payroll-service';
import type { ProjectDetailTabId } from '@/components/projects/project-detail-tabs';
import { cn } from '@/lib/utils';

interface ProjectProgressTabProps {
  project: Project;
  workTasks: TaskEvent[];
  workers: Worker[];
  onNavigateTab: (tab: ProjectDetailTabId) => void;
}

function toValidDate(value?: Date | string | null): Date | null {
  if (!value) return null;
  const d = value instanceof Date ? value : new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

function formatShortPersonName(name?: string | null): string | null {
  if (!name?.trim()) return null;
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) {
    return `${parts[0][0].toUpperCase()}. ${parts[parts.length - 1]}`;
  }
  return parts[0];
}

export function ProjectProgressTab({
  project,
  workTasks,
  workers,
  onNavigateTab,
}: ProjectProgressTabProps) {
  const today = useMemo(() => startOfDay(new Date()), []);

  const workerShortNameById = useMemo(
    () => new Map(workers.map((w) => [w.id, formatShortPersonName(w.name) || w.name])),
    [workers],
  );

  const metrics = useMemo(() => {
    const done = workTasks.filter((t) => t.status === 'done').length;
    const inProgress = workTasks.filter((t) => t.status === 'inProgress').length;
    const notStarted = workTasks.filter((t) => t.status === 'todo').length;
    const total = workTasks.length;
    const pct = total > 0 ? Math.round((done / total) * 100) : 0;

    const overdueTasks = workTasks.filter((t) => {
      if (t.status === 'done') return false;
      const due = toValidDate(t.dueDate || t.start);
      return Boolean(due && isBefore(startOfDay(due), today));
    });

    return {
      done,
      inProgress,
      notStarted,
      total,
      pct,
      overdueCount: overdueTasks.length,
    };
  }, [workTasks, today]);

  const targetCompletionSummary = useMemo(() => {
    const endDate = toValidDate(project.endDate);
    if (project.status === 'completed') {
      return {
        headline: 'Completed',
        subline: endDate ? format(endDate, 'MMM d, yyyy') : 'All milestones finished',
        tone: 'emerald' as const,
      };
    }
    if (!endDate) {
      return {
        headline: 'Not set',
        subline: 'Add a target date in Edit project',
        tone: 'muted' as const,
      };
    }
    const diff = differenceInCalendarDays(startOfDay(endDate), today);
    if (diff > 0) {
      return {
        headline: `${diff} ${diff === 1 ? 'day' : 'days'} left`,
        subline: format(endDate, 'MMM d, yyyy'),
        tone: 'default' as const,
      };
    }
    if (diff === 0) {
      return {
        headline: 'Due today',
        subline: format(endDate, 'MMM d, yyyy'),
        tone: 'danger' as const,
      };
    }
    const overdueDays = Math.abs(diff);
    return {
      headline: `${overdueDays} ${overdueDays === 1 ? 'day' : 'days'} overdue`,
      subline: format(endDate, 'MMM d, yyyy'),
      tone: 'danger' as const,
    };
  }, [project.endDate, project.status, today]);

  const phaseRows = useMemo(() => {
    const sortedPhases = [...(project.phases || [])].sort((a, b) => a.order - b.order);
    const validPhaseIds = new Set(sortedPhases.map((p) => p.id));

    const buildRow = (id: string, name: string, tasksInPhase: TaskEvent[]) => {
      const done = tasksInPhase.filter((t) => t.status === 'done').length;
      const total = tasksInPhase.length;
      const pct = total > 0 ? Math.round((done / total) * 100) : 0;
      const openInPhase = tasksInPhase.filter((t) => t.status !== 'done');
      const overdue = openInPhase.filter((t) => {
        const due = toValidDate(t.dueDate || t.start);
        return Boolean(due && isBefore(startOfDay(due), today));
      }).length;
      const unassigned = openInPhase.filter((t) => !t.workerId).length;
      return { id, name, done, total, pct, overdue, unassigned };
    };

    const rows = sortedPhases.map((phase) =>
      buildRow(
        phase.id,
        phase.name,
        workTasks.filter((t) => t.phaseId === phase.id),
      ),
    );

    const unphasedTasks = workTasks.filter((t) => !t.phaseId || !validPhaseIds.has(t.phaseId));
    if (unphasedTasks.length > 0 || rows.length === 0) {
      rows.push(
        buildRow(
          'general',
          rows.length > 0 ? 'General tasks' : 'Project tasks',
          unphasedTasks,
        ),
      );
    }

    return rows;
  }, [project.phases, workTasks, today]);

  const attentionItems = useMemo(() => {
    const openTasks = workTasks.filter((t) => t.status !== 'done');
    const items: Array<{
      task: TaskEvent;
      reason: 'overdue' | 'dueToday' | 'unassigned';
      label: string;
      assignee: string | null;
      sortRank: number;
      dateTs: number;
    }> = [];

    for (const task of openTasks) {
      const due = toValidDate(task.dueDate || task.start);
      const assignee = task.workerId ? workerShortNameById.get(task.workerId) || null : null;

      if (due && isBefore(startOfDay(due), today)) {
        items.push({
          task,
          reason: 'overdue',
          label: `Overdue · ${format(due, 'MMM d')}`,
          assignee,
          sortRank: 0,
          dateTs: due.getTime(),
        });
      } else if (due && isSameDay(due, today)) {
        items.push({
          task,
          reason: 'dueToday',
          label: `Due today · ${format(due, 'MMM d')}`,
          assignee,
          sortRank: 1,
          dateTs: due.getTime(),
        });
      } else if (!task.workerId) {
        items.push({
          task,
          reason: 'unassigned',
          label: due ? `Unassigned · ${format(due, 'MMM d')}` : 'Unassigned',
          assignee: null,
          sortRank: 2,
          dateTs: due ? due.getTime() : Number.MAX_SAFE_INTEGER,
        });
      }
    }

    return items
      .sort((a, b) => a.sortRank - b.sortRank || a.dateTs - b.dateTs)
      .slice(0, 5);
  }, [workTasks, today, workerShortNameById]);

  return (
    <div className="space-y-5">
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <h2 className="text-xl sm:text-[22px] font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Progress
          </h2>
          <Popover>
            <PopoverTrigger asChild>
              <button
                type="button"
                aria-label="About Progress"
                className="inline-flex h-6 w-6 items-center justify-center rounded-full text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800 dark:hover:text-slate-200"
              >
                <Info className="h-4 w-4" />
              </button>
            </PopoverTrigger>
            <PopoverContent align="start" className="w-72 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
              Monitor overall task completion, overdue items, days remaining until target completion, and progress across each project phase.
            </PopoverContent>
          </Popover>
        </div>

        <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 tabular-nums">
          As of {format(today, 'MMM d, yyyy')}
        </p>
      </div>

      {/* Unified 3-Column Progress KPI Card */}
      <section
        aria-label="Progress metrics"
        className="grid grid-cols-1 divide-y divide-slate-200/80 dark:divide-slate-800 rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.03)] md:grid-cols-12 md:divide-x md:divide-y-0"
      >
        {/* 1. Task completion */}
        <div className="p-5 sm:p-6 md:col-span-5">
          <p className="text-xs sm:text-[13px] font-medium text-slate-500 dark:text-slate-400">
            Task completion
          </p>
          <div className="mt-1.5 flex flex-wrap items-baseline gap-3">
            <span className="text-3xl sm:text-[34px] font-bold tracking-tight tabular-nums text-slate-900 dark:text-slate-100">
              {metrics.pct}%
            </span>
            <span className="text-sm text-slate-600 dark:text-slate-300 tabular-nums">
              {metrics.done} of {metrics.total} {metrics.total === 1 ? 'task' : 'tasks'} completed
            </span>
          </div>
          <div className="mt-3.5 h-2 w-full overflow-hidden rounded-full bg-[#e3efe9] dark:bg-slate-800">
            <div
              className="h-full rounded-full bg-[#0c6b53] dark:bg-emerald-500 transition-all duration-300"
              style={{ width: `${metrics.pct}%` }}
            />
          </div>
          <p className="mt-2.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {metrics.inProgress} in progress · {metrics.notStarted} not started
          </p>
        </div>

        {/* 2. Overdue tasks */}
        <div className="p-5 sm:p-6 md:col-span-3">
          <p className="text-xs sm:text-[13px] font-medium text-slate-500 dark:text-slate-400">
            Overdue tasks
          </p>
          <p
            className={cn(
              'mt-1.5 text-3xl sm:text-[34px] font-bold tracking-tight tabular-nums',
              metrics.overdueCount > 0
                ? 'text-[#b4432f] dark:text-rose-400'
                : 'text-slate-900 dark:text-slate-100',
            )}
          >
            {metrics.overdueCount}
          </p>
          <p
            className={cn(
              'mt-2 text-xs sm:text-[13px] font-medium',
              metrics.overdueCount > 0
                ? 'text-[#b4432f] dark:text-rose-400'
                : 'text-[#0c6b53] dark:text-emerald-400',
            )}
          >
            {metrics.overdueCount > 0 ? 'Require attention' : 'On track'}
          </p>
        </div>

        {/* 3. Target completion */}
        <div className="p-5 sm:p-6 md:col-span-4">
          <p className="text-xs sm:text-[13px] font-medium text-slate-500 dark:text-slate-400">
            Target completion
          </p>
          <p
            className={cn(
              'mt-1.5 text-2xl sm:text-[30px] font-bold tracking-tight tabular-nums',
              targetCompletionSummary.tone === 'danger'
                ? 'text-[#b4432f] dark:text-rose-400'
                : targetCompletionSummary.tone === 'emerald'
                  ? 'text-[#0c6b53] dark:text-emerald-400'
                  : targetCompletionSummary.tone === 'muted'
                    ? 'text-slate-500 dark:text-slate-400'
                    : 'text-slate-900 dark:text-slate-100',
            )}
          >
            {targetCompletionSummary.headline}
          </p>
          <p className="mt-2 text-xs sm:text-[13px] text-slate-500 dark:text-slate-400 tabular-nums">
            {targetCompletionSummary.subline}
          </p>
        </div>
      </section>

      {/* Bottom Two-Column Progress Split */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 items-stretch">
        {/* Left: Progress by phase */}
        <section
          aria-label="Progress by phase"
          className="rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 shadow-[0_1px_2px_rgba(15,23,42,0.03)] lg:col-span-7"
        >
          <div className="flex items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
            <h3 className="text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100">
              Progress by phase
            </h3>
            <button
              type="button"
              onClick={() => onNavigateTab('tasks')}
              className="text-xs sm:text-sm font-semibold text-[#0c6b53] dark:text-emerald-400 transition-opacity hover:opacity-80"
            >
              View plan
            </button>
          </div>

          {workTasks.length === 0 && (project.phases || []).length === 0 ? (
            <div className="py-10 text-center">
              <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                No phases or tasks yet
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Add phases and tasks in Tasks &amp; Assignments to track progress by stage.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {phaseRows.map((row) => (
                <div key={row.id} className="py-4 first:pt-4 last:pb-1">
                  <div className="flex items-center justify-between gap-3">
                    <span className="truncate text-sm sm:text-[15px] font-bold text-slate-900 dark:text-slate-100">
                      {row.name}
                    </span>
                    <span className="shrink-0 text-xs sm:text-sm text-slate-600 dark:text-slate-300 tabular-nums">
                      {row.done} of {row.total} completed
                    </span>
                  </div>

                  <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-[#e3efe9] dark:bg-slate-800">
                    <div
                      className="h-full rounded-full bg-[#0c6b53] dark:bg-emerald-500 transition-all duration-300"
                      style={{ width: `${row.pct}%` }}
                    />
                  </div>

                  <div className="mt-2 flex flex-wrap items-center gap-x-2 text-xs">
                    {row.overdue > 0 && (
                      <span className="font-medium text-[#b4432f] dark:text-rose-400 tabular-nums">
                        {row.overdue} overdue
                      </span>
                    )}
                    {row.overdue > 0 && row.unassigned > 0 && (
                      <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
                        ·
                      </span>
                    )}
                    {row.unassigned > 0 && (
                      <span className="font-medium text-[#9a6314] dark:text-amber-300 tabular-nums">
                        {row.unassigned} unassigned
                      </span>
                    )}
                    {row.overdue === 0 && row.unassigned === 0 && row.total > 0 && (
                      <span className="text-slate-400 dark:text-slate-500">
                        {row.done === row.total ? 'Phase complete' : 'On track'}
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Right: Needs attention */}
        <section
          aria-label="Needs attention"
          className="flex flex-col rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 shadow-[0_1px_2px_rgba(15,23,42,0.03)] lg:col-span-5"
        >
          <h3 className="pb-4 border-b border-slate-100 dark:border-slate-800 text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Needs attention
          </h3>

          {attentionItems.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center py-10 text-center">
              <CheckCircle2 className="h-9 w-9 text-[#0c6b53]/70 dark:text-emerald-400/70" />
              <p className="mt-2.5 text-sm font-semibold text-slate-900 dark:text-slate-100">
                Everything is on track
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                No overdue or unassigned tasks right now.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {attentionItems.map((item) => (
                <Link
                  key={item.task.id}
                  href={`/event-manager?eventId=${item.task.id}`}
                  className="group block py-3.5 transition-colors"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-sm sm:text-[15px] font-semibold text-slate-900 dark:text-slate-100 group-hover:text-[#0c6b53] dark:group-hover:text-emerald-300 transition-colors">
                      {item.task.title}
                    </span>
                    <ChevronRight className="h-4 w-4 shrink-0 text-[#0c6b53] dark:text-emerald-400 transition-transform duration-150 group-hover:translate-x-0.5" />
                  </div>
                  <div className="mt-1 flex items-center justify-between gap-2 text-xs tabular-nums">
                    <span
                      className={cn(
                        'font-medium',
                        item.reason === 'unassigned'
                          ? 'text-[#9a6314] dark:text-amber-300'
                          : 'text-[#b4432f] dark:text-rose-400',
                      )}
                    >
                      {item.label}
                    </span>
                    {item.assignee && (
                      <span className="text-slate-500 dark:text-slate-400">
                        {item.assignee}
                      </span>
                    )}
                  </div>
                </Link>
              ))}
            </div>
          )}

          <div className="mt-auto border-t border-slate-100 dark:border-slate-800 pt-4">
            <button
              type="button"
              onClick={() => onNavigateTab('tasks')}
              className="inline-flex items-center gap-1 text-sm font-semibold text-[#0c6b53] dark:text-emerald-400 transition-opacity hover:opacity-80"
            >
              <span>View all open tasks</span>
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
