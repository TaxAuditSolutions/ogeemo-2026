'use client';

import React from 'react';
import { useDrag } from 'react-dnd';
import { format, isSameDay } from 'date-fns';
import {
  MoreVertical,
  Pencil,
  Trash2,
  CheckCircle,
  Briefcase,
  Clock,
  PlayCircle,
  Users,
  CalendarOff,
  Check,
} from 'lucide-react';
import { type Event } from '@/types/calendar-types';
import { cn } from '@/lib/utils';
import { isOverdue } from '@/lib/calendar-quick-entry';
import { Checkbox } from '@/components/ui/checkbox';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Button } from '../ui/button';
import Link from 'next/link';

// Define item type for react-dnd
export const ItemTypes = {
  EVENT: 'event',
};

/** Shortens a full name like "Jordan Lee" -> "J. Lee" for compact calendar cards. */
export function formatShortPersonName(name?: string | null): string | undefined {
  if (!name) return undefined;
  const trimmed = name.trim();
  if (!trimmed) return undefined;
  const parts = trimmed.split(/\s+/);
  if (parts.length === 1) return parts[0];
  return `${parts[0][0]}. ${parts.slice(1).join(' ')}`;
}

/** Formats a concise time span like "8:00–10:00" or "1:00–2:45". */
function formatTimeSpan(start?: Date, end?: Date): string | null {
  if (!start) return null;
  const s = new Date(start);
  if (Number.isNaN(s.getTime())) return null;
  const startStr = format(s, 'h:mm');
  if (!end) return format(s, 'h:mm a');
  const e = new Date(end);
  if (Number.isNaN(e.getTime())) return format(s, 'h:mm a');
  const endStr = format(e, 'h:mm');
  return `${startStr}–${endStr}`;
}

/** Formats a multi-day all-day range like "Dec 24–25" when start & end span multiple days. */
function formatAllDaySpan(start?: Date, end?: Date): string | null {
  if (!start || !end) return null;
  const s = new Date(start);
  const e = new Date(end);
  if (Number.isNaN(s.getTime()) || Number.isNaN(e.getTime())) return null;
  if (isSameDay(s, e)) return null;
  if (format(s, 'MMM yyyy') === format(e, 'MMM yyyy')) {
    return `${format(s, 'MMM d')}–${format(e, 'd')}`;
  }
  return `${format(s, 'MMM d')}–${format(e, 'MMM d')}`;
}

interface CalendarEventProps {
  event: Event;
  onEdit: (event: Event) => void;
  onDelete: (event: Event) => void;
  onToggleComplete: (event: Event) => void;
  onUnschedule?: (event: Event) => void;
  assigneeLabel?: string;
  customerLabel?: string;
  compact?: boolean;
}

