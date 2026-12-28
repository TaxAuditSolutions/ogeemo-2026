'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  addDays,
  addMonths,
  addWeeks,
  endOfMonth,
  endOfWeek,
  format,
  isBefore,
  isSameDay,
  isSameMonth,
  startOfDay,
  startOfMonth,
  startOfWeek,
  subDays,
  subMonths,
  subWeeks,
} from 'date-fns';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  GripVertical,
  Info,
  LoaderCircle,
  Plus,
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
import { useAuth } from '@/context/auth-context';
import { useToast } from '@/hooks/use-toast';
import { addTask, updateTask, type Project } from '@/services/project-service';
import type { Event as TaskEvent } from '@/types/calendar-types';
import type { Worker } from '@/services/payroll-service';
import type { ProjectDetailTabId } from '@/components/projects/project-detail-tabs';
import { cn } from '@/lib/utils';

type ScheduleViewMode = 'day' | 'week' | 'month';

const HOURS = [8, 9, 10, 11, 12, 13, 14, 15, 16]; // 8 AM to 4 PM rows (covers 8 AM–5 PM)
const HOUR_ROW_HEIGHT = 56; // px per hour slot

interface ProjectScheduleTabProps {
  project: Project;
  workTasks: TaskEvent[];
  workers: Worker[];
  onNavigateTab: (tab: ProjectDetailTabId) => void;
  onRefresh: () => Promise<void> | void;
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

function formatHourAxis(hour24: number): string {
  if (hour24 === 12) return '12 PM';
  if (hour24 > 12) return `${hour24 - 12} PM`;
  return `${hour24} AM`;
}

function formatEventTimeRange(start: Date, end: Date): string {
  const sameMeridiem = (start.getHours() < 12) === (end.getHours() < 12);
  const startFmt = start.getMinutes() === 0 ? 'h' : 'h:mm';
  const endFmt = end.getMinutes() === 0 ? 'h a' : 'h:mm a';
  if (sameMeridiem) {
    return `${format(start, startFmt)} – ${format(end, endFmt)}`;
  }
  const startWithMeridiem = start.getMinutes() === 0 ? 'h a' : 'h:mm a';
  return `${format(start, startWithMeridiem)} – ${format(end, endFmt)}`;
}

function formatWeekRangeHeading(weekStart: Date): string {
  const weekEnd = addDays(weekStart, 6);
  if (isSameMonth(weekStart, weekEnd)) {
    return `${format(weekStart, 'MMM d')}–${format(weekEnd, 'd, yyyy')}`;
  }
  if (weekStart.getFullYear() === weekEnd.getFullYear()) {
    return `${format(weekStart, 'MMM d')} – ${format(weekEnd, 'MMM d, yyyy')}`;
  }
  return `${format(weekStart, 'MMM d, yyyy')} – ${format(weekEnd, 'MMM d, yyyy')}`;
}

export function ProjectScheduleTab({
  project,
  workTasks,
  workers,
  onNavigateTab,
  onRefresh,
}: ProjectScheduleTabProps) {
  const { user } = useAuth();
  const { toast } = useToast();
  const today = useMemo(() => startOfDay(new Date()), []);

  const workerShortNameById = useMemo(
    () => new Map(workers.map((w) => [w.id, formatShortPersonName(w.name) || w.name])),
    [workers],
  );

  // Split tasks into scheduled vs unscheduled (open)
  const { scheduledTasks, unscheduledTasks } = useMemo(() => {
    const scheduled: Array<{ task: TaskEvent; start: Date; end: Date }> = [];
    const unscheduled: TaskEvent[] = [];

    for (const task of workTasks) {
      const start = toValidDate(task.start);
      if (start) {
        const rawEnd = toValidDate(task.end);
        const end =
          rawEnd && rawEnd.getTime() > start.getTime()
            ? rawEnd
            : new Date(start.getTime() + 2 * 60 * 60 * 1000);
        scheduled.push({ task, start, end });
      } else if (task.status !== 'done') {
        unscheduled.push(task);
      }
    }

    unscheduled.sort((a, b) => {
      const aDue = toValidDate(a.dueDate);
      const bDue = toValidDate(b.dueDate);
      if (aDue && bDue) return aDue.getTime() - bDue.getTime();
      if (aDue) return -1;
      if (bDue) return 1;
      return a.title.localeCompare(b.title);
    });

    return { scheduledTasks: scheduled, unscheduledTasks: unscheduled };
  }, [workTasks]);

  // Default anchor: today's week, unless no tasks fall in today's week and project has scheduled work
  const initialDate = useMemo(() => {
    const todayWeekStart = startOfWeek(today, { weekStartsOn: 1 });
    const todayWeekEnd = addDays(todayWeekStart, 6);
    const hasInCurrentWeek = scheduledTasks.some(
      ({ start }) => start >= todayWeekStart && start <= addDays(todayWeekEnd, 1),
    );
    if (hasInCurrentWeek || scheduledTasks.length === 0) return today;
    const sorted = [...scheduledTasks].sort((a, b) => a.start.getTime() - b.start.getTime());
    const upcoming = sorted.find(({ start }) => !isBefore(startOfDay(start), today));
    return upcoming ? startOfDay(upcoming.start) : startOfDay(sorted[0].start);
  }, [today, scheduledTasks]);

  const [viewMode, setViewMode] = useState<ScheduleViewMode>('week');
  const [anchorDate, setAnchorDate] = useState<Date>(initialDate);
  const [isUnscheduledOpen, setIsUnscheduledOpen] = useState(true);
  const [draggedTaskId, setDraggedTaskId] = useState<string | null>(null);
  const [hoverDropKey, setHoverDropKey] = useState<string | null>(null);
  const [isDropping, setIsDropping] = useState(false);

  // Schedule Work Dialog state
  const [isScheduleDialogOpen, setIsScheduleDialogOpen] = useState(false);
  const [selectedTaskId, setSelectedTaskId] = useState<string>('new');
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [newTaskWorkerId, setNewTaskWorkerId] = useState<string>(project.projectManagerId || 'none');
  const [dialogDate, setDialogDate] = useState(format(today, 'yyyy-MM-dd'));
  const [dialogTime, setDialogTime] = useState('09:00');
  const [dialogDurationHours, setDialogDurationHours] = useState('2');
  const [isSavingSchedule, setIsSavingSchedule] = useState(false);

  useEffect(() => {
    setAnchorDate(initialDate);
  }, [project.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const weekStart = useMemo(() => startOfWeek(anchorDate, { weekStartsOn: 1 }), [anchorDate]);
  const weekDays = useMemo(
    () => Array.from({ length: 7 }, (_, i) => addDays(weekStart, i)),
    [weekStart],
  );

  const monthDays = useMemo(() => {
    const start = startOfWeek(startOfMonth(anchorDate), { weekStartsOn: 1 });
    const end = endOfWeek(endOfMonth(anchorDate), { weekStartsOn: 1 });
    const days: Date[] = [];
    let cursor = start;
    while (cursor <= end) {
      days.push(cursor);
      cursor = addDays(cursor, 1);
    }
    return days;
  }, [anchorDate]);

  const headerRangeLabel = useMemo(() => {
    if (viewMode === 'day') return format(anchorDate, 'MMM d, yyyy');
    if (viewMode === 'month') return format(anchorDate, 'MMMM yyyy');
    return formatWeekRangeHeading(weekStart);
  }, [viewMode, anchorDate, weekStart]);

  const handleNavigatePrev = () => {
    setAnchorDate((d) =>
      viewMode === 'day' ? subDays(d, 1) : viewMode === 'month' ? subMonths(d, 1) : subWeeks(d, 1),
    );
  };

  const handleNavigateNext = () => {
    setAnchorDate((d) =>
      viewMode === 'day' ? addDays(d, 1) : viewMode === 'month' ? addMonths(d, 1) : addWeeks(d, 1),
    );
  };

  const openScheduleModal = (opts?: { taskId?: string; date?: Date; hour?: number }) => {
    const targetDate = opts?.date || anchorDate;
    const targetHour = opts?.hour ?? 9;
    const defaultTask = opts?.taskId || unscheduledTasks[0]?.id || 'new';
    setSelectedTaskId(defaultTask);
    setNewTaskTitle('');
    setNewTaskWorkerId(project.projectManagerId || 'none');
    setDialogDate(format(targetDate, 'yyyy-MM-dd'));
    setDialogTime(`${String(targetHour).padStart(2, '0')}:00`);
    setDialogDurationHours('2');
    setIsScheduleDialogOpen(true);
  };

  const handleDropTaskOnSlot = async (taskId: string, day: Date, hour24: number) => {
    const task = workTasks.find((t) => t.id === taskId);
    if (!task || isDropping) return;

    const start = new Date(day.getFullYear(), day.getMonth(), day.getDate(), hour24, 0, 0);
    const end = new Date(start.getTime() + 2 * 60 * 60 * 1000);

    setIsDropping(true);
    setHoverDropKey(null);
    setDraggedTaskId(null);
    try {
      await updateTask(task.id, {
        start,
        end,
        isScheduled: true,
      });
      toast({
        title: 'Task scheduled',
        description: `"${task.title}" scheduled for ${format(start, 'MMM d')} at ${format(start, 'h:mm a')}.`,
      });
      await onRefresh();
    } catch (error: any) {
      toast({
        variant: 'destructive',
        title: 'Could not schedule task',
        description: error?.message || 'Please try again.',
      });
    } finally {
      setIsDropping(false);
    }
  };

  const handleScheduleDialogSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const [y, m, d] = dialogDate.split('-').map(Number);
    const [hh, mm] = dialogTime.split(':').map(Number);
    if (!y || !m || !d) {
      toast({ variant: 'destructive', title: 'Select a valid date' });
      return;
    }

    const start = new Date(y, m - 1, d, Number.isFinite(hh) ? hh : 9, Number.isFinite(mm) ? mm : 0, 0);
    const durationHrs = Math.max(0.5, Number(dialogDurationHours) || 2);
    const end = new Date(start.getTime() + durationHrs * 60 * 60 * 1000);

    setIsSavingSchedule(true);
    try {
      if (selectedTaskId === 'new') {
        const cleanTitle = newTaskTitle.trim();
        if (!cleanTitle) {
          toast({ variant: 'destructive', title: 'Enter a task title' });
          setIsSavingSchedule(false);
          return;
        }
        if (!user?.uid) {
          toast({ variant: 'destructive', title: 'Please sign in to schedule work' });
          setIsSavingSchedule(false);
          return;
        }
        await addTask({
          title: cleanTitle,
          status: 'todo',
          position: workTasks.length,
          projectId: project.id,
          contactId: project.contactId || project.clientId || null,
          workerId: newTaskWorkerId === 'none' ? null : newTaskWorkerId,
          userId: user.uid,
          start,
          end,
          dueDate: start,
          isScheduled: true,
          isTodoItem: true,
          activityType: 'task',
        });
        toast({
          title: 'Work scheduled',
          description: `"${cleanTitle}" added for ${format(start, 'MMM d')} at ${format(start, 'h:mm a')}.`,
        });
      } else {
        const existing = workTasks.find((t) => t.id === selectedTaskId);
        await updateTask(selectedTaskId, {
          start,
          end,
          isScheduled: true,
        });
        toast({
          title: 'Task scheduled',
          description: `"${existing?.title || 'Task'}" scheduled for ${format(start, 'MMM d')} at ${format(start, 'h:mm a')}.`,
        });
      }

      setAnchorDate(startOfDay(start));
      await onRefresh();
      setIsScheduleDialogOpen(false);
    } catch (error: any) {
      toast({
        variant: 'destructive',
        title: 'Could not schedule work',
        description: error?.message || 'Please try again.',
      });
    } finally {
      setIsSavingSchedule(false);
    }
  };

  const renderTimeGrid = (daysToRender: Date[]) => {
    const startHour = HOURS[0];
    const totalHours = HOURS.length;
    const totalGridHeight = totalHours * HOUR_ROW_HEIGHT;

    return (
      <div className="overflow-x-auto">
        <div className={cn('min-w-[640px]', daysToRender.length === 1 && 'min-w-[360px]')}>
          {/* Day Column Headers */}
          <div
            className="grid border-b border-slate-200/80 dark:border-slate-800"
            style={{
              gridTemplateColumns: `64px repeat(${daysToRender.length}, minmax(0, 1fr))`,
            }}
          >
            <div className="h-16 border-r border-slate-100 dark:border-slate-800/80" />
            {daysToRender.map((day) => {
              const isTodayCol = isSameDay(day, today);
              return (
                <div
                  key={day.toISOString()}
                  className="flex h-16 flex-col items-center justify-center border-r border-slate-100 dark:border-slate-800/80 last:border-r-0"
                >
                  <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    {format(day, 'EEE')}
                  </span>
                  <span
                    className={cn(
                      'mt-1 flex h-7 w-7 items-center justify-center rounded-full text-sm font-bold tabular-nums',
                      isTodayCol
                        ? 'bg-[#0c6b53] text-white'
                        : 'text-slate-900 dark:text-slate-100',
                    )}
                  >
                    {format(day, 'd')}
                  </span>
                </div>
              );
            })}
          </div>

          {/* Time Grid Body */}
          <div
            className="grid"
            style={{
              gridTemplateColumns: `64px repeat(${daysToRender.length}, minmax(0, 1fr))`,
            }}
          >
            {/* Left Hour Axis */}
            <div
              className="relative border-r border-slate-100 dark:border-slate-800/80"
              style={{ height: totalGridHeight }}
            >
              {HOURS.map((hour, idx) => (
                <div
                  key={hour}
                  style={{ height: HOUR_ROW_HEIGHT }}
                  className={cn(
                    'flex items-start justify-end pr-2.5 pt-1 text-[11px] font-medium tabular-nums text-slate-400 dark:text-slate-500',
                    idx > 0 && 'border-t border-transparent',
                  )}
                >
                  {formatHourAxis(hour)}
                </div>
              ))}
            </div>

            {/* Day Columns */}
            {daysToRender.map((day) => {
              const dayEvents = scheduledTasks.filter(({ start }) => isSameDay(start, day));

              return (
                <div
                  key={day.toISOString()}
                  className="relative border-r border-slate-100 dark:border-slate-800/80 last:border-r-0"
                  style={{ height: totalGridHeight }}
                >
                  {/* Hour Drop Cells */}
                  {HOURS.map((hour) => {
                    const dropKey = `${format(day, 'yyyy-MM-dd')}-${hour}`;
                    const isHovered = hoverDropKey === dropKey;
                    return (
                      <div
                        key={hour}
                        style={{ height: HOUR_ROW_HEIGHT }}
                        onClick={() => openScheduleModal({ date: day, hour })}
                        onDragOver={(e) => {
                          e.preventDefault();
                          e.dataTransfer.dropEffect = 'move';
                          if (hoverDropKey !== dropKey) setHoverDropKey(dropKey);
                        }}
                        onDragLeave={() => {
                          if (hoverDropKey === dropKey) setHoverDropKey(null);
                        }}
                        onDrop={(e) => {
                          e.preventDefault();
                          const droppedId = e.dataTransfer.getData('text/plain') || draggedTaskId;
                          if (droppedId) {
                            void handleDropTaskOnSlot(droppedId, day, hour);
                          }
                        }}
                        className={cn(
                          'border-b border-slate-100 dark:border-slate-800/75 last:border-b-0 transition-colors cursor-pointer hover:bg-slate-50/70 dark:hover:bg-slate-800/30',
                          isHovered && 'bg-emerald-50/80 ring-1 ring-inset ring-[#0c6b53]/40 dark:bg-emerald-950/40',
                        )}
                      />
                    );
                  })}

                  {/* Positioned Scheduled Event Blocks */}
                  {dayEvents.map(({ task, start, end }) => {
                    const startFloat = start.getHours() + start.getMinutes() / 60;
                    const endFloat = end.getHours() + end.getMinutes() / 60;
                    const clampedStart = Math.max(startHour, Math.min(startHour + totalHours - 0.75, startFloat));
                    const rawSpan = Math.max(1, endFloat - startFloat);
                    const clampedSpan = Math.min(startHour + totalHours - clampedStart, rawSpan);

                    const topPx = (clampedStart - startHour) * HOUR_ROW_HEIGHT + 2;
                    const heightPx = Math.max(48, clampedSpan * HOUR_ROW_HEIGHT - 4);
                    const isDone = task.status === 'done';
                    const assignee = task.workerId
                      ? workerShortNameById.get(task.workerId) || null
                      : null;

                    return (
                      <Link
                        key={task.id}
                        href={`/event-manager?eventId=${task.id}`}
                        onClick={(e) => e.stopPropagation()}
                        style={{ top: topPx, height: heightPx }}
                        className={cn(
                          'absolute inset-x-1 z-10 flex flex-col overflow-hidden rounded-lg border px-2 py-1.5 text-left transition-shadow hover:shadow-sm',
                          isDone
                            ? 'border-[#d8dfdd] bg-[#ebefee] border-l-[3px] border-l-slate-400 dark:border-slate-700 dark:bg-slate-800/90 dark:border-l-slate-500'
                            : 'border-[#cde4d9] bg-[#e2f1ea] border-l-[3px] border-l-[#0c6b53] dark:border-emerald-900 dark:bg-emerald-950/60 dark:border-l-emerald-400',
                        )}
                      >
                        <span
                          className={cn(
                            'truncate text-[11px] font-medium tabular-nums',
                            isDone
                              ? 'text-slate-500 dark:text-slate-400'
                              : 'text-[#0c6b53] dark:text-emerald-300',
                          )}
                        >
                          {formatEventTimeRange(start, end)}
                        </span>
                        <span className="mt-0.5 line-clamp-2 text-xs font-bold leading-snug text-slate-900 dark:text-slate-100">
                          {task.title}
                        </span>
                        <span className="mt-auto truncate text-[11px] text-slate-600 dark:text-slate-400">
                          {isDone ? 'Completed' : assignee || 'Unassigned'}
                        </span>
                      </Link>
                    );
                  })}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-4">
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <h2 className="text-xl sm:text-[22px] font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Schedule
          </h2>
          <Popover>
            <PopoverTrigger asChild>
              <button
                type="button"
                aria-label="About Project Schedule"
                className="inline-flex h-6 w-6 items-center justify-center rounded-full text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800 dark:hover:text-slate-200"
              >
                <Info className="h-4 w-4" />
              </button>
            </PopoverTrigger>
            <PopoverContent align="start" className="w-72 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
              Project-focused schedule view. Drag unscheduled project tasks onto a time slot or click any slot to schedule work for this project.
            </PopoverContent>
          </Popover>
        </div>

        <Button
          type="button"
          onClick={() => openScheduleModal()}
          className="h-10 rounded-xl bg-[#0c6b53] hover:bg-[#095542] text-white px-5 text-sm font-semibold shadow-xs whitespace-nowrap shrink-0"
        >
          <Plus className="mr-1.5 h-4 w-4" />
          Schedule work
        </Button>
      </div>

      {/* Main Two-Column Schedule Workspace */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 items-start">
        {/* Left (~3/4): Schedule Grid Card */}
        <section
          aria-label="Project schedule calendar"
          className="overflow-hidden rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.03)] lg:col-span-9"
        >
          {/* Calendar Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/80 dark:border-slate-800 px-4 py-3 sm:px-5">
            <div className="flex flex-wrap items-center gap-2.5">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setAnchorDate(today)}
                className="h-9 rounded-lg border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 text-xs sm:text-sm font-semibold text-[#0c6b53] dark:text-emerald-300 hover:bg-emerald-50/70"
              >
                Today
              </Button>

              <div className="inline-flex items-center overflow-hidden rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900">
                <button
                  type="button"
                  onClick={handleNavigatePrev}
                  aria-label="Previous period"
                  className="flex h-9 w-8 items-center justify-center text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <div className="h-5 w-px bg-slate-200 dark:bg-slate-700" aria-hidden="true" />
                <button
                  type="button"
                  onClick={handleNavigateNext}
                  aria-label="Next period"
                  className="flex h-9 w-8 items-center justify-center text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>

              <h3 className="ml-1 text-base sm:text-lg font-bold tracking-tight tabular-nums text-slate-900 dark:text-slate-100">
                {headerRangeLabel}
              </h3>
            </div>

            {/* Day / Week / Month Switcher */}
            <div className="inline-flex items-center rounded-xl border border-slate-200/80 dark:border-slate-700 bg-[#f4f7f6] dark:bg-slate-800/80 p-0.5">
              {(['day', 'week', 'month'] as const).map((mode) => {
                const active = viewMode === mode;
                return (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setViewMode(mode)}
                    className={cn(
                      'rounded-lg px-3.5 py-1.5 text-xs sm:text-sm transition-colors capitalize whitespace-nowrap',
                      active
                        ? 'bg-[#e3f0ea] font-semibold text-[#0c6b53] dark:bg-emerald-950/70 dark:text-emerald-300'
                        : 'font-medium text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100',
                    )}
                  >
                    {mode}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Grid Body */}
          {viewMode === 'week' && renderTimeGrid(weekDays)}
          {viewMode === 'day' && renderTimeGrid([anchorDate])}
          {viewMode === 'month' && (
            <div className="p-3 sm:p-4">
              <div className="grid grid-cols-7 border-b border-slate-200/80 dark:border-slate-800 pb-2 text-center text-xs font-semibold text-slate-500 dark:text-slate-400">
                {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((dayName) => (
                  <div key={dayName}>{dayName}</div>
                ))}
              </div>
              <div className="grid grid-cols-7 divide-x divide-y divide-slate-100 dark:divide-slate-800/80 border-b border-r border-slate-100 dark:border-slate-800/80">
                {monthDays.map((day) => {
                  const inMonth = isSameMonth(day, anchorDate);
                  const isTodayCell = isSameDay(day, today);
                  const dayKey = format(day, 'yyyy-MM-dd');
                  const dayItems = scheduledTasks.filter(({ start }) => isSameDay(start, day));
                  const isHovered = hoverDropKey === dayKey;

                  return (
                    <div
                      key={dayKey}
                      onClick={() => openScheduleModal({ date: day, hour: 9 })}
                      onDragOver={(e) => {
                        e.preventDefault();
                        if (hoverDropKey !== dayKey) setHoverDropKey(dayKey);
                      }}
                      onDragLeave={() => {
                        if (hoverDropKey === dayKey) setHoverDropKey(null);
                      }}
                      onDrop={(e) => {
                        e.preventDefault();
                        const droppedId = e.dataTransfer.getData('text/plain') || draggedTaskId;
                        if (droppedId) {
                          void handleDropTaskOnSlot(droppedId, day, 9);
                        }
                      }}
                      className={cn(
                        'min-h-[92px] p-1.5 transition-colors cursor-pointer hover:bg-slate-50/70 dark:hover:bg-slate-800/30',
                        !inMonth && 'bg-slate-50/50 text-slate-400 dark:bg-slate-950/30',
                        isHovered && 'bg-emerald-50/80 ring-1 ring-inset ring-[#0c6b53]/40',
                      )}
                    >
                      <div className="flex justify-end">
                        <span
                          className={cn(
                            'flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold tabular-nums',
                            isTodayCell
                              ? 'bg-[#0c6b53] text-white'
                              : inMonth
                                ? 'text-slate-700 dark:text-slate-200'
                                : 'text-slate-400 dark:text-slate-600',
                          )}
                        >
                          {format(day, 'd')}
                        </span>
                      </div>
                      <div className="mt-1 space-y-1">
                        {dayItems.slice(0, 3).map(({ task, start }) => (
                          <Link
                            key={task.id}
                            href={`/event-manager?eventId=${task.id}`}
                            onClick={(e) => e.stopPropagation()}
                            className={cn(
                              'block truncate rounded px-1.5 py-0.5 text-[11px] font-medium',
                              task.status === 'done'
                                ? 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
                                : 'bg-[#e2f1ea] text-[#0c6b53] dark:bg-emerald-950/60 dark:text-emerald-300',
                            )}
                          >
                            {format(start, 'h a')} {task.title}
                          </Link>
                        ))}
                        {dayItems.length > 3 && (
                          <span className="block px-1 text-[10px] font-medium text-slate-400">
                            +{dayItems.length - 3} more
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </section>

        {/* Right (~1/4): Unscheduled Tasks Sidebar */}
        <aside
          aria-label="Unscheduled tasks"
          className="rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)] lg:col-span-3"
        >
          <button
            type="button"
            onClick={() => setIsUnscheduledOpen((prev) => !prev)}
            className="flex w-full items-center justify-between gap-2 text-left"
          >
            <div>
              <h3 className="text-base font-bold tracking-tight text-slate-900 dark:text-slate-100">
                Unscheduled tasks
              </h3>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                {unscheduledTasks.length} {unscheduledTasks.length === 1 ? 'task' : 'tasks'} · Drag onto calendar
              </p>
            </div>
            <ChevronDown
              className={cn(
                'h-4 w-4 shrink-0 text-slate-400 transition-transform duration-150',
                !isUnscheduledOpen && '-rotate-90',
              )}
            />
          </button>

          {isUnscheduledOpen && (
            <div className="mt-4 space-y-2.5">
              {unscheduledTasks.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-800 px-3.5 py-6 text-center">
                  <p className="text-xs font-medium text-slate-600 dark:text-slate-300">
                    All open tasks are scheduled
                  </p>
                  <p className="mt-1 text-[11px] text-slate-400 dark:text-slate-500">
                    Click + Schedule work to add a new scheduled item.
                  </p>
                </div>
              ) : (
                unscheduledTasks.map((task) => {
                  const assignee = task.workerId
                    ? workerShortNameById.get(task.workerId) || 'Assigned'
                    : 'Unassigned';
                  const due = toValidDate(task.dueDate);
                  const isDueToday = Boolean(due && isSameDay(due, today));
                  const isOverdue = Boolean(due && isBefore(startOfDay(due), today));

                  const dueLabel = due
                    ? isDueToday
                      ? 'Due today'
                      : isOverdue
                        ? `Overdue · ${format(due, 'MMM d')}`
                        : format(due, 'MMM d')
                    : 'No due date';

                  return (
                    <div
                      key={task.id}
                      draggable
                      onDragStart={(e) => {
                        setDraggedTaskId(task.id);
                        e.dataTransfer.setData('text/plain', task.id);
                        e.dataTransfer.effectAllowed = 'move';
                      }}
                      onDragEnd={() => {
                        setDraggedTaskId(null);
                        setHoverDropKey(null);
                      }}
                      onClick={() => openScheduleModal({ taskId: task.id })}
                      className={cn(
                        'group flex cursor-grab items-start gap-2.5 rounded-xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 shadow-[0_1px_2px_rgba(15,23,42,0.02)] transition-all hover:border-[#0c6b53]/40 hover:bg-emerald-50/25 active:cursor-grabbing',
                        draggedTaskId === task.id && 'opacity-50',
                      )}
                    >
                      <GripVertical className="mt-0.5 h-4 w-4 shrink-0 text-slate-300 group-hover:text-slate-400 dark:text-slate-600" />
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium leading-snug text-slate-900 dark:text-slate-100 group-hover:text-[#0c6b53] dark:group-hover:text-emerald-300 transition-colors">
                          {task.title}
                        </p>
                        <p
                          className={cn(
                            'mt-1.5 text-xs tabular-nums',
                            isDueToday || isOverdue
                              ? 'font-medium text-[#b4432f] dark:text-rose-400'
                              : 'text-slate-500 dark:text-slate-400',
                          )}
                        >
                          {assignee} · {dueLabel}
                        </p>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}

          <div className="mt-4 border-t border-slate-100 dark:border-slate-800 pt-3.5">
            <button
              type="button"
              onClick={() => onNavigateTab('tasks')}
              className="flex w-full items-center justify-between text-xs sm:text-sm font-semibold text-[#0c6b53] dark:text-emerald-400 transition-opacity hover:opacity-80"
            >
              <span>View all project tasks</span>
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </aside>
      </div>

      {/* Schedule Work Modal */}
      <Dialog open={isScheduleDialogOpen} onOpenChange={setIsScheduleDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Schedule work</DialogTitle>
            <DialogDescription>
              Place an existing task on the project schedule or add a new scheduled item.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleScheduleDialogSubmit} className="space-y-4 py-1">
            <div className="space-y-1.5">
              <Label htmlFor="schedule-work-task">Task</Label>
              <Select value={selectedTaskId} onValueChange={setSelectedTaskId}>
                <SelectTrigger id="schedule-work-task">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="new">+ Create new scheduled task</SelectItem>
                  {unscheduledTasks.map((t) => (
                    <SelectItem key={t.id} value={t.id}>
                      {t.title}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {selectedTaskId === 'new' && (
              <>
                <div className="space-y-1.5">
                  <Label htmlFor="schedule-new-title">Task title</Label>
                  <Input
                    id="schedule-new-title"
                    value={newTaskTitle}
                    onChange={(e) => setNewTaskTitle(e.target.value)}
                    placeholder="e.g., Crew site walk-through"
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="schedule-new-worker">Assigned to</Label>
                  <Select value={newTaskWorkerId} onValueChange={setNewTaskWorkerId}>
                    <SelectTrigger id="schedule-new-worker">
                      <SelectValue placeholder="Unassigned" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">Unassigned</SelectItem>
                      {workers.map((worker) => (
                        <SelectItem key={worker.id} value={worker.id}>
                          {worker.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="space-y-1.5 sm:col-span-1">
                <Label htmlFor="schedule-date">Date</Label>
                <Input
                  id="schedule-date"
                  type="date"
                  value={dialogDate}
                  onChange={(e) => setDialogDate(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="schedule-time">Start time</Label>
                <Input
                  id="schedule-time"
                  type="time"
                  value={dialogTime}
                  onChange={(e) => setDialogTime(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="schedule-duration">Duration</Label>
                <Select value={dialogDurationHours} onValueChange={setDialogDurationHours}>
                  <SelectTrigger id="schedule-duration">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="1">1 hour</SelectItem>
                    <SelectItem value="2">2 hours</SelectItem>
                    <SelectItem value="3">3 hours</SelectItem>
                    <SelectItem value="4">4 hours</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <DialogFooter className="pt-2">
              <Button
                type="button"
                variant="ghost"
                onClick={() => setIsScheduleDialogOpen(false)}
                disabled={isSavingSchedule}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={isSavingSchedule}
                className="bg-[#0c6b53] hover:bg-[#095542] text-white"
              >
                {isSavingSchedule ? (
                  <LoaderCircle className="mr-2 h-4 w-4 animate-spin" />
                ) : (
                  <Plus className="mr-1.5 h-4 w-4" />
                )}
                Schedule work
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
