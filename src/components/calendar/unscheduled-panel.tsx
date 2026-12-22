'use client';

import * as React from 'react';
import Link from 'next/link';
import { useDrag, useDrop } from 'react-dnd';
import { format, isBefore, isToday, startOfDay } from 'date-fns';
import { ChevronRight, GripVertical, Plus, CalendarOff } from 'lucide-react';
import { type Event } from '@/types/calendar-types';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { ScrollArea } from '@/components/ui/scroll-area';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { ItemTypes } from './CalendarEvent';

interface UnscheduledTaskCardProps {
  event: Event;
  assigneeLabel?: string;
  customerLabel?: string;
  onEdit: (event: Event) => void;
  onToggleComplete: (event: Event) => void;
}

function formatDueLabel(dueDate?: Date | null): { text: string; urgent: boolean } | null {
  if (!dueDate) return null;
  const d = new Date(dueDate);
  if (Number.isNaN(d.getTime())) return null;
  if (isToday(d)) {
    return { text: 'Due today', urgent: true };
  }
  const todayStart = startOfDay(new Date());
  if (isBefore(startOfDay(d), todayStart)) {
    return { text: `Overdue · ${format(d, 'MMM d')}`, urgent: true };
  }
  return { text: format(d, 'MMM d'), urgent: false };
}

function UnscheduledTaskCard({
  event,
  assigneeLabel,
  customerLabel,
  onEdit,
  onToggleComplete,
}: UnscheduledTaskCardProps) {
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

  const due = formatDueLabel(event.dueDate);
  const ownerText = assigneeLabel || customerLabel || 'Unassigned';

  return (
    <div
      ref={drag as unknown as React.Ref<HTMLDivElement>}
      data-calendar-event
      onClick={() => onEdit(event)}
      className={cn(
        'group relative rounded-lg border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2.5 transition-all cursor-grab hover:border-slate-300 dark:hover:border-slate-700 hover:shadow-sm',
        isDragging && 'opacity-45 cursor-grabbing ring-1 ring-emerald-500/40'
      )}
    >
      <div className="flex items-start gap-2">
        <GripVertical className="h-3.5 w-3.5 text-slate-300 group-hover:text-slate-500 mt-0.5 shrink-0 transition-colors" />
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 leading-snug break-words">
            {event.title}
          </p>
          <p className="mt-1.5 text-[11px] leading-tight text-slate-500 dark:text-slate-400 truncate tabular-nums">
            {due ? (
              <>
                <span className={cn(due.urgent && 'font-medium text-amber-700 dark:text-amber-400')}>
                  {due.text}
                </span>
                <span> · {ownerText}</span>
              </>
            ) : (
              <span>{ownerText}</span>
            )}
          </p>
        </div>
        <Checkbox
          checked={event.status === 'done'}
          aria-label="Mark task as completed"
          className="h-3.5 w-3.5 mt-0.5 shrink-0 opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity border-slate-300 data-[state=checked]:bg-emerald-700 data-[state=checked]:border-emerald-700"
          onClick={(e) => e.stopPropagation()}
          onCheckedChange={() => onToggleComplete(event)}
        />
      </div>
    </div>
  );
}

interface UnscheduledPanelProps {
  tasks: Event[];
  resolveAssignee: (event: Event) => string | undefined;
  resolveCustomer: (event: Event) => string | undefined;
  onEdit: (event: Event) => void;
  onToggleComplete: (event: Event) => void;
  onUnschedule: (event: Event) => void;
  onCollapse: () => void;
  onScheduleNew: () => void;
}

