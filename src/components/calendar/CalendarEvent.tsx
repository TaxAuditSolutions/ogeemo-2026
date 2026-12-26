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

/** Shortens a full name like "Jordan Lee" -> "J. Lee" for compact calendar tooltips and panels. */
export function formatShortPersonName(name?: string | null): string | undefined {
  if (!name) return undefined;
  const trimmed = name.trim();
  if (!trimmed) return undefined;
  const parts = trimmed.split(/\s+/);
  if (parts.length === 1) return parts[0];
  return `${parts[0][0]}. ${parts.slice(1).join(' ')}`;
}

/** Formats a concise time span like "8:00–10:00" for hover tooltips. */
function formatTimeSpan(start?: Date, end?: Date): string | null {
  if (!start) return null;
  const s = new Date(start);
  if (Number.isNaN(s.getTime())) return null;
  const startStr = format(s, 'h:mm a');
  if (!end) return startStr;
  const e = new Date(end);
  if (Number.isNaN(e.getTime())) return startStr;
  return `${format(s, 'h:mm')}–${format(e, 'h:mm a')}`;
}

/** Formats a multi-day all-day range like "Dec 24–25" for hover tooltips. */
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

  // Build rich hover tooltip so full context stays one hover away while the card shows only the subject
  const tooltipParts: string[] = [event.title];
  if (timeRange) tooltipParts.push(timeRange);
  if (allDaySpan) tooltipParts.push(allDaySpan);
  if (assigneeLabel) tooltipParts.push(assigneeLabel);
  if (customerLabel && customerLabel !== assigneeLabel) tooltipParts.push(customerLabel);
  if (isCompleted) tooltipParts.push('Completed');
  else if (overdue) tooltipParts.push('Overdue — drag to reschedule or click to open');
  const hoverTooltip = tooltipParts.join(' · ');

  // Visual state classes: hairline border + calm semantic surface tint
  const surfaceClasses = isAllDay
    ? overdue
      ? 'bg-amber-50/95 border-amber-300 text-slate-900 dark:bg-amber-950/50 dark:border-amber-700 dark:text-amber-100'
      : isCompleted
        ? 'bg-slate-100/80 border-slate-200/90 text-slate-500 dark:bg-slate-800/60 dark:border-slate-700 dark:text-slate-400'
        : 'bg-slate-100/95 border-slate-200/90 text-slate-800 dark:bg-slate-800/80 dark:border-slate-700 dark:text-slate-200'
    : isCompleted
      ? 'bg-slate-100/90 border-slate-200 text-slate-500 dark:bg-slate-800/70 dark:border-slate-700 dark:text-slate-400'
      : overdue
        ? 'bg-amber-50/95 border-amber-300 text-slate-900 dark:bg-amber-950/50 dark:border-amber-700 dark:text-amber-100'
        : isAppointmentTone
          ? 'bg-sky-50/85 border-sky-200/90 text-slate-900 dark:bg-sky-950/40 dark:border-sky-800/80 dark:text-slate-100'
          : 'bg-emerald-50/90 border-emerald-200/90 text-slate-900 dark:bg-emerald-950/40 dark:border-emerald-800/80 dark:text-slate-100';

  const actionMenu = (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          onClick={(e) => e.stopPropagation()}
          className="h-4 w-4 shrink-0 text-slate-400 hover:text-slate-700 hover:bg-black/5 dark:hover:bg-white/10 opacity-0 group-hover/ev:opacity-100 focus:opacity-100 transition-opacity"
        >
          <MoreVertical className="h-3 w-3" />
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

  // Single-line compact subject strip: never wraps or creeps over adjacent time slots
  return (
    <div
      ref={drag as unknown as React.Ref<HTMLDivElement>}
      data-calendar-event
      title={hoverTooltip}
      onClick={(e) => {
        e.stopPropagation();
        onEdit(event);
      }}
      className={cn(
        'relative h-6 min-h-0 max-h-6 rounded border px-1.5 group/ev flex items-center gap-1.5 w-full min-w-0 max-w-full overflow-hidden text-left transition-colors',
        surfaceClasses,
        isDragging ? 'opacity-45 cursor-grabbing' : 'cursor-grab hover:brightness-[0.98]'
      )}
    >
      <Checkbox
        checked={isCompleted}
        aria-label={isCompleted ? 'Mark as not completed' : 'Mark as completed'}
        className="h-3 w-3 shrink-0 border-slate-400/70 data-[state=checked]:bg-emerald-700 data-[state=checked]:border-emerald-700"
        onClick={(e) => e.stopPropagation()}
        onCheckedChange={() => onToggleComplete(event)}
      />
      <span
        className={cn(
          'text-[11px] font-medium leading-none truncate whitespace-nowrap flex-1 min-w-0',
          isCompleted && 'line-through opacity-75'
        )}
      >
        {event.title}
      </span>
      {actionMenu}
    </div>
  );
}