export function CalendarEvent({
  event,
  onEdit,
  onDelete,
  onToggleComplete,
  onUnschedule,
  assigneeLabel,
  customerLabel,
  compact = false,
}: CalendarEventProps) {
  const isCompleted = event.status === 'done';
  const isAllDay = Boolean(
    event.isScheduled &&
      (!event.start ||
        !event.end ||
        new Date(event.end).getTime() - new Date(event.start).getTime() >=
          24 * 60 * 60 * 1000 - 60000)
  );

  const [{ isDragging }, drag] = useDrag(
    () => ({
      type: ItemTypes.EVENT,
      item: event,
      collect: (monitor) => ({
        isDragging: !!monitor.isDragging(),
      }),
    }),
    [event]
  );

  const overdue = isOverdue(event, new Date());
  const isAppointmentTone =
    event.activityType === 'appointment' ||
    event.activityType === 'note' ||
    (Boolean(event.contactId) && !event.workerId && !event.workOrderId);

  const timeRange = !isAllDay ? formatTimeSpan(event.start, event.end) : null;
  const allDaySpan = isAllDay ? formatAllDaySpan(event.start, event.end) : null;

  const metaParts: string[] = [];
  if (assigneeLabel) metaParts.push(assigneeLabel);
  if (customerLabel && customerLabel !== assigneeLabel) {
    metaParts.push(customerLabel);
  }
  const metaLine = metaParts.join(' · ');

  // Visual state classes: hairline border + calm semantic surface tint
  const surfaceClasses = isAllDay
    ? overdue
      ? 'bg-amber-50/95 border-amber-300 text-slate-900 dark:bg-amber-950/50 dark:border-amber-700 dark:text-amber-100'
      : isCompleted
        ? 'bg-slate-100/80 border-slate-200/90 text-slate-500 dark:bg-slate-800/60 dark:border-slate-700 dark:text-slate-400'
        : 'bg-slate-100/95 border-slate-200/90 text-slate-700 dark:bg-slate-800/80 dark:border-slate-700 dark:text-slate-200'
    : isCompleted
      ? 'bg-slate-100/90 border-slate-200 text-slate-600 dark:bg-slate-800/70 dark:border-slate-700 dark:text-slate-300'
      : overdue
        ? 'bg-amber-50/95 border-amber-300 text-slate-900 dark:bg-amber-950/50 dark:border-amber-700 dark:text-amber-100'
        : isAppointmentTone
          ? 'bg-sky-50/80 border-sky-200/90 text-slate-900 dark:bg-sky-950/40 dark:border-sky-800/80 dark:text-slate-100'
          : 'bg-emerald-50/85 border-emerald-200/90 text-slate-900 dark:bg-emerald-950/40 dark:border-emerald-800/80 dark:text-slate-100';

  const timeTextClasses = isCompleted
    ? 'text-slate-500 dark:text-slate-400'
    : overdue
      ? 'text-amber-800 dark:text-amber-300'
      : isAppointmentTone
        ? 'text-sky-700 dark:text-sky-300'
        : 'text-emerald-700 dark:text-emerald-300';

  const actionMenu = (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          onClick={(e) => e.stopPropagation()}
          className={cn(
            'h-5 w-5 shrink-0 text-slate-400 hover:text-slate-700 hover:bg-black/5 dark:hover:bg-white/10 transition-opacity',
            compact ? 'opacity-0 group-hover:opacity-100 focus:opacity-100' : 'opacity-70 group-hover:opacity-100'
          )}
        >
          <MoreVertical className="h-3.5 w-3.5" />
          <span className="sr-only">Event options</span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" onClick={(e) => e.stopPropagation()}>
        <DropdownMenuItem onSelect={() => onEdit(event)}>
          <Pencil className="mr-2 h-4 w-4" /> Open / Edit
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link href={`/meetings?taskId=${event.id}`}>
            <Users className="mr-2 h-4 w-4" /> View Agenda
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link href={`/event-manager?eventId=${event.id}&startTimer=true`}>
            <PlayCircle className="mr-2 h-4 w-4" /> Start Timer
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link href={`/event-manager?logTimeFor=${event.id}`}>
            <Clock className="mr-2 h-4 w-4" /> Log Actual Time
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => onToggleComplete(event)}>
          <CheckCircle className="mr-2 h-4 w-4" />
          {isCompleted ? 'Reopen' : 'Done'}
        </DropdownMenuItem>
        {onUnschedule && event.isScheduled && (
          <DropdownMenuItem onSelect={() => onUnschedule(event)}>
            <CalendarOff className="mr-2 h-4 w-4" /> Move to Unscheduled
          </DropdownMenuItem>
        )}
        {event.projectId && (
          <DropdownMenuItem asChild>
            <Link href={`/projects/${event.projectId}/tasks`}>
              <Briefcase className="mr-2 h-4 w-4" /> Go to Project Workspace
            </Link>
          </DropdownMenuItem>
        )}
        <DropdownMenuSeparator />
        <DropdownMenuItem
          onSelect={() => onDelete(event)}
          className="text-destructive focus:text-destructive"
        >
          <Trash2 className="mr-2 h-4 w-4" /> Delete
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );

  // Compact layout for All-Day strips and Month view cells
  if (compact || isAllDay) {
    return (
      <div
        ref={drag as unknown as React.Ref<HTMLDivElement>}
        data-calendar-event
        title={
          overdue
            ? 'Not completed — drag to a new time, or click to open'
            : `${event.title}${timeRange ? ` (${timeRange})` : ''}`
        }
        onClick={(e) => {
          e.stopPropagation();
          onEdit(event);
        }}
        className={cn(
          'relative rounded-md border px-2 py-1 group flex items-center gap-1.5 w-full text-left transition-colors',
          surfaceClasses,
          isDragging ? 'opacity-45 cursor-grabbing' : 'cursor-grab hover:brightness-[0.98]'
        )}
      >
        <Checkbox
          checked={isCompleted}
          aria-label={isCompleted ? 'Mark as not completed' : 'Mark as completed'}
          className="h-3.5 w-3.5 shrink-0 border-slate-400/70 data-[state=checked]:bg-emerald-700 data-[state=checked]:border-emerald-700"
          onClick={(e) => e.stopPropagation()}
          onCheckedChange={() => onToggleComplete(event)}
        />
        <div className="min-w-0 flex-1 flex items-center gap-1.5">
          {timeRange && (
            <span className={cn('text-[10px] font-medium tabular-nums shrink-0', timeTextClasses)}>
              {timeRange.split('–')[0]}
            </span>
          )}
          <span
            className={cn(
              'text-[11px] font-medium truncate',
              isCompleted && 'line-through opacity-75'
            )}
          >
            {event.title}
          </span>
          {allDaySpan && (
            <span className="text-[10px] text-slate-500 dark:text-slate-400 shrink-0 tabular-nums">
              · {allDaySpan}
            </span>
          )}
        </div>
        {actionMenu}
      </div>
    );
  }

  // Standard timed card layout (Day / Week / Custom grid)
  return (
    <div
      ref={drag as unknown as React.Ref<HTMLDivElement>}
      data-calendar-event
      title={
        overdue
          ? 'Not completed — drag it to a new time, or open it for more detail'
          : undefined
      }
      onClick={(e) => {
        e.stopPropagation();
        onEdit(event);
      }}
      className={cn(
        'relative rounded-lg border px-2.5 py-2 group flex flex-col gap-1 w-full text-left transition-colors shadow-[0_1px_2px_rgba(15,23,42,0.03)]',
        surfaceClasses,
        isDragging ? 'opacity-45 cursor-grabbing' : 'cursor-grab hover:brightness-[0.98]'
      )}
    >
      {/* Top row: checkbox + time range + 3-dot menu */}
      <div className="flex items-center justify-between gap-1.5">
        <div className="flex items-center gap-1.5 min-w-0">
          <Checkbox
            checked={isCompleted}
            aria-label={isCompleted ? 'Mark as not completed' : 'Mark as completed'}
            className="h-3.5 w-3.5 shrink-0 border-slate-400/70 data-[state=checked]:bg-emerald-700 data-[state=checked]:border-emerald-700"
            onClick={(e) => e.stopPropagation()}
            onCheckedChange={() => onToggleComplete(event)}
          />
          {timeRange && (
            <span className={cn('text-[11px] font-medium tabular-nums truncate', timeTextClasses)}>
              {timeRange}
            </span>
          )}
        </div>
        {actionMenu}
      </div>

      {/* Title */}
      <p
        className={cn(
          'text-xs font-semibold leading-snug break-words text-slate-900 dark:text-slate-100',
          isCompleted && 'line-through text-slate-500 dark:text-slate-400'
        )}
      >
        {event.title}
      </p>

      {/* Quiet metadata footer */}
      {(isCompleted || metaLine || overdue) && (
        <div className="flex items-center gap-1.5 pt-0.5 text-[11px] text-slate-500 dark:text-slate-400 truncate">
          {isCompleted ? (
            <span className="inline-flex items-center gap-1 text-slate-500 dark:text-slate-400">
              <Check className="h-3 w-3 shrink-0" />
              Completed
              {metaLine ? ` · ${metaLine}` : ''}
            </span>
          ) : (
            <span className="truncate">
              {overdue && (
                <span className="font-medium text-amber-800 dark:text-amber-300">
                  Overdue{metaLine ? ' · ' : ''}
                </span>
              )}
              {metaLine}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
