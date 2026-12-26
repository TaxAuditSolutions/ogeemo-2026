'use client';

import * as React from 'react';
import {
  format,
  startOfMonth,
  endOfMonth,
  startOfWeek,
  endOfWeek,
  eachDayOfInterval,
  isSameMonth,
  isToday,
  startOfDay,
  endOfDay,
  set,
  addMinutes,
} from 'date-fns';
import { useDrop } from 'react-dnd';
import { type Event } from '@/types/calendar-types';
import { cn } from '@/lib/utils';
import { CalendarEvent, ItemTypes } from './CalendarEvent';
import { QuickEntryInput } from './quick-entry-input';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';

const WEEKDAY_LABELS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const MAX_VISIBLE_EVENTS = 3;

const clickedOnItem = (target: EventTarget | null): boolean =>
  target instanceof HTMLElement &&
  Boolean(target.closest('[data-calendar-event],[data-quick-entry],[data-day-trigger]'));

interface MonthDayCellProps {
  date: Date;
  currentMonth: Date;
  events: Event[];
  defaultHour: number;
  resolveAssignee: (event: Event) => string | undefined;
  resolveCustomer: (event: Event) => string | undefined;
  onDrop: (item: Event, date: Date) => void;
  onSelectDay: (date: Date) => void;
  onEdit: (event: Event) => void;
  onDelete: (event: Event) => void;
  onToggleComplete: (event: Event) => void;
  onUnschedule: (event: Event) => void;
  onQuickAdd: (title: string, start: Date, end: Date) => Promise<boolean>;
  onQuickExpand: (title: string, start: Date, end: Date, isAllDay: boolean) => Promise<void>;
}

function MonthDayCell({
  date,
  currentMonth,
  events,
  defaultHour,
  resolveAssignee,
  resolveCustomer,
  onDrop,
  onSelectDay,
  onEdit,
  onDelete,
  onToggleComplete,
  onUnschedule,
  onQuickAdd,
  onQuickExpand,
}: MonthDayCellProps) {
  const [isEntering, setIsEntering] = React.useState(false);

  const [{ isOver, canDrop }, drop] = useDrop(
    () => ({
      accept: ItemTypes.EVENT,
      drop: (item: Event) => onDrop(item, date),
      collect: (monitor) => ({
        isOver: monitor.isOver(),
        canDrop: monitor.canDrop(),
      }),
    }),
    [date, onDrop]
  );

  const inCurrentMonth = isSameMonth(date, currentMonth);
  const today = isToday(date);
  const visibleEvents = events.slice(0, MAX_VISIBLE_EVENTS);
  const overflowEvents = events.slice(MAX_VISIBLE_EVENTS);

  const quickStart = set(date, { hours: defaultHour, minutes: 0, seconds: 0, milliseconds: 0 });
  const quickEnd = addMinutes(quickStart, 60);

  return (
    <div
      ref={(node) => {
        drop(node);
      }}
      onClick={(e) => {
        if (!clickedOnItem(e.target)) {
          setIsEntering(true);
        }
      }}
      title={isEntering ? undefined : `Click to add a note on ${format(date, 'MMM d')}`}
      className={cn(
        'min-h-[118px] p-1.5 flex flex-col gap-1 border-b border-r border-slate-300 dark:border-slate-700 transition-colors cursor-text',
        !inCurrentMonth && 'bg-slate-50/55 dark:bg-slate-900/35',
        today && 'bg-emerald-50/35 dark:bg-emerald-950/20',
        isOver && canDrop && 'bg-emerald-100/50 dark:bg-emerald-900/35 ring-1 ring-inset ring-emerald-500/60'
      )}
    >
      <div className="flex items-center justify-between px-0.5">
        <button
          type="button"
          data-day-trigger
          onClick={(e) => {
            e.stopPropagation();
            onSelectDay(date);
          }}
          title={`Open ${format(date, 'EEEE, MMMM d')} in Day view`}
          className={cn(
            'inline-flex items-center justify-center h-6 min-w-[1.5rem] px-1 rounded-full text-xs font-semibold tabular-nums transition-colors',
            today
              ? 'bg-emerald-700 text-white hover:bg-emerald-800'
              : inCurrentMonth
                ? 'text-slate-800 dark:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-800'
                : 'text-slate-400 dark:text-slate-500 hover:bg-slate-200/60'
          )}
        >
          {format(date, 'd')}
        </button>
        {events.length > 0 && (
          <span className="text-[10px] text-slate-400 dark:text-slate-500 tabular-nums">
            {events.length}
          </span>
        )}
      </div>

      <div className="flex flex-col gap-1 flex-1 min-w-0 overflow-hidden">
        {visibleEvents.map((event) => (
          <CalendarEvent
            key={event.id}
            event={event}
            compact
            assigneeLabel={resolveAssignee(event)}
            customerLabel={resolveCustomer(event)}
            onEdit={onEdit}
            onDelete={onDelete}
            onToggleComplete={onToggleComplete}
            onUnschedule={onUnschedule}
          />
        ))}

        {overflowEvents.length > 0 && (
          <Popover>
            <PopoverTrigger asChild>
              <button
                type="button"
                data-day-trigger
                onClick={(e) => e.stopPropagation()}
                className="text-left px-1.5 py-0.5 text-[11px] font-medium text-emerald-700 hover:text-emerald-800 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 rounded transition-colors tabular-nums"
              >
                +{overflowEvents.length} more
              </button>
            </PopoverTrigger>
            <PopoverContent
              align="start"
              className="w-72 p-3 border-slate-200 dark:border-slate-800"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between mb-2">
                <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                  {format(date, 'EEEE, MMM d')}
                </p>
                <button
                  type="button"
                  onClick={() => onSelectDay(date)}
                  className="text-[11px] font-medium text-emerald-700 hover:underline"
                >
                  Open day
                </button>
              </div>
              <div className="space-y-1.5 max-h-64 overflow-y-auto pr-0.5">
                {events.map((event) => (
                  <CalendarEvent
                    key={event.id}
                    event={event}
                    compact
                    assigneeLabel={resolveAssignee(event)}
                    customerLabel={resolveCustomer(event)}
                    onEdit={onEdit}
                    onDelete={onDelete}
                    onToggleComplete={onToggleComplete}
                    onUnschedule={onUnschedule}
                  />
                ))}
              </div>
            </PopoverContent>
          </Popover>
        )}

        {isEntering && (
          <QuickEntryInput
            placeholder="Quick note, Enter"
            onSave={(title) => onQuickAdd(title, quickStart, quickEnd)}
            onExpand={(title) => onQuickExpand(title, quickStart, quickEnd, false)}
            onClose={() => setIsEntering(false)}
          />
        )}
      </div>
    </div>
  );
}