export function UnscheduledPanel({
  tasks,
  resolveAssignee,
  resolveCustomer,
  onEdit,
  onToggleComplete,
  onUnschedule,
  onCollapse,
  onScheduleNew,
}: UnscheduledPanelProps) {
  const [{ isOver, canDrop }, drop] = useDrop(
    () => ({
      accept: ItemTypes.EVENT,
      canDrop: (item: Event) => Boolean(item.isScheduled),
      drop: (item: Event) => {
        if (item.isScheduled) {
          onUnschedule(item);
        }
      },
      collect: (monitor) => ({
        isOver: monitor.isOver(),
        canDrop: monitor.canDrop(),
      }),
    }),
    [onUnschedule]
  );

  return (
    <aside
      ref={(node) => {
        drop(node);
      }}
      className={cn(
        'w-full lg:w-[272px] xl:w-[296px] shrink-0 flex flex-col rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-950 shadow-[0_1px_3px_rgba(15,23,42,0.03)] overflow-hidden transition-colors',
        isOver && canDrop && 'border-emerald-500 ring-2 ring-emerald-500/20 bg-emerald-50/30 dark:bg-emerald-950/20'
      )}
    >
      {/* Panel Header */}
      <div className="px-4 pt-4 pb-3 border-b border-slate-100 dark:border-slate-800/80">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
              Unscheduled
            </h2>
            <span className="inline-flex items-center justify-center min-w-[1.35rem] h-5 px-1.5 rounded-md bg-slate-100 dark:bg-slate-800 text-[11px] font-semibold text-slate-600 dark:text-slate-300 tabular-nums">
              {tasks.length}
            </span>
          </div>
          <TooltipProvider>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={onCollapse}
                  className="h-7 w-7 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                  aria-label="Hide Unscheduled panel"
                >
                  <ChevronRight className="h-4 w-4" />
                </Button>
              </TooltipTrigger>
              <TooltipContent side="left">
                <p>Hide Unscheduled panel</p>
              </TooltipContent>
            </Tooltip>
          </TooltipProvider>
        </div>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          Drag a task onto a time slot.
        </p>
      </div>

      {/* Drop target banner when dragging a scheduled event over the panel */}
      {isOver && canDrop && (
        <div className="mx-3 mt-3 rounded-lg border border-dashed border-emerald-500 bg-emerald-50/80 dark:bg-emerald-950/40 px-3 py-2 text-xs font-medium text-emerald-800 dark:text-emerald-200 flex items-center gap-2">
          <CalendarOff className="h-3.5 w-3.5 shrink-0" />
          Drop here to move back to Unscheduled
        </div>
      )}

      {/* Task List */}
      <ScrollArea className="flex-1 min-h-[220px] lg:min-h-0">
        <div className="p-3 space-y-2.5">
          {tasks.length === 0 ? (
            <div className="rounded-lg border border-dashed border-slate-200 dark:border-slate-800 px-4 py-8 text-center">
              <p className="text-xs font-medium text-slate-700 dark:text-slate-300">
                No unscheduled tasks
              </p>
              <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                Everything matching your filters is scheduled or completed.
              </p>
              <Button
                variant="outline"
                size="sm"
                onClick={onScheduleNew}
                className="mt-3 h-7 text-xs border-slate-200"
              >
                <Plus className="mr-1 h-3.5 w-3.5" />
                Add work
              </Button>
            </div>
          ) : (
            tasks.map((task) => (
              <UnscheduledTaskCard
                key={task.id}
                event={task}
                assigneeLabel={resolveAssignee(task)}
                customerLabel={resolveCustomer(task)}
                onEdit={onEdit}
                onToggleComplete={onToggleComplete}
              />
            ))
          )}
        </div>
      </ScrollArea>

      {/* Footer Link */}
      <div className="px-4 py-3 border-t border-slate-100 dark:border-slate-800/80 bg-slate-50/40 dark:bg-slate-900/40">
        <Link
          href="/to-do"
          className="flex items-center justify-between text-xs font-medium text-emerald-700 hover:text-emerald-800 dark:text-emerald-400 dark:hover:text-emerald-300 transition-colors"
        >
          <span>View all tasks</span>
          <ChevronRight className="h-4 w-4" />
        </Link>
      </div>
    </aside>
  );
}
