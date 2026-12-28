'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { format, isBefore, isSameDay, startOfDay } from 'date-fns';
import {
  Check,
  ChevronDown,
  ChevronRight,
  Info,
  LoaderCircle,
  Plus,
  Search,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';
import { updateProject, type Project, type ProjectPhase } from '@/services/project-service';
import type { Event as TaskEvent, TaskStatus } from '@/types/calendar-types';
import type { Worker } from '@/services/payroll-service';
import { cn } from '@/lib/utils';

type TaskVisibilityFilter = 'open' | 'all' | 'completed' | 'overdue';
type TaskGroupBy = 'phase' | 'assignee' | 'status' | 'none';

interface ProjectTasksAssignmentsTabProps {
  project: Project;
  workTasks: TaskEvent[];
  workers: Worker[];
  togglingTaskId?: string | null;
  onToggleTaskComplete: (task: TaskEvent) => void;
  onChangeTaskStatus: (task: TaskEvent, nextStatus: TaskStatus) => void;
  onAddTask: (phaseId?: string | null) => void;
  onProjectUpdated: (updated: Project) => void;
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

function getPriorityInfo(task: TaskEvent): { label: string; className: string } {
  if (task.importance === 'A' || task.urgency === 'urgent') {
    return {
      label: 'High',
      className: 'font-medium text-[#9a5b13] dark:text-amber-300',
    };
  }
  if (task.importance === 'C') {
    return {
      label: 'Low',
      className: 'text-slate-400 dark:text-slate-500',
    };
  }
  return {
    label: 'Normal',
    className: 'text-slate-600 dark:text-slate-400',
  };
}

function getStatusPillInfo(status: TaskStatus): {
  label: string;
  className: string;
  nextStatus: TaskStatus;
} {
  if (status === 'inProgress') {
    return {
      label: 'In progress',
      className: 'bg-[#e6f4ee] text-[#0c6b53] hover:bg-[#d5ece2] dark:bg-emerald-950/60 dark:text-emerald-300',
      nextStatus: 'done',
    };
  }
  if (status === 'done') {
    return {
      label: 'Completed',
      className: 'bg-emerald-100/80 text-[#0c6b53] hover:bg-emerald-200/70 dark:bg-emerald-950/70 dark:text-emerald-300',
      nextStatus: 'todo',
    };
  }
  return {
    label: 'Not started',
    className: 'bg-[#edf1f3] text-slate-600 hover:bg-slate-200/80 dark:bg-slate-800 dark:text-slate-300',
    nextStatus: 'inProgress',
  };
}

function formatScheduleCell(task: TaskEvent): { text: string; isScheduled: boolean } {
  const start = toValidDate(task.start);
  if (!start) return { text: 'Not scheduled', isScheduled: false };
  const h = start.getHours();
  const m = start.getMinutes();
  const hasTime = !(h === 0 && m === 0) && !(h === 12 && m === 0 && !task.isScheduled);
  return {
    text: hasTime ? `${format(start, 'MMM d')} · ${format(start, 'h:mm a')}` : format(start, 'MMM d'),
    isScheduled: true,
  };
}

export function ProjectTasksAssignmentsTab({
  project,
  workTasks,
  workers,
  togglingTaskId,
  onToggleTaskComplete,
  onChangeTaskStatus,
  onAddTask,
  onProjectUpdated,
}: ProjectTasksAssignmentsTabProps) {
  const { toast } = useToast();
  const today = useMemo(() => startOfDay(new Date()), []);

  const [searchQuery, setSearchQuery] = useState('');
  const [visibilityFilter, setVisibilityFilter] = useState<TaskVisibilityFilter>('open');
  const [workerFilter, setWorkerFilter] = useState<string>('all');
  const [groupBy, setGroupBy] = useState<TaskGroupBy>('phase');
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});

  const [isAddPhaseOpen, setIsAddPhaseOpen] = useState(false);
  const [newPhaseName, setNewPhaseName] = useState('');
  const [isSavingPhase, setIsSavingPhase] = useState(false);

  const workerShortNameById = useMemo(
    () => new Map(workers.map((w) => [w.id, formatShortPersonName(w.name) || w.name])),
    [workers],
  );

  const sortedPhases = useMemo(
    () => [...(project.phases || [])].sort((a, b) => a.order - b.order),
    [project.phases],
  );

  const openCount = useMemo(
    () => workTasks.filter((t) => t.status !== 'done').length,
    [workTasks],
  );
  const completedCount = workTasks.length - openCount;

  const filteredTasks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return workTasks
      .filter((task) => {
        if (visibilityFilter === 'open' && task.status === 'done') return false;
        if (visibilityFilter === 'completed' && task.status !== 'done') return false;
        if (visibilityFilter === 'overdue') {
          if (task.status === 'done') return false;
          const due = toValidDate(task.dueDate || task.start);
          if (!due || !isBefore(startOfDay(due), today)) return false;
        }
        if (workerFilter === 'unassigned' && task.workerId) return false;
        if (workerFilter !== 'all' && workerFilter !== 'unassigned' && task.workerId !== workerFilter) {
          return false;
        }
        if (q) {
          const workerName = task.workerId ? workerShortNameById.get(task.workerId) || '' : 'unassigned';
          const matchesTitle = task.title.toLowerCase().includes(q);
          const matchesWorker = workerName.toLowerCase().includes(q);
          const matchesDesc = (task.description || '').toLowerCase().includes(q);
          if (!matchesTitle && !matchesWorker && !matchesDesc) return false;
        }
        return true;
      })
      .sort((a, b) => {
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
  }, [workTasks, visibilityFilter, workerFilter, searchQuery, today, workerShortNameById]);

  type TaskGroup = {
    id: string;
    label: string;
    phaseId?: string | null;
    tasks: TaskEvent[];
    completedInGroup: number;
    totalInGroup: number;
  };

  const groups = useMemo<TaskGroup[]>(() => {
    if (groupBy === 'none') {
      return [
        {
          id: 'all',
          label: '',
          tasks: filteredTasks,
          completedInGroup: completedCount,
          totalInGroup: workTasks.length,
        },
      ];
    }

    if (groupBy === 'phase') {
      const validPhaseIds = new Set(sortedPhases.map((p) => p.id));
      const result: TaskGroup[] = [];

      for (const phase of sortedPhases) {
        const allInPhase = workTasks.filter((t) => t.phaseId === phase.id);
        const visibleInPhase = filteredTasks.filter((t) => t.phaseId === phase.id);
        const doneInPhase = allInPhase.filter((t) => t.status === 'done').length;
        // Show phase if it has visible tasks OR if there is no active search/worker filter
        if (visibleInPhase.length > 0 || (!searchQuery.trim() && workerFilter === 'all' && visibilityFilter === 'open')) {
          result.push({
            id: `phase-${phase.id}`,
            label: phase.name,
            phaseId: phase.id,
            tasks: visibleInPhase,
            completedInGroup: doneInPhase,
            totalInGroup: allInPhase.length,
          });
        }
      }

      const allUnphased = workTasks.filter((t) => !t.phaseId || !validPhaseIds.has(t.phaseId));
      const visibleUnphased = filteredTasks.filter((t) => !t.phaseId || !validPhaseIds.has(t.phaseId));
      if (visibleUnphased.length > 0 || (sortedPhases.length === 0 && workTasks.length > 0)) {
        result.push({
          id: 'phase-general',
          label: sortedPhases.length > 0 ? 'General tasks' : 'Project tasks',
          phaseId: null,
          tasks: visibleUnphased,
          completedInGroup: allUnphased.filter((t) => t.status === 'done').length,
          totalInGroup: allUnphased.length,
        });
      }

      return result;
    }

    if (groupBy === 'assignee') {
      const buckets = new Map<string, { label: string; all: TaskEvent[]; visible: TaskEvent[] }>();
      for (const t of workTasks) {
        const key = t.workerId || 'unassigned';
        const label = t.workerId ? workerShortNameById.get(t.workerId) || 'Assigned' : 'Unassigned';
        const bucket = buckets.get(key) || { label, all: [], visible: [] };
        bucket.all.push(t);
        buckets.set(key, bucket);
      }
      for (const t of filteredTasks) {
        const key = t.workerId || 'unassigned';
        const bucket = buckets.get(key);
        if (bucket) bucket.visible.push(t);
      }
      return Array.from(buckets.entries())
        .filter(([, b]) => b.visible.length > 0)
        .sort(([keyA, a], [keyB, b]) => {
          if (keyA === 'unassigned') return 1;
          if (keyB === 'unassigned') return -1;
          return a.label.localeCompare(b.label);
        })
        .map(([key, b]) => ({
          id: `assignee-${key}`,
          label: b.label,
          tasks: b.visible,
          completedInGroup: b.all.filter((t) => t.status === 'done').length,
          totalInGroup: b.all.length,
        }));
    }

    // Group by status
    const statusOrder: Array<{ key: TaskStatus; label: string }> = [
      { key: 'inProgress', label: 'In progress' },
      { key: 'todo', label: 'Not started' },
      { key: 'done', label: 'Completed' },
    ];
    return statusOrder
      .map(({ key, label }) => {
        const visible = filteredTasks.filter((t) => t.status === key);
        const all = workTasks.filter((t) => t.status === key);
        return {
          id: `status-${key}`,
          label,
          tasks: visible,
          completedInGroup: key === 'done' ? all.length : 0,
          totalInGroup: all.length,
        };
      })
      .filter((g) => g.tasks.length > 0);
  }, [
    groupBy,
    filteredTasks,
    completedCount,
    workTasks,
    sortedPhases,
    searchQuery,
    workerFilter,
    visibilityFilter,
    workerShortNameById,
  ]);

  const toggleGroupCollapsed = (groupId: string) => {
    setCollapsedGroups((prev) => ({ ...prev, [groupId]: !prev[groupId] }));
  };

  const handleAddPhase = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = newPhaseName.trim();
    if (!cleanName) {
      toast({ variant: 'destructive', title: 'Phase name is required' });
      return;
    }

    const nextPhases: ProjectPhase[] = [
      ...sortedPhases,
      {
        id: `phase_${Date.now()}`,
        name: cleanName,
        order: sortedPhases.length,
      },
    ];

    setIsSavingPhase(true);
    try {
      await updateProject(project.id, { phases: nextPhases });
      onProjectUpdated({ ...project, phases: nextPhases });
      toast({ title: 'Phase added', description: `"${cleanName}" is ready for tasks.` });
      setNewPhaseName('');
      setIsAddPhaseOpen(false);
    } catch (error: any) {
      toast({
        variant: 'destructive',
        title: 'Could not add phase',
        description: error?.message || 'Please try again.',
      });
    } finally {
      setIsSavingPhase(false);
    }
  };

  const footerCaption =
    visibilityFilter === 'open'
      ? 'Showing outstanding tasks'
      : visibilityFilter === 'completed'
        ? 'Showing completed tasks'
        : visibilityFilter === 'overdue'
          ? 'Showing overdue tasks'
          : 'Showing all tasks';

  return (
    <div className="space-y-4">
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <h2 className="text-xl sm:text-[22px] font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Tasks &amp; Assignments
          </h2>
          <Popover>
            <PopoverTrigger asChild>
              <button
                type="button"
                aria-label="About Tasks & Assignments"
                className="inline-flex h-6 w-6 items-center justify-center rounded-full text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800 dark:hover:text-slate-200"
              >
                <Info className="h-4 w-4" />
              </button>
            </PopoverTrigger>
            <PopoverContent align="start" className="w-72 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
              Organize project tasks by phase, assign workers, set priorities, and click any status pill or checkbox to update progress inline.
            </PopoverContent>
          </Popover>
        </div>

        <div className="flex items-center gap-2.5">
          <Button
            type="button"
            variant="outline"
            onClick={() => setIsAddPhaseOpen(true)}
            className="h-10 rounded-xl border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 text-sm font-semibold text-[#0c6b53] dark:text-emerald-300 shadow-[0_1px_2px_rgba(15,23,42,0.03)] hover:border-[#0c6b53]/40 hover:bg-emerald-50/70 hover:text-[#0c6b53] whitespace-nowrap shrink-0"
          >
            <Plus className="mr-1.5 h-4 w-4" />
            Add phase
          </Button>
          <Button
            type="button"
            onClick={() => onAddTask(null)}
            className="h-10 rounded-xl bg-[#0c6b53] hover:bg-[#095542] text-white px-5 text-sm font-semibold shadow-xs whitespace-nowrap shrink-0"
          >
            <Plus className="mr-1.5 h-4 w-4" />
            Add task
          </Button>
        </div>
      </div>

      {/* Filter Toolbar */}
      <div className="flex flex-col gap-3 md:flex-row md:items-center">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <Input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search tasks..."
            className="h-10 rounded-xl border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 pl-10 text-sm shadow-[0_1px_2px_rgba(15,23,42,0.02)]"
          />
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3 md:flex md:items-center">
          <Select
            value={visibilityFilter}
            onValueChange={(v) => setVisibilityFilter(v as TaskVisibilityFilter)}
          >
            <SelectTrigger className="h-10 w-full md:w-[165px] rounded-xl border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 text-sm">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="open">Open tasks</SelectItem>
              <SelectItem value="all">All tasks</SelectItem>
              <SelectItem value="completed">Completed tasks</SelectItem>
              <SelectItem value="overdue">Overdue tasks</SelectItem>
            </SelectContent>
          </Select>

          <Select value={workerFilter} onValueChange={setWorkerFilter}>
            <SelectTrigger className="h-10 w-full md:w-[165px] rounded-xl border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 text-sm">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All workers</SelectItem>
              <SelectItem value="unassigned">Unassigned</SelectItem>
              {workers.map((worker) => (
                <SelectItem key={worker.id} value={worker.id}>
                  {formatShortPersonName(worker.name) || worker.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select value={groupBy} onValueChange={(v) => setGroupBy(v as TaskGroupBy)}>
            <SelectTrigger className="h-10 w-full md:w-[180px] rounded-xl border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 text-sm">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="phase">Group by: Phase</SelectItem>
              <SelectItem value="assignee">Group by: Assignee</SelectItem>
              <SelectItem value="status">Group by: Status</SelectItem>
              <SelectItem value="none">Group by: None</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Grouped Tasks Table Card */}
      <div className="overflow-hidden rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] border-collapse text-left">
            <thead>
              <tr className="border-b border-slate-200/80 dark:border-slate-800 bg-[#eef5f2] dark:bg-slate-800/70">
                <th className="py-3 pl-5 pr-3 text-xs font-semibold text-slate-600 dark:text-slate-300 w-[34%]">
                  Task
                </th>
                <th className="py-3 px-3 text-xs font-semibold text-slate-600 dark:text-slate-300 w-[13%]">
                  Assigned to
                </th>
                <th className="py-3 px-3 text-xs font-semibold text-slate-600 dark:text-slate-300 w-[14%]">
                  Due date
                </th>
                <th className="py-3 px-3 text-xs font-semibold text-slate-600 dark:text-slate-300 w-[10%]">
                  Priority
                </th>
                <th className="py-3 px-3 text-xs font-semibold text-slate-600 dark:text-slate-300 w-[15%]">
                  Schedule
                </th>
                <th className="py-3 px-3 text-xs font-semibold text-slate-600 dark:text-slate-300 w-[12%]">
                  Status
                </th>
                <th className="py-3 pr-4 w-8" aria-label="Open task" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {groups.length === 0 || (groupBy === 'none' && filteredTasks.length === 0) ? (
                <tr>
                  <td colSpan={7} className="px-6 py-12 text-center">
                    <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                      {workTasks.length === 0
                        ? 'No tasks added to this project yet'
                        : 'No tasks match your current filters'}
                    </p>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      {workTasks.length === 0
                        ? 'Create a phase or add your first task to start organizing assignments.'
                        : 'Try switching to All tasks or clearing your search and worker filters.'}
                    </p>
                    {workTasks.length === 0 && (
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => onAddTask(null)}
                        className="mt-3 rounded-lg bg-[#0c6b53] hover:bg-[#095542] text-white"
                      >
                        <Plus className="mr-1.5 h-3.5 w-3.5" />
                        Add first task
                      </Button>
                    )}
                  </td>
                </tr>
              ) : (
                groups.map((group) => {
                  const isCollapsed = Boolean(collapsedGroups[group.id]);
                  return (
                    <React.Fragment key={group.id}>
                      {group.label && (
                        <tr className="bg-[#f7faf8] dark:bg-slate-800/40">
                          <td colSpan={7} className="px-4 py-2.5">
                            <div className="flex items-center justify-between gap-3">
                              <button
                                type="button"
                                onClick={() => toggleGroupCollapsed(group.id)}
                                className="inline-flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-slate-100 hover:text-[#0c6b53] dark:hover:text-emerald-300 transition-colors"
                              >
                                {isCollapsed ? (
                                  <ChevronRight className="h-4 w-4 text-slate-500" />
                                ) : (
                                  <ChevronDown className="h-4 w-4 text-slate-500" />
                                )}
                                <span>{group.label}</span>
                              </button>
                              <span className="text-xs font-medium tabular-nums text-slate-500 dark:text-slate-400">
                                {group.completedInGroup} of {group.totalInGroup} completed
                              </span>
                            </div>
                          </td>
                        </tr>
                      )}

                      {!isCollapsed && group.tasks.length === 0 && group.phaseId && (
                        <tr>
                          <td colSpan={7} className="px-5 py-3 text-xs text-slate-400 dark:text-slate-500">
                            <div className="flex items-center justify-between gap-2">
                              <span>
                                {group.totalInGroup > 0
                                  ? 'All tasks in this phase are completed.'
                                  : 'No tasks in this phase yet.'}
                              </span>
                              <button
                                type="button"
                                onClick={() => onAddTask(group.phaseId)}
                                className="font-medium text-[#0c6b53] dark:text-emerald-400 hover:underline"
                              >
                                + Add task
                              </button>
                            </div>
                          </td>
                        </tr>
                      )}

                      {!isCollapsed &&
                        group.tasks.map((task) => {
                          const isDone = task.status === 'done';
                          const isBusy = togglingTaskId === task.id;
                          const assignee = task.workerId
                            ? workerShortNameById.get(task.workerId) || 'Assigned'
                            : null;
                          const due = toValidDate(task.dueDate);
                          const isDueToday = Boolean(due && !isDone && isSameDay(due, today));
                          const isOverdue = Boolean(due && !isDone && isBefore(startOfDay(due), today));
                          const priority = getPriorityInfo(task);
                          const scheduleInfo = formatScheduleCell(task);
                          const statusPill = getStatusPillInfo(task.status);

                          let dueText = '—';
                          if (due) {
                            const dateStr = format(due, 'MMM d');
                            if (isDueToday) dueText = `${dateStr} · Today`;
                            else if (isOverdue) dueText = `${dateStr} · Overdue`;
                            else dueText = dateStr;
                          }

                          return (
                            <tr
                              key={task.id}
                              className="group transition-colors hover:bg-emerald-50/35 dark:hover:bg-emerald-950/20"
                            >
                              {/* Task checkbox + title */}
                              <td className="py-3.5 pl-5 pr-3">
                                <div className="flex items-center gap-3 min-w-0">
                                  <button
                                    type="button"
                                    role="checkbox"
                                    aria-checked={isDone}
                                    aria-label={isDone ? `Reopen "${task.title}"` : `Complete "${task.title}"`}
                                    disabled={isBusy}
                                    onClick={() => onToggleTaskComplete(task)}
                                    className={cn(
                                      'flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded-[5px] border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 disabled:opacity-60',
                                      isDone
                                        ? 'border-[#0c6b53] bg-[#0c6b53] text-white'
                                        : 'border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-transparent hover:border-[#0c6b53] hover:text-[#0c6b53]/50',
                                    )}
                                  >
                                    {isBusy ? (
                                      <LoaderCircle className="h-3 w-3 animate-spin text-[#0c6b53]" />
                                    ) : (
                                      <Check className="h-3 w-3 stroke-[2.75]" />
                                    )}
                                  </button>
                                  <Link
                                    href={`/event-manager?eventId=${task.id}`}
                                    className={cn(
                                      'truncate text-sm font-medium transition-colors group-hover:text-[#0c6b53] dark:group-hover:text-emerald-300',
                                      isDone
                                        ? 'text-slate-400 line-through dark:text-slate-500'
                                        : 'text-slate-900 dark:text-slate-100',
                                    )}
                                  >
                                    {task.title}
                                  </Link>
                                </div>
                              </td>

                              {/* Assigned to */}
                              <td className="py-3.5 px-3 text-sm whitespace-nowrap">
                                <span
                                  className={
                                    assignee
                                      ? 'text-slate-700 dark:text-slate-200'
                                      : 'text-slate-400 dark:text-slate-500'
                                  }
                                >
                                  {assignee || 'Unassigned'}
                                </span>
                              </td>

                              {/* Due date */}
                              <td className="py-3.5 px-3 text-sm tabular-nums whitespace-nowrap">
                                <span
                                  className={cn(
                                    isDueToday || isOverdue
                                      ? 'font-medium text-[#b4432f] dark:text-rose-400'
                                      : due
                                        ? 'text-slate-700 dark:text-slate-200'
                                        : 'text-slate-400 dark:text-slate-500',
                                  )}
                                >
                                  {dueText}
                                </span>
                              </td>

                              {/* Priority */}
                              <td className="py-3.5 px-3 text-sm whitespace-nowrap">
                                <span className={priority.className}>{priority.label}</span>
                              </td>

                              {/* Schedule */}
                              <td className="py-3.5 px-3 text-sm tabular-nums whitespace-nowrap">
                                <span
                                  className={
                                    scheduleInfo.isScheduled
                                      ? 'text-slate-700 dark:text-slate-200'
                                      : 'text-slate-400 dark:text-slate-500'
                                  }
                                >
                                  {scheduleInfo.text}
                                </span>
                              </td>

                              {/* Status */}
                              <td className="py-3.5 px-3 whitespace-nowrap">
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  title="Click to update task status"
                                  onClick={() => onChangeTaskStatus(task, statusPill.nextStatus)}
                                  className={cn(
                                    'inline-flex min-w-[96px] items-center justify-center rounded-full px-3 py-1 text-xs font-semibold transition-colors disabled:opacity-60',
                                    statusPill.className,
                                  )}
                                >
                                  {statusPill.label}
                                </button>
                              </td>

                              {/* Chevron */}
                              <td className="py-3.5 pr-4 text-right">
                                <Link
                                  href={`/event-manager?eventId=${task.id}`}
                                  aria-label={`Open ${task.title}`}
                                  className="inline-flex items-center justify-center text-slate-400 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-[#0c6b53] dark:group-hover:text-emerald-300"
                                >
                                  <ChevronRight className="h-4 w-4" />
                                </Link>
                              </td>
                            </tr>
                          );
                        })}
                    </React.Fragment>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Clean Summary Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 dark:border-slate-800 px-5 py-3 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
          <span>
            {openCount} open {openCount === 1 ? 'task' : 'tasks'} · {completedCount} completed · {workTasks.length} total
          </span>
          <span>{footerCaption}</span>
        </div>
      </div>

      {/* Add Phase Modal */}
      <Dialog open={isAddPhaseOpen} onOpenChange={setIsAddPhaseOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Add phase</DialogTitle>
            <DialogDescription>
              Group tasks into logical project stages (for example, Equipment and materials or Crew readiness).
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleAddPhase} className="space-y-4 py-1">
            <div className="space-y-1.5">
              <Label htmlFor="project-phase-name">Phase name</Label>
              <Input
                id="project-phase-name"
                value={newPhaseName}
                onChange={(e) => setNewPhaseName(e.target.value)}
                placeholder="e.g., Equipment and materials"
                autoFocus
                required
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="ghost"
                onClick={() => setIsAddPhaseOpen(false)}
                disabled={isSavingPhase}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={isSavingPhase}
                className="bg-[#0c6b53] hover:bg-[#095542] text-white"
              >
                {isSavingPhase ? (
                  <LoaderCircle className="mr-2 h-4 w-4 animate-spin" />
                ) : (
                  <Plus className="mr-1.5 h-4 w-4" />
                )}
                Add phase
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