interface MonthGridProps {
  currentDate: Date;
  events: Event[];
  defaultHour: number;
  resolveAssignee: (event: Event) => string | undefined;
  resolveCustomer: (event: Event) => string | undefined;
  onDrop: (item: Event, date: Date) => void;
  onSelectDay: (date: Date) => void;
  onEdit: (event: Event) => void;
  onDelete: (event: Event) => void;
  onToggleComplete: (event: Event) => void;
  onUnschedule: (event: Event) => void;
  onQuickAdd: (title: string, start: Date, end: Date) => Promise<boolean>;
  onQuickExpand: (title: string, start: Date, end: Date, isAllDay: boolean) => Promise<void>;
}

export function MonthGrid({
  currentDate,
  events,
  defaultHour,
  resolveAssignee,
  resolveCustomer,
  onDrop,
  onSelectDay,
  onEdit,
  onDelete,
  onToggleComplete,
  onUnschedule,
  onQuickAdd,
  onQuickExpand,
}: MonthGridProps) {
  const calendarDays = React.useMemo(() => {
    const monthStart = startOfMonth(currentDate);
    const monthEnd = endOfMonth(currentDate);
    const gridStart = startOfWeek(monthStart, { weekStartsOn: 1 });
    const gridEnd = endOfWeek(monthEnd, { weekStartsOn: 1 });
    return eachDayOfInterval({ start: gridStart, end: gridEnd });
  }, [currentDate]);

  const getEventsForDate = React.useCallback(
    (date: Date) => {
      const dayStart = startOfDay(date);
      const dayEnd = endOfDay(date);
      return events
        .filter((ev) => {
          if (!ev.isScheduled || !ev.start) return false;
          const evStart = new Date(ev.start);
          const evEnd = ev.end ? new Date(ev.end) : evStart;
          return evStart <= dayEnd && evEnd >= dayStart;
        })
        .sort((a, b) => {
          const aTime = a.start ? new Date(a.start).getTime() : 0;
          const bTime = b.start ? new Date(b.start).getTime() : 0;
          return aTime - bTime;
        });
    },
    [events]
  );

  return (
    <div className="flex flex-1 min-h-0 flex-col rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 shadow-[0_1px_3px_rgba(15,23,42,0.04)] overflow-hidden">
      {/* Weekday Header */}
      <div className="grid grid-cols-7 border-b border-slate-300 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-900/40 shrink-0">
        {WEEKDAY_LABELS.map((day) => (
          <div
            key={day}
            className="py-2.5 px-2 text-center text-xs font-medium text-slate-600 dark:text-slate-300 border-r last:border-r-0 border-slate-300 dark:border-slate-700"
          >
            {day}
          </div>
        ))}
      </div>

      {/* Month Days Grid */}
      <div className="flex-1 overflow-y-auto">
        <div className="grid grid-cols-7 auto-rows-fr [&>*:nth-child(7n)]:border-r-0">
          {calendarDays.map((date) => (
            <MonthDayCell
              key={date.toISOString()}
              date={date}
              currentMonth={currentDate}
              events={getEventsForDate(date)}
              defaultHour={defaultHour}
              resolveAssignee={resolveAssignee}
              resolveCustomer={resolveCustomer}
              onDrop={onDrop}
              onSelectDay={onSelectDay}
              onEdit={onEdit}
              onDelete={onDelete}
              onToggleComplete={onToggleComplete}
              onUnschedule={onUnschedule}
              onQuickAdd={onQuickAdd}
              onQuickExpand={onQuickExpand}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
