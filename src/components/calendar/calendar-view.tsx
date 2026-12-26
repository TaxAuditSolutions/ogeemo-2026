'use client';

import * as React from 'react';
import { useCallback } from 'react';
import {
  format,
  addDays,
  addMonths,
  startOfDay,
  set,
  addMinutes,
  differenceInMinutes,
  isSameDay,
  isToday,
  startOfWeek,
  endOfDay,
} from 'date-fns';
import {
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Plus,
  PanelRightOpen,
  LayoutGrid,
  Check,
  RotateCcw,
} from 'lucide-react';
import { OgeemoIcon } from '@/components/icons/ogeemo-icons';
import { useRouter, useSearchParams } from 'next/navigation';

import { Button } from '@/components/ui/button';
import { HelpTip } from '@/components/ui/help-tip';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '../ui/select';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
  PopoverClose,
} from '@/components/ui/popover';
import { CustomCalendar } from '@/components/ui/custom-calendar';
import { cn } from '@/lib/utils';
import { ScrollArea } from '@/components/ui/scroll-area';
import { useAuth } from '@/context/auth-context';
import { subscribeToCopilotWorkflowEvent } from '@/lib/copilot-workflow-events';
import { useToast } from '@/hooks/use-toast';
import {
  addTask,
  getTasksForUser,
  getProjects,
  updateTask,
  deleteTask,
} from '@/services/project-service';
import { getWorkers, type Worker } from '@/services/payroll-service';
import { getContacts, type Contact } from '@/services/contact-service';
import type { Project } from '@/services/project-service';
import { type Event } from '@/types/calendar-types';
import { Label } from '../ui/label';
import Link from 'next/link';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { CalendarSkeleton } from './calendar-skeleton';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '../ui/tooltip';
import { CalendarEvent, ItemTypes, formatShortPersonName } from './CalendarEvent';
import { QuickEntryInput } from './quick-entry-input';
import { buildQuickEntry, droppedTimes } from '@/lib/calendar-quick-entry';
import { ActivityFormDialog } from './activity-form-dialog';
import { UnscheduledPanel } from './unscheduled-panel';
import { MonthGrid } from './month-grid';
import { useDrop } from 'react-dnd';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

const CALENDAR_VIEW_MODE_KEY = 'calendarViewMode';
const CALENDAR_DAY_COUNT_KEY = 'calendarDayCount';
const CALENDAR_START_HOUR_KEY = 'calendarStartHour';
const CALENDAR_END_HOUR_KEY = 'calendarEndHour';
const CALENDAR_SLOTS_CONFIG_KEY = 'calendarSlotsConfig';
const CALENDAR_UNSCHEDULED_OPEN_KEY = 'calendarUnscheduledOpen';

type CalendarViewMode = 'day' | 'week' | 'month' | 'custom';

const MAX_DAY_COUNT = 31;
const dayOptions = Array.from({ length: MAX_DAY_COUNT }, (_, i) => i + 1);
const SLOT_OPTIONS = [1, 2, 3, 4, 5, 6, 12] as const;

const isAllDayEvent = (event: Event): boolean => {
  if (!event.start || !event.end) return false;
  return differenceInMinutes(new Date(event.end), new Date(event.start)) >= 24 * 60 - 1;
};

/** True when a click landed on an event or the entry box, which handle their own clicks. */
const clickedOnItem = (target: EventTarget | null): boolean =>
  target instanceof HTMLElement &&
  Boolean(target.closest('[data-calendar-event],[data-quick-entry]'));

interface QuickEntryHandlers {
  /** Saves a one-line entry for the given time span. Resolves true when saved. */
  onQuickAdd: (title: string, start: Date, end: Date) => Promise<boolean>;
  /** Opens the Activity Manager for the span, saving typed text first. */
  onQuickExpand: (title: string, start: Date, end: Date, isAllDay: boolean) => Promise<void>;
}

const AllDayDropZone = ({
  date,
  isTodayCol,
  onDrop,
  children,
  onQuickAdd,
  onQuickExpand,
}: {
  date: Date;
  isTodayCol: boolean;
  onDrop: (item: Event, date: Date) => void;
  children: React.ReactNode;
} & QuickEntryHandlers) => {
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

  const dayStart = startOfDay(date);
  const dayEnd = endOfDay(date);

  return (
    <div
      ref={(node) => {
        drop(node);
      }}
      onClick={(e) => {
        if (!clickedOnItem(e.target)) setIsEntering(true);
      }}
      title={isEntering ? undefined : 'Click to add an all-day note'}
      className={cn(
        'relative p-1.5 min-h-[2.75rem] cursor-text transition-colors group',
        isTodayCol ? 'bg-emerald-50/30 dark:bg-emerald-950/15' : 'hover:bg-slate-50/80 dark:hover:bg-slate-900/40',
        isOver && canDrop && 'bg-emerald-100/60 dark:bg-emerald-900/40 ring-1 ring-inset ring-emerald-500/60'
      )}
    >
      <div className="relative z-10 flex flex-col gap-1">
        {children}
        {isEntering && (
          <QuickEntryInput
            placeholder="All-day note, Enter"
            onSave={(title) => onQuickAdd(title, dayStart, dayEnd)}
            onExpand={(title) => onQuickExpand(title, dayStart, dayEnd, true)}
            onClose={() => setIsEntering(false)}
          />
        )}
      </div>
    </div>
  );
};

interface TimeSlotProps extends QuickEntryHandlers {
  date: Date;
  hour: number;
  slot: number;
  slotsPerHour: number;
  allEvents: Event[];
  resolveAssignee: (event: Event) => string | undefined;
  resolveCustomer: (event: Event) => string | undefined;
  onDrop: (item: Event, date: Date, hour: number, slot: number) => void;
  onEdit: (event: Event) => void;
  onDelete: (event: Event) => void;
  onToggleComplete: (event: Event) => void;
  onUnschedule: (event: Event) => void;
}

const TimeSlot = ({
  date,
  hour,
  slot,
  slotsPerHour,
  allEvents,
  resolveAssignee,
  resolveCustomer,
  onDrop,
  onEdit,
  onDelete,
  onToggleComplete,
  onUnschedule,
  onQuickAdd,
  onQuickExpand,
}: TimeSlotProps) => {
  const [isEntering, setIsEntering] = React.useState(false);
  const slotDuration = 60 / slotsPerHour;
  const slotStartTime = set(date, {
    hours: hour,
    minutes: Math.round(slot * slotDuration),
    seconds: 0,
    milliseconds: 0,
  });
  const slotEndTime = addMinutes(slotStartTime, slotDuration);

  const slotEvents = allEvents.filter((event) => {
    if (!event.start || !event.isScheduled || isAllDayEvent(event)) return false;
    const evStart = new Date(event.start);
    return evStart >= slotStartTime && evStart < slotEndTime;
  });

  const [{ isOver, canDrop }, drop] = useDrop(
    () => ({
      accept: ItemTypes.EVENT,
      drop: (item: Event) => onDrop(item, date, hour, slot),
      collect: (monitor) => ({
        isOver: monitor.isOver(),
        canDrop: monitor.canDrop(),
      }),
    }),
    [date, hour, slot, slotsPerHour, onDrop]
  );

  // A quick entry fills the slot it is typed in (5 to 60 minutes, whatever the slot is set to).
  const quickEnd = addMinutes(slotStartTime, slotDuration);
  const maxVisible = isEntering ? (slotsPerHour === 1 ? 1 : 0) : slotsPerHour === 1 ? 2 : 1;
  const visibleEvents = slotEvents.slice(0, maxVisible);
  const overflowCount = Math.max(0, slotEvents.length - visibleEvents.length);

  return (
    <div
      ref={(node) => {
        drop(node);
      }}
      onClick={(e) => {
        if (!clickedOnItem(e.target)) setIsEntering(true);
      }}
      title={isEntering ? undefined : `Click to add a note at ${format(slotStartTime, 'h:mm a')}`}
      className={cn(
        'relative h-full overflow-hidden flex items-start px-1 py-0.5 gap-1 group cursor-text hover:bg-slate-50/80 dark:hover:bg-slate-900/40 transition-colors',
        isOver && canDrop && 'bg-emerald-100/55 dark:bg-emerald-900/35 ring-1 ring-inset ring-emerald-500/50',
        slot < slotsPerHour - 1 && 'border-b border-dashed border-slate-300 dark:border-slate-600'
      )}
    >
      <div className="flex-1 flex flex-col justify-center gap-0.5 w-full h-full min-w-0 overflow-hidden">
        {visibleEvents.map((event, idx) => {
          const showInlineMore = overflowCount > 0 && idx === visibleEvents.length - 1;
          return (
            <div key={event.id} className="flex items-center gap-1 min-w-0 w-full">
              <div className="min-w-0 flex-1">
                <CalendarEvent
                  event={event}
                  compact
                  assigneeLabel={resolveAssignee(event)}
                  customerLabel={resolveCustomer(event)}
                  onEdit={onEdit}
                  onDelete={onDelete}
                  onToggleComplete={onToggleComplete}
                  onUnschedule={onUnschedule}
                />
              </div>
              {showInlineMore && (
                <Popover>
                  <PopoverTrigger asChild>
                    <button
                      type="button"
                      data-calendar-event
                      onClick={(e) => e.stopPropagation()}
                      className="shrink-0 h-6 px-1.5 rounded border border-emerald-200 bg-emerald-50 text-[10px] font-semibold text-emerald-800 hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 tabular-nums"
                      title={`Show all ${slotEvents.length} events at ${format(slotStartTime, 'h:mm a')}`}
                    >
                      +{overflowCount}
                    </button>
                  </PopoverTrigger>
                  <PopoverContent
                    align="start"
                    className="w-72 p-3 border-slate-200 dark:border-slate-800"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 mb-2">
                      {format(slotStartTime, 'EEE, MMM d · h:mm a')}
                    </p>
                    <div className="space-y-1.5 max-h-60 overflow-y-auto pr-0.5">
                      {slotEvents.map((ev) => (
                        <CalendarEvent
                          key={ev.id}
                          event={ev}
                          compact
                          assigneeLabel={resolveAssignee(ev)}
                          customerLabel={resolveCustomer(ev)}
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
            </div>
          );
        })}
        {isEntering && (
          <QuickEntryInput
            onSave={(title) => onQuickAdd(title, slotStartTime, quickEnd)}
            onExpand={(title) => onQuickExpand(title, slotStartTime, quickEnd, false)}
            onClose={() => setIsEntering(false)}
          />
        )}
      </div>
    </div>
  );
};

function formatDateRangeHeading(
  viewMode: CalendarViewMode,
  currentDate: Date,
  visibleDates: Date[]
): string {
  if (viewMode === 'month') {
    return format(currentDate, 'MMMM yyyy');
  }
  if (viewMode === 'day' || visibleDates.length <= 1) {
    return format(visibleDates[0] ?? currentDate, 'EEE, MMM d, yyyy');
  }
  const first = visibleDates[0];
  const last = visibleDates[visibleDates.length - 1];
  if (format(first, 'yyyy') !== format(last, 'yyyy')) {
    return `${format(first, 'MMM d, yyyy')}–${format(last, 'MMM d, yyyy')}`;
  }
  if (format(first, 'MMM') === format(last, 'MMM')) {
    return `${format(first, 'MMM d')}–${format(last, 'd, yyyy')}`;
  }
  return `${format(first, 'MMM d')}–${format(last, 'MMM d, yyyy')}`;
}

export function CalendarView() {
  const [isClient, setIsClient] = React.useState(false);
  const [currentDate, setCurrentDate] = React.useState<Date>(new Date());
  const [viewMode, setViewMode] = React.useState<CalendarViewMode>('week');
  const [dayCount, setDayCount] = React.useState<number>(7);
  const [allEvents, setAllEvents] = React.useState<Event[]>([]);
  const [workers, setWorkers] = React.useState<Worker[]>([]);
  const [contacts, setContacts] = React.useState<Contact[]>([]);
  const [projects, setProjects] = React.useState<Project[]>([]);
  const [isLoading, setIsLoading] = React.useState(true);
  const [startHour, setStartHour] = React.useState(7);
  const [endHour, setEndHour] = React.useState(19);
  const [slotsConfig, setSlotsConfig] = React.useState<Record<number, number>>({});
  const [isUnscheduledOpen, setIsUnscheduledOpen] = React.useState(true);

  // Filter states
  const [selectedWorkerId, setSelectedWorkerId] = React.useState<string>('all');
  const [selectedCustomerId, setSelectedCustomerId] = React.useState<string>('all');
  const [selectedProjectId, setSelectedProjectId] = React.useState<string>('all');

  const [eventToDelete, setEventToDelete] = React.useState<Event | null>(null);
  const [isDatePickerOpen, setIsDatePickerOpen] = React.useState(false);
  const [isAddDialogOpen, setIsAddDialogOpen] = React.useState(false);

  const { user } = useAuth();
  const { toast } = useToast();
  const router = useRouter();
  const searchParams = useSearchParams();

  React.useEffect(() => {
    setIsClient(true);
  }, []);

  // Sync URL ?projectId= filter if navigated from a project page
  React.useEffect(() => {
    const projectIdParam = searchParams?.get('projectId');
    if (projectIdParam) {
      setSelectedProjectId(projectIdParam);
    }
  }, [searchParams]);

  // `silent` refreshes the items in place (after a drag or a quick entry) without swapping the
  // whole calendar for the loading skeleton, which would flash and close the entry box.
  const loadEvents = React.useCallback(
    async (silent: boolean = false) => {
      if (!user) {
        setIsLoading(false);
        return;
      }
      if (!silent) setIsLoading(true);
      try {
        const [tasksRes, workersRes, contactsRes, projectsRes] = await Promise.allSettled([
          getTasksForUser(user.uid),
          getWorkers(user.uid),
          getContacts(),
          getProjects(user.uid),
        ]);

        if (tasksRes.status === 'fulfilled') {
          setAllEvents(tasksRes.value);
        } else {
          throw tasksRes.reason;
        }
        if (workersRes.status === 'fulfilled') {
          setWorkers(workersRes.value);
        }
        if (contactsRes.status === 'fulfilled') {
          setContacts(contactsRes.value);
        }
        if (projectsRes.status === 'fulfilled') {
          setProjects(projectsRes.value);
        }
      } catch (error: any) {
        toast({
          variant: 'destructive',
          title: 'Failed to load events',
          description: error?.message || 'Please try again.',
        });
      } finally {
        setIsLoading(false);
      }
    },
    [user, toast]
  );

  React.useEffect(() => {
    loadEvents(false);
  }, [loadEvents]);

  // The Co-Pilot moved, cancelled or booked something: reload in place (no skeleton) so the Calendar is not stale.
  React.useEffect(
    () =>
      subscribeToCopilotWorkflowEvent('copilot:data_changed', ({ areas }) => {
        if (areas.includes('calendar')) void loadEvents(true);
      }),
    [loadEvents]
  );

  // Restore persisted user preferences from localStorage
  React.useEffect(() => {
    if (!isClient) return;
    try {
      const savedViewMode = localStorage.getItem(CALENDAR_VIEW_MODE_KEY) as CalendarViewMode | null;
      const savedDayCount = localStorage.getItem(CALENDAR_DAY_COUNT_KEY);

      if (savedViewMode && ['day', 'week', 'month', 'custom'].includes(savedViewMode)) {
        setViewMode(savedViewMode);
        if (savedViewMode === 'day') {
          setDayCount(1);
        } else if (savedViewMode === 'week') {
          setDayCount(7);
        } else if (savedDayCount) {
          const parsed = parseInt(savedDayCount, 10);
          if (Number.isFinite(parsed)) {
            setDayCount(Math.min(Math.max(parsed, 1), MAX_DAY_COUNT));
          }
        }
      } else if (savedDayCount) {
        const parsedDayCount = parseInt(savedDayCount, 10);
        if (Number.isFinite(parsedDayCount)) {
          const clamped = Math.min(Math.max(parsedDayCount, 1), MAX_DAY_COUNT);
          setDayCount(clamped);
          if (clamped === 1) setViewMode('day');
          else if (clamped === 7) setViewMode('week');
          else setViewMode('custom');
        }
      }

      const savedStartHour = localStorage.getItem(CALENDAR_START_HOUR_KEY);
      if (savedStartHour !== null) {
        const parsed = parseInt(savedStartHour, 10);
        if (Number.isFinite(parsed) && parsed >= 0 && parsed <= 23) setStartHour(parsed);
      }

      const savedEndHour = localStorage.getItem(CALENDAR_END_HOUR_KEY);
      if (savedEndHour !== null) {
        const parsed = parseInt(savedEndHour, 10);
        if (Number.isFinite(parsed) && parsed >= 0 && parsed <= 23) setEndHour(parsed);
      }

      const savedSlotsConfig = localStorage.getItem(CALENDAR_SLOTS_CONFIG_KEY);
      if (savedSlotsConfig) setSlotsConfig(JSON.parse(savedSlotsConfig));

      const savedUnscheduledOpen = localStorage.getItem(CALENDAR_UNSCHEDULED_OPEN_KEY);
      if (savedUnscheduledOpen !== null) {
        setIsUnscheduledOpen(savedUnscheduledOpen !== 'false');
      }
    } catch (error) {
      console.error('Failed to load calendar preferences:', error);
    }
  }, [isClient]);

  const persistViewMode = (mode: CalendarViewMode, count?: number) => {
    setViewMode(mode);
    if (typeof count === 'number') setDayCount(count);
    try {
      localStorage.setItem(CALENDAR_VIEW_MODE_KEY, mode);
      if (typeof count === 'number') {
        localStorage.setItem(CALENDAR_DAY_COUNT_KEY, String(count));
      }
    } catch (error) {
      console.error('Failed to save calendar view mode:', error);
    }
  };

  const handleViewModeSelect = (mode: 'day' | 'week' | 'month') => {
    if (mode === 'day') persistViewMode('day', 1);
    else if (mode === 'week') persistViewMode('week', 7);
    else persistViewMode('month');
  };

  const handleDayCountChange = (value: string) => {
    const newDayCount = Math.min(Math.max(Number(value) || 1, 1), MAX_DAY_COUNT);
    if (newDayCount === 1) {
      persistViewMode('day', 1);
    } else if (newDayCount === 7) {
      persistViewMode('week', 7);
    } else {
      persistViewMode('custom', newDayCount);
    }
  };

  const handleStartHourChange = (value: string) => {
    const newStartHour = Number(value);
    setStartHour(newStartHour);
    if (newStartHour > endHour) {
      setEndHour(newStartHour);
      localStorage.setItem(CALENDAR_END_HOUR_KEY, String(newStartHour));
    }
    localStorage.setItem(CALENDAR_START_HOUR_KEY, value);
  };

  const handleEndHourChange = (value: string) => {
    const newEndHour = Number(value);
    setEndHour(newEndHour);
    if (newEndHour < startHour) {
      setStartHour(newEndHour);
      localStorage.setItem(CALENDAR_START_HOUR_KEY, String(newEndHour));
    }
    localStorage.setItem(CALENDAR_END_HOUR_KEY, value);
  };

  const handleSlotsChange = (hour: number, slots: number) => {
    const newConfig = { ...slotsConfig, [hour]: slots };
    setSlotsConfig(newConfig);
    try {
      localStorage.setItem(CALENDAR_SLOTS_CONFIG_KEY, JSON.stringify(newConfig));
    } catch (error) {
      console.error('Failed to save slot configuration:', error);
    }
  };

  const handleResetAllSlots = () => {
    setSlotsConfig({});
    try {
      localStorage.removeItem(CALENDAR_SLOTS_CONFIG_KEY);
    } catch (error) {
      console.error('Failed to reset slot configuration:', error);
    }
  };

  const handleToggleUnscheduled = (open: boolean) => {
    setIsUnscheduledOpen(open);
    try {
      localStorage.setItem(CALENDAR_UNSCHEDULED_OPEN_KEY, String(open));
    } catch (error) {
      console.error('Failed to save panel preference:', error);
    }
  };

  // Lookup maps for workers, contacts/customers, and projects
  const workerMap = React.useMemo(() => {
    const map = new Map<string, Worker>();
    for (const w of workers) map.set(w.id, w);
    return map;
  }, [workers]);

  const contactMap = React.useMemo(() => {
    const map = new Map<string, Contact>();
    for (const c of contacts) map.set(c.id, c);
    return map;
  }, [contacts]);

  // Customer list for filter dropdown: non-worker contacts + any contact referenced by an event
  const customerOptions = React.useMemo(() => {
    const workerIds = new Set(workers.map((w) => w.id));
    const eventContactIds = new Set(
      allEvents.map((e) => e.contactId).filter((id): id is string => Boolean(id))
    );
    return contacts
      .filter((c) => !workerIds.has(c.id) || eventContactIds.has(c.id))
      .sort((a, b) => (a.businessName || a.name || '').localeCompare(b.businessName || b.name || ''));
  }, [contacts, workers, allEvents]);

  const sortedWorkers = React.useMemo(
    () => [...workers].sort((a, b) => (a.name || '').localeCompare(b.name || '')),
    [workers]
  );

  const sortedProjects = React.useMemo(
    () => [...projects].sort((a, b) => (a.name || '').localeCompare(b.name || '')),
    [projects]
  );

  const resolveAssignee = React.useCallback(
    (event: Event): string | undefined => {
      if (event.workerId) {
        const w = workerMap.get(event.workerId) ?? contactMap.get(event.workerId);
        if (w?.name) return formatShortPersonName(w.name);
      }
      if (event.crewId) return event.crewId;
      return undefined;
    },
    [workerMap, contactMap]
  );

  const resolveCustomer = React.useCallback(
    (event: Event): string | undefined => {
      if (!event.contactId) return undefined;
      const c = contactMap.get(event.contactId);
      if (!c) return undefined;
      return c.businessName || c.name;
    },
    [contactMap]
  );

  const hasActiveFilters =
    selectedWorkerId !== 'all' ||
    selectedCustomerId !== 'all' ||
    selectedProjectId !== 'all';

  const handleClearFilters = () => {
    setSelectedWorkerId('all');
    setSelectedCustomerId('all');
    setSelectedProjectId('all');
    if (searchParams?.get('projectId')) {
      router.replace('/calendar');
    }
  };

  // Filtered events power BOTH the calendar grid and the Unscheduled dock
  const filteredEvents = React.useMemo(() => {
    return allEvents.filter((ev) => {
      if (selectedWorkerId === '__unassigned__') {
        if (ev.workerId || ev.crewId) return false;
      } else if (selectedWorkerId !== 'all') {
        if (ev.workerId !== selectedWorkerId) return false;
      }
      if (selectedCustomerId !== 'all') {
        if (ev.contactId !== selectedCustomerId) return false;
      }
      if (selectedProjectId !== 'all') {
        if (ev.projectId !== selectedProjectId) return false;
      }
      return true;
    });
  }, [allEvents, selectedWorkerId, selectedCustomerId, selectedProjectId]);

  const unscheduledTasks = React.useMemo(() => {
    const items = filteredEvents.filter(
      (ev) => (!ev.isScheduled || !ev.start) && ev.status !== 'done'
    );
    return items.sort((a, b) => {
      const aDue = a.dueDate ? new Date(a.dueDate).getTime() : Number.POSITIVE_INFINITY;
      const bDue = b.dueDate ? new Date(b.dueDate).getTime() : Number.POSITIVE_INFINITY;
      if (aDue !== bDue) return aDue - bDue;
      return (a.title || '').localeCompare(b.title || '');
    });
  }, [filteredEvents]);

  const visibleDates = React.useMemo(() => {
    if (viewMode === 'week') {
      const monday = startOfWeek(currentDate, { weekStartsOn: 1 });
      return Array.from({ length: 7 }, (_, i) => addDays(monday, i));
    }
    const start = startOfDay(currentDate);
    const count = viewMode === 'day' ? 1 : dayCount;
    return Array.from({ length: count }, (_, i) => addDays(start, i));
  }, [currentDate, viewMode, dayCount]);

  const handlePrev = () => {
    if (viewMode === 'month') setCurrentDate((prev) => addMonths(prev, -1));
    else if (viewMode === 'week') setCurrentDate((prev) => addDays(prev, -7));
    else if (viewMode === 'day') setCurrentDate((prev) => addDays(prev, -1));
    else setCurrentDate((prev) => addDays(prev, -dayCount));
  };

  const handleNext = () => {
    if (viewMode === 'month') setCurrentDate((prev) => addMonths(prev, 1));
    else if (viewMode === 'week') setCurrentDate((prev) => addDays(prev, 7));
    else if (viewMode === 'day') setCurrentDate((prev) => addDays(prev, 1));
    else setCurrentDate((prev) => addDays(prev, dayCount));
  };

  const handleToday = () => setCurrentDate(new Date());

  const hourOptions = Array.from({ length: 24 }, (_, i) => ({
    value: String(i),
    label: format(set(new Date(), { hours: i }), 'h a'),
  }));

  const handleEditEvent = (event: Event) => {
    router.push(`/event-manager?eventId=${event.id}`);
  };

  const handleConfirmDelete = async () => {
    if (!eventToDelete) return;
    try {
      await deleteTask(eventToDelete.id);
      toast({ title: 'Event Deleted' });
      loadEvents(true);
    } catch (error: any) {
      toast({
        variant: 'destructive',
        title: 'Failed to delete event',
        description: error.message,
      });
    } finally {
      setEventToDelete(null);
    }
  };

  const handleToggleComplete = async (event: Event) => {
    const newStatus = event.status === 'done' ? 'todo' : 'done';
    try {
      await updateTask(event.id, { status: newStatus });
      toast({ title: `Task ${newStatus === 'done' ? 'completed' : 'reopened'}` });
      loadEvents(true);
    } catch {
      toast({ variant: 'destructive', title: 'Failed to update task status' });
    }
  };

  const handleUnschedule = useCallback(
    async (item: Event) => {
      if (!item.id) return;
      try {
        await updateTask(item.id, {
          isScheduled: false,
          start: null as any,
          end: null as any,
        });
        toast({
          title: 'Moved to Unscheduled',
          description: `"${item.title}" is back in your unscheduled queue.`,
        });
        await loadEvents(true);
      } catch (error: any) {
        console.error('Failed to unschedule event:', error);
        toast({
          variant: 'destructive',
          title: 'Update Failed',
          description: 'Could not move this item to Unscheduled.',
        });
      }
    },
    [loadEvents, toast]
  );

  const hoursToDisplay = Array.from(
    { length: Math.max(1, endHour - startHour + 1) },
    (_, i) => startHour + i
  );

  const handleDrop = useCallback(
    async (item: Event, date: Date, hour: number, slot: number) => {
      const slotsPerHour = slotsConfig[hour] || 1;
      const slotDuration = 60 / slotsPerHour;
      const slotStart = set(date, {
        hours: hour,
        minutes: Math.round(slot * slotDuration),
        seconds: 0,
        milliseconds: 0,
      });
      // A timed item keeps its length; an all-day or unscheduled item takes the slot length (or 60m if unscheduled & 1 slot/hr).
      const defaultDuration = !item.isScheduled ? Math.max(slotDuration, 60) : slotDuration;
      const { start: newStartTime, end: newEndTime } = droppedTimes(
        item,
        slotStart,
        defaultDuration
      );

      try {
        await updateTask(item.id, {
          start: newStartTime,
          end: newEndTime,
          isScheduled: true,
        });
        toast({
          title: item.isScheduled ? 'Event Rescheduled' : 'Task Scheduled',
          description: `"${item.title}" set for ${format(newStartTime, 'PPP p')}.`,
        });
        await loadEvents(true);
      } catch (error: any) {
        console.error('Failed to update event time:', error);
        toast({
          variant: 'destructive',
          title: 'Update Failed',
          description: 'Could not save the new time.',
        });
      }
    },
    [slotsConfig, loadEvents, toast]
  );

  const handleAllDayDrop = useCallback(
    async (item: Event, date: Date) => {
      if (!item.id) return;
      const newStart = startOfDay(date);
      const newEnd = endOfDay(date);
      try {
        const updatePayload: Partial<Event> = {
          start: newStart,
          end: newEnd,
          isScheduled: true,
          ritualType: (item as any).ritualType,
        };
        await updateTask(item.id, updatePayload);
        toast({
          title: 'Event Updated',
          description: `"${item.title}" is now an all-day event for ${format(newStart, 'PPP')}.`,
        });
        await loadEvents(true);
      } catch (error: any) {
        console.error('Failed to update event to all-day:', error);
        toast({
          variant: 'destructive',
          title: 'Update Failed',
          description: 'Could not make the event all-day.',
        });
      }
    },
    [loadEvents, toast]
  );

  const handleMonthDayDrop = useCallback(
    async (item: Event, targetDate: Date) => {
      if (!item.id) return;
      let newStart: Date;
      let newEnd: Date;

      if (item.isScheduled && item.start && item.end && isAllDayEvent(item)) {
        const spanDays = Math.max(
          0,
          Math.round(
            (startOfDay(new Date(item.end)).getTime() -
              startOfDay(new Date(item.start)).getTime()) /
              (24 * 60 * 60 * 1000)
          )
        );
        newStart = startOfDay(targetDate);
        newEnd = endOfDay(addDays(targetDate, spanDays));
      } else if (item.isScheduled && item.start) {
        const origStart = new Date(item.start);
        const origDuration = item.end
          ? Math.max(15, differenceInMinutes(new Date(item.end), origStart))
          : 60;
        newStart = set(targetDate, {
          hours: origStart.getHours(),
          minutes: origStart.getMinutes(),
          seconds: 0,
          milliseconds: 0,
        });
        newEnd = addMinutes(newStart, origDuration);
      } else {
        const fallbackHour = Math.min(Math.max(startHour, 9), 17);
        newStart = set(targetDate, {
          hours: fallbackHour,
          minutes: 0,
          seconds: 0,
          milliseconds: 0,
        });
        newEnd = addMinutes(newStart, 60);
      }

      try {
        await updateTask(item.id, {
          start: newStart,
          end: newEnd,
          isScheduled: true,
        });
        toast({
          title: item.isScheduled ? 'Event Moved' : 'Task Scheduled',
          description: `"${item.title}" scheduled for ${format(newStart, 'PPP')}.`,
        });
        await loadEvents(true);
      } catch (error: any) {
        console.error('Failed to move event in month view:', error);
        toast({
          variant: 'destructive',
          title: 'Update Failed',
          description: 'Could not save the new date.',
        });
      }
    },
    [startHour, loadEvents, toast]
  );

  // Saves a one-line entry as a scheduled to-do and shows it straight away.
  // Inherits active filters (worker/customer/project) when set so the newly typed item remains visible.
  const handleQuickAdd = useCallback(
    async (title: string, start: Date, end: Date): Promise<boolean> => {
      if (!user) return false;
      const baseEntry = buildQuickEntry({ title, start, end, userId: user.uid });
      if (!baseEntry) return false;
      const entry = {
        ...baseEntry,
        ...(selectedWorkerId !== 'all' && selectedWorkerId !== '__unassigned__'
          ? { workerId: selectedWorkerId }
          : {}),
        ...(selectedCustomerId !== 'all' ? { contactId: selectedCustomerId } : {}),
        ...(selectedProjectId !== 'all' ? { projectId: selectedProjectId } : {}),
      };
      try {
        const created = await addTask(entry);
        setAllEvents((current) => [...current, created]);
        return true;
      } catch (error: any) {
        console.error('Failed to save quick entry:', error);
        toast({
          variant: 'destructive',
          title: 'Could not save the note',
          description: error?.message || 'Please try again.',
        });
        return false;
      }
    },
    [user, toast, selectedWorkerId, selectedCustomerId, selectedProjectId]
  );

  // Opens the Activity Manager for a slot. Typed text is saved first, so nothing is lost and
  // the Activity Manager opens that saved item with the slot's time intact.
  const handleQuickExpand = useCallback(
    async (title: string, start: Date, end: Date, isAllDay: boolean) => {
      if (title.trim()) {
        const baseEntry = user ? buildQuickEntry({ title, start, end, userId: user.uid }) : null;
        if (baseEntry) {
          const entry = {
            ...baseEntry,
            ...(selectedWorkerId !== 'all' && selectedWorkerId !== '__unassigned__'
              ? { workerId: selectedWorkerId }
              : {}),
            ...(selectedCustomerId !== 'all' ? { contactId: selectedCustomerId } : {}),
            ...(selectedProjectId !== 'all' ? { projectId: selectedProjectId } : {}),
          };
          try {
            const created = await addTask(entry);
            router.push(`/event-manager?eventId=${created.id}`);
            return;
          } catch (error: any) {
            toast({
              variant: 'destructive',
              title: 'Could not save the note',
              description: error?.message || 'Please try again.',
            });
            return;
          }
        }
      }
      const params = new URLSearchParams({ start: start.toISOString() });
      if (isAllDay) params.set('isAllDay', 'true');
      else params.set('end', end.toISOString());
      router.push(`/event-manager?${params.toString()}`);
    },
    [user, router, toast, selectedWorkerId, selectedCustomerId, selectedProjectId]
  );

  const getAllDayEventsForDate = React.useCallback(
    (date: Date) => {
      const targetStart = startOfDay(date);
      return filteredEvents.filter((event) => {
        if (!event.isScheduled || !event.start || !event.end || !isAllDayEvent(event)) {
          return false;
        }
        const evStart = startOfDay(new Date(event.start));
        const evEnd = endOfDay(new Date(event.end));
        return evStart <= targetStart && evEnd >= targetStart;
      });
    },
    [filteredEvents]
  );

  const hasCustomSlotSplits = Object.values(slotsConfig).some((v) => v > 1);
  const now = new Date();
  const currentHourNow = now.getHours();

  if (isLoading) {
    return <CalendarSkeleton />;
  }

  const visibleColCount = visibleDates.length;
  const dateRangeHeading = formatDateRangeHeading(viewMode, currentDate, visibleDates);
  const todaySubtitle = format(now, 'EEEE, MMMM d, yyyy');

  return (
    <>
      <div className="w-full h-full flex flex-col bg-slate-50/40 dark:bg-background px-4 sm:px-6 py-4 gap-3.5">
        {/* Top Header */}
        <header className="print:hidden flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="h-11 w-11 rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm flex items-center justify-center shrink-0">
              <OgeemoIcon name="calendar" className="h-8 w-8" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100 leading-tight">
                  Calendar
                </h1>
                <HelpTip
                  title="Calendar"
                  learnHref="/learn/guides/calendar"
                  learnLabel="Learn about the calendar"
                >
                  Schedule work, drag unscheduled tasks onto time slots, click any slot to type a quick note, or click an hour label to adjust slots per hour.
                </HelpTip>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                {todaySubtitle}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            {/* Preserved Ogeemo Calendar Utility Icons */}
            <TooltipProvider delayDuration={200}>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button asChild variant="ghost" size="icon" className="h-9 w-9 text-slate-600 hover:bg-slate-200/60 dark:hover:bg-slate-800">
                    <Link href="/settings/rituals" aria-label="Planning Rituals">
                      <OgeemoIcon name="planning-rituals" className="h-5 w-5" />
                    </Link>
                  </Button>
                </TooltipTrigger>
                <TooltipContent side="bottom">
                  <p>Planning Rituals</p>
                </TooltipContent>
              </Tooltip>

              <Tooltip>
                <TooltipTrigger asChild>
                  <Button asChild variant="ghost" size="icon" className="h-9 w-9 text-slate-600 hover:bg-slate-200/60 dark:hover:bg-slate-800">
                    <Link href="/calendar/reminders" aria-label="Create a Reminder">
                      <OgeemoIcon name="create-reminder" className="h-5 w-5" />
                    </Link>
                  </Button>
                </TooltipTrigger>
                <TooltipContent side="bottom">
                  <p>Create a Reminder</p>
                </TooltipContent>
              </Tooltip>

              <Tooltip>
                <TooltipTrigger asChild>
                  <Button asChild variant="ghost" size="icon" className="h-9 w-9 text-slate-600 hover:bg-slate-200/60 dark:hover:bg-slate-800">
                    <Link href="/learn/guides/gtd" aria-label="The Ogeemo Method (TOM)">
                      <OgeemoIcon name="ogeemo-method" className="h-5 w-5" />
                    </Link>
                  </Button>
                </TooltipTrigger>
                <TooltipContent side="bottom">
                  <p>The Ogeemo Method (TOM)</p>
                </TooltipContent>
              </Tooltip>

              <Tooltip>
                <TooltipTrigger asChild>
                  <Button asChild variant="ghost" size="icon" className="h-9 w-9 text-slate-600 hover:bg-slate-200/60 dark:hover:bg-slate-800">
                    <Link href="/learn/guides/calendar" aria-label="Calendar Guide">
                      <OgeemoIcon name="calendar-guide" className="h-5 w-5" />
                    </Link>
                  </Button>
                </TooltipTrigger>
                <TooltipContent side="bottom">
                  <p>How to use the calendar</p>
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>

            {/* Quick-Jump Related Workspace Menu (preserves Activity Manager, Projects, Idea Board, To-Do) */}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="outline"
                  size="sm"
                  className="h-9 px-3 text-xs font-medium border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 whitespace-nowrap"
                >
                  <LayoutGrid className="mr-1.5 h-3.5 w-3.5 text-slate-500" />
                  Related
                  <ChevronDown className="ml-1.5 h-3.5 w-3.5 text-slate-400" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-52">
                <DropdownMenuLabel className="text-[11px] font-medium text-slate-500">
                  Connected Ogeemo Apps
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem asChild>
                  <Link href="/to-do" className="flex items-center gap-2 cursor-pointer">
                    <OgeemoIcon name="to-do-list" className="h-4 w-4" />
                    <span>To-Do List</span>
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link href="/event-manager" className="flex items-center gap-2 cursor-pointer">
                    <OgeemoIcon name="activity-manager" className="h-4 w-4" />
                    <span>Activity Manager</span>
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link href="/projects/all" className="flex items-center gap-2 cursor-pointer">
                    <OgeemoIcon name="projects" className="h-4 w-4" />
                    <span>Project List</span>
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link href="/idea-board" className="flex items-center gap-2 cursor-pointer">
                    <OgeemoIcon name="idea-board" className="h-4 w-4" />
                    <span>Idea Board</span>
                  </Link>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>

            {/* Primary Action */}
            <Button
              size="sm"
              onClick={() => setIsAddDialogOpen(true)}
              className="h-9 px-4 bg-emerald-700 hover:bg-emerald-800 text-white font-medium text-xs shadow-sm whitespace-nowrap"
            >
              <Plus className="mr-1.5 h-4 w-4" />
              Schedule work
            </Button>
          </div>
        </header>

        {/* Row 2: Date Navigation & View Controls */}
        <div className="print:hidden flex flex-wrap items-center justify-between gap-3">
          {/* Left: Today, < >, Date Range Picker */}
          <div className="flex items-center gap-2 flex-wrap">
            <Button
              variant="outline"
              size="sm"
              onClick={handleToday}
              className="h-9 px-3.5 text-xs font-medium border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50"
            >
              Today
            </Button>

            <div className="inline-flex items-center rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
              <Button
                variant="ghost"
                size="icon"
                onClick={handlePrev}
                aria-label="Previous period"
                className="h-9 w-8 rounded-none border-r border-slate-200/80 dark:border-slate-800 text-slate-600 hover:bg-slate-50"
              >
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                onClick={handleNext}
                aria-label="Next period"
                className="h-9 w-8 rounded-none text-slate-600 hover:bg-slate-50"
              >
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>

            <Popover open={isDatePickerOpen} onOpenChange={setIsDatePickerOpen}>
              <PopoverTrigger asChild>
                <Button
                  variant="ghost"
                  className="h-9 px-2.5 text-base font-bold tracking-tight text-slate-900 dark:text-slate-100 hover:bg-slate-200/50 dark:hover:bg-slate-800 tabular-nums"
                >
                  <span>{dateRangeHeading}</span>
                  <ChevronDown className="ml-1.5 h-4 w-4 text-slate-500" />
                </Button>
              </PopoverTrigger>
              <PopoverContent align="start" className="w-auto p-0 border-slate-200 dark:border-slate-800">
                <CustomCalendar
                  mode="single"
                  selected={currentDate}
                  onSelect={(date) => {
                    if (date) {
                      setCurrentDate(date);
                      setIsDatePickerOpen(false);
                    }
                  }}
                  initialFocus
                />
              </PopoverContent>
            </Popover>
          </div>

          {/* Right: Segmented Day/Week/Month, Date range (1-31 days), Display Settings */}
          <div className="flex items-center gap-2 flex-wrap">
            <div
              role="group"
              aria-label="Calendar view mode"
              className="inline-flex items-center rounded-lg bg-slate-200/70 dark:bg-slate-800/80 p-0.5 border border-slate-200/90 dark:border-slate-700"
            >
              {(['day', 'week', 'month'] as const).map((mode) => {
                const active = viewMode === mode;
                return (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => handleViewModeSelect(mode)}
                    className={cn(
                      'px-3.5 py-1.5 text-xs rounded-md transition-all capitalize whitespace-nowrap',
                      active
                        ? 'bg-white dark:bg-slate-950 text-emerald-700 dark:text-emerald-400 font-semibold shadow-sm'
                        : 'text-slate-600 dark:text-slate-300 font-medium hover:text-slate-900 dark:hover:text-white'
                    )}
                  >
                    {mode}
                  </button>
                );
              })}
            </div>

            {/* Custom 1–31 Day Range Selector */}
            <Select
              value={viewMode === 'month' ? '' : String(dayCount)}
              onValueChange={handleDayCountChange}
            >
              <SelectTrigger
                aria-label="Custom day range"
                className="h-9 w-[124px] text-xs font-medium border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200"
              >
                <SelectValue placeholder="Date range">
                  {viewMode === 'custom'
                    ? `${dayCount} Days`
                    : 'Date range'}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                {dayOptions.map((day) => (
                  <SelectItem key={day} value={String(day)} className="text-xs">
                    {day} Day{day > 1 ? 's' : ''}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            {/* Time Settings Popover with Custom Icon & Hover Tooltip */}
            <TooltipProvider delayDuration={200}>
              <Popover>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <PopoverTrigger asChild>
                      <Button
                        variant="outline"
                        size="sm"
                        aria-label="Time Settings"
                        className="h-9 px-3 text-xs font-medium border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 whitespace-nowrap"
                      >
                        <OgeemoIcon name="calendar-settings" className="mr-1.5 h-4 w-4" />
                        <span>Time settings</span>
                        <ChevronDown className="ml-1.5 h-3.5 w-3.5 text-slate-400" />
                      </Button>
                    </PopoverTrigger>
                  </TooltipTrigger>
                  <TooltipContent side="bottom">
                    <p>Time Settings</p>
                  </TooltipContent>
                </Tooltip>
                <PopoverContent align="end" className="w-80 border-slate-200 dark:border-slate-800">
                  <div className="grid gap-4">
                    <div className="space-y-1">
                      <h4 className="font-semibold text-sm leading-none text-slate-900 dark:text-slate-100">
                        Time Settings
                      </h4>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Choose visible hours for your day. Click any hour label on the grid to customize its number of time slots.
                      </p>
                    </div>
                    <div className="grid gap-2.5">
                      <div className="grid grid-cols-3 items-center gap-3">
                        <Label htmlFor="start-time" className="text-xs">
                          Start Time
                        </Label>
                        <Select value={String(startHour)} onValueChange={handleStartHourChange}>
                          <SelectTrigger
                            id="start-time"
                            className="col-span-2 h-8 text-xs border-slate-200 dark:border-slate-700"
                          >
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {hourOptions.map((option) => (
                              <SelectItem key={option.value} value={option.value} className="text-xs">
                                {option.label}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="grid grid-cols-3 items-center gap-3">
                        <Label htmlFor="end-time" className="text-xs">
                          End Time
                        </Label>
                        <Select value={String(endHour)} onValueChange={handleEndHourChange}>
                          <SelectTrigger
                            id="end-time"
                            className="col-span-2 h-8 text-xs border-slate-200 dark:border-slate-700"
                          >
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {hourOptions.map((option) => (
                              <SelectItem key={option.value} value={option.value} className="text-xs">
                                {option.label}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    </div>

                    {hasCustomSlotSplits && (
                      <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                        <span className="text-[11px] text-slate-500">
                          Custom per-hour slots active
                        </span>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={handleResetAllSlots}
                          className="h-7 px-2 text-xs text-slate-600 hover:text-slate-900"
                        >
                          <RotateCcw className="mr-1 h-3 w-3" />
                          Reset to 1/hr
                        </Button>
                      </div>
                    )}

                    <div className="flex justify-end pt-1">
                      <PopoverClose asChild>
                        <Button size="sm" className="bg-emerald-700 hover:bg-emerald-800 text-white text-xs">
                          Done
                        </Button>
                      </PopoverClose>
                    </div>
                  </div>
                </PopoverContent>
              </Popover>
            </TooltipProvider>
          </div>
        </div>

        {/* Row 3: Upgraded Filter Bar (replaces the old "To-Do List" row) */}
        <div className="print:hidden flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            {/* All workers */}
            <Select value={selectedWorkerId} onValueChange={setSelectedWorkerId}>
              <SelectTrigger
                aria-label="Filter by worker"
                className={cn(
                  'h-9 w-[155px] text-xs font-medium border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900',
                  selectedWorkerId !== 'all' && 'border-emerald-600/60 text-emerald-800 dark:text-emerald-300'
                )}
              >
                <SelectValue placeholder="All workers" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all" className="text-xs">
                  All workers
                </SelectItem>
                <SelectItem value="__unassigned__" className="text-xs">
                  Unassigned
                </SelectItem>
                {sortedWorkers.map((worker) => (
                  <SelectItem key={worker.id} value={worker.id} className="text-xs">
                    {worker.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            {/* All customers */}
            <Select value={selectedCustomerId} onValueChange={setSelectedCustomerId}>
              <SelectTrigger
                aria-label="Filter by customer"
                className={cn(
                  'h-9 w-[165px] text-xs font-medium border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900',
                  selectedCustomerId !== 'all' && 'border-emerald-600/60 text-emerald-800 dark:text-emerald-300'
                )}
              >
                <SelectValue placeholder="All customers" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all" className="text-xs">
                  All customers
                </SelectItem>
                {customerOptions.map((contact) => (
                  <SelectItem key={contact.id} value={contact.id} className="text-xs">
                    {contact.businessName ? `${contact.businessName} (${contact.name})` : contact.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            {/* All projects */}
            <Select
              value={selectedProjectId}
              onValueChange={(val) => {
                setSelectedProjectId(val);
                if (val === 'all' && searchParams?.get('projectId')) {
                  router.replace('/calendar');
                }
              }}
            >
              <SelectTrigger
                aria-label="Filter by project"
                className={cn(
                  'h-9 w-[165px] text-xs font-medium border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900',
                  selectedProjectId !== 'all' && 'border-emerald-600/60 text-emerald-800 dark:text-emerald-300'
                )}
              >
                <SelectValue placeholder="All projects" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all" className="text-xs">
                  All projects
                </SelectItem>
                {sortedProjects.map((project) => (
                  <SelectItem key={project.id} value={project.id} className="text-xs">
                    {project.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            {hasActiveFilters && (
              <Button
                variant="ghost"
                size="sm"
                onClick={handleClearFilters}
                className="h-9 px-2.5 text-xs font-medium text-emerald-700 hover:text-emerald-800 hover:bg-emerald-50 dark:text-emerald-400 dark:hover:bg-emerald-950/40"
              >
                Clear filters
              </Button>
            )}
          </div>

          <div className="flex items-center gap-2">
            {hasActiveFilters && (
              <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                Showing {filteredEvents.length} of {allEvents.length}
              </span>
            )}

            {!isUnscheduledOpen && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => handleToggleUnscheduled(true)}
                className="h-9 px-3 text-xs font-medium border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 whitespace-nowrap"
              >
                <PanelRightOpen className="mr-1.5 h-3.5 w-3.5 text-emerald-700 dark:text-emerald-400" />
                Unscheduled
                <span className="ml-1.5 inline-flex items-center justify-center min-w-[1.25rem] h-4 px-1 rounded bg-slate-100 dark:bg-slate-800 text-[11px] font-semibold text-slate-600 dark:text-slate-300 tabular-nums">
                  {unscheduledTasks.length}
                </span>
              </Button>
            )}
          </div>
        </div>

        {/* Main Workspace Split: Calendar Grid + Collapsible Unscheduled Dock */}
        <div className="flex flex-1 min-h-0 flex-col lg:flex-row gap-4">
          {/* Calendar Surface */}
          <div className="flex-1 min-w-0 flex flex-col min-h-[540px] lg:min-h-0">
            {viewMode === 'month' ? (
              <MonthGrid
                currentDate={currentDate}
                events={filteredEvents}
                defaultHour={Math.min(Math.max(startHour, 9), 17)}
                resolveAssignee={resolveAssignee}
                resolveCustomer={resolveCustomer}
                onDrop={handleMonthDayDrop}
                onSelectDay={(date) => {
                  setCurrentDate(date);
                  persistViewMode('day', 1);
                }}
                onEdit={handleEditEvent}
                onDelete={setEventToDelete}
                onToggleComplete={handleToggleComplete}
                onUnschedule={handleUnschedule}
                onQuickAdd={handleQuickAdd}
                onQuickExpand={handleQuickExpand}
              />
            ) : (
              <div className="flex flex-1 min-h-0 flex-col rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 shadow-[0_1px_3px_rgba(15,23,42,0.04)] overflow-hidden">
                {/* Day Column Headers */}
                <div className="grid grid-cols-[5.25rem,1fr] border-b border-slate-300 dark:border-slate-700 shrink-0">
                  <div className="border-r border-slate-300 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-900/30" />
                  <div
                    className="grid"
                    style={{ gridTemplateColumns: `repeat(${visibleColCount}, minmax(0, 1fr))` }}
                  >
                    {visibleDates.map((date, index) => {
                      const todayCol = isToday(date);
                      return (
                        <button
                          key={date.toISOString()}
                          type="button"
                          onClick={() => {
                            if (visibleColCount > 1) {
                              setCurrentDate(date);
                              persistViewMode('day', 1);
                            }
                          }}
                          title={
                            visibleColCount > 1
                              ? `Focus on ${format(date, 'EEEE, MMMM d')}`
                              : undefined
                          }
                          className={cn(
                            'py-2.5 px-1 flex flex-col items-center justify-center gap-0.5 transition-colors',
                            index < visibleColCount - 1 &&
                              'border-r border-slate-300 dark:border-slate-700',
                            todayCol
                              ? 'bg-emerald-50/45 dark:bg-emerald-950/20'
                              : 'hover:bg-slate-50/80 dark:hover:bg-slate-900/40',
                            visibleColCount === 1 && 'cursor-default'
                          )}
                        >
                          <span
                            className={cn(
                              'text-[11px] font-medium',
                              todayCol
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : 'text-slate-500 dark:text-slate-400'
                            )}
                          >
                            {format(date, visibleColCount > 14 ? 'EEEEE' : 'EEE')}
                          </span>
                          <span
                            className={cn(
                              'inline-flex items-center justify-center rounded-full font-bold tabular-nums',
                              visibleColCount > 14 ? 'text-xs h-6 w-6' : 'text-sm h-7 w-7',
                              todayCol
                                ? 'bg-emerald-700 text-white shadow-sm'
                                : 'text-slate-900 dark:text-slate-100'
                            )}
                          >
                            {format(date, 'd')}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* All-Day Strip */}
                <div className="grid grid-cols-[5.25rem,1fr] border-b border-slate-300 dark:border-slate-700 shrink-0">
                  <div className="border-r border-slate-300 dark:border-slate-700 flex items-center justify-end pr-2.5 py-2 bg-slate-50/40 dark:bg-slate-900/20">
                    <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 whitespace-nowrap">
                      All day
                    </span>
                  </div>
                  <div
                    className="grid"
                    style={{ gridTemplateColumns: `repeat(${visibleColCount}, minmax(0, 1fr))` }}
                  >
                    {visibleDates.map((date, index) => {
                      const allDayEvents = getAllDayEventsForDate(date);
                      const todayCol = isToday(date);
                      return (
                        <div
                          key={date.toISOString()}
                          className={cn(
                            index < visibleColCount - 1 &&
                              'border-r border-slate-300 dark:border-slate-700'
                          )}
                        >
                          <AllDayDropZone
                            date={date}
                            isTodayCol={todayCol}
                            onDrop={handleAllDayDrop}
                            onQuickAdd={handleQuickAdd}
                            onQuickExpand={handleQuickExpand}
                          >
                            {allDayEvents.map((event) => (
                              <CalendarEvent
                                key={event.id}
                                event={event}
                                compact
                                assigneeLabel={resolveAssignee(event)}
                                customerLabel={resolveCustomer(event)}
                                onEdit={handleEditEvent}
                                onDelete={setEventToDelete}
                                onToggleComplete={handleToggleComplete}
                                onUnschedule={handleUnschedule}
                              />
                            ))}
                          </AllDayDropZone>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Scrollable Hourly Grid with Per-Hour Variable Slots */}
                <ScrollArea className="flex-1">
                  {hoursToDisplay.map((hour) => {
                    const slotsPerHour = slotsConfig[hour] || 1;
                    const hourLabel = format(set(new Date(), { hours: hour }), 'h a');
                    const isCurrentHour = hour === currentHourNow;
                    return (
                      <div
                        key={hour}
                        className="flex border-b border-slate-300 dark:border-slate-700 last:border-b-0"
                      >
                        {/* Per-Hour Variable Slot Selector Gutter */}
                        <div className="w-[5.25rem] shrink-0 border-r border-slate-300 dark:border-slate-700 bg-slate-50/40 dark:bg-slate-900/15 flex items-start justify-end p-1">
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button
                                variant="ghost"
                                title={`Click to change time slots for ${hourLabel} (currently ${slotsPerHour} slot${slotsPerHour > 1 ? 's' : ''}/hr)`}
                                className={cn(
                                  'h-auto w-full py-1.5 px-2 text-[11px] font-medium text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 flex flex-col items-end justify-start gap-0.5 tabular-nums',
                                  isCurrentHour && 'text-emerald-700 dark:text-emerald-400 font-semibold'
                                )}
                              >
                                <span className="inline-flex items-center gap-0.5 whitespace-nowrap">
                                  <span>{hourLabel}</span>
                                  <ChevronDown className="h-3 w-3 opacity-60" />
                                </span>
                                {slotsPerHour > 1 && (
                                  <span className="text-[10px] font-medium text-emerald-700/80 dark:text-emerald-400/80">
                                    {slotsPerHour} slots
                                  </span>
                                )}
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="start" className="w-44">
                              <DropdownMenuLabel className="text-[11px] font-medium text-slate-500">
                                {hourLabel} — Slots per hour
                              </DropdownMenuLabel>
                              <DropdownMenuSeparator />
                              {SLOT_OPTIONS.map((slotOption) => {
                                const mins = Math.round(60 / slotOption);
                                const isSelected = slotsPerHour === slotOption;
                                return (
                                  <DropdownMenuItem
                                    key={slotOption}
                                    onSelect={() => handleSlotsChange(hour, slotOption)}
                                    className="flex items-center justify-between text-xs tabular-nums"
                                  >
                                    <span>
                                      {slotOption} slot{slotOption > 1 ? 's' : ''}/hr ({mins}m)
                                    </span>
                                    {isSelected && (
                                      <Check className="h-3.5 w-3.5 text-emerald-700" />
                                    )}
                                  </DropdownMenuItem>
                                );
                              })}
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </div>

                        {/* Day Columns for This Hour */}
                        <div
                          className="flex-1 grid"
                          style={{
                            gridTemplateColumns: `repeat(${visibleColCount}, minmax(0, 1fr))`,
                          }}
                        >
                          {visibleDates.map((date, index) => {
                            const todayCol = isToday(date);
                            const showNowLine = todayCol && isCurrentHour;
                            const nowOffsetPct = (now.getMinutes() / 60) * 100;
                            return (
                              <div
                                key={date.toISOString()}
                                className={cn(
                                  'relative grid',
                                  index < visibleColCount - 1 &&
                                    'border-r border-slate-300 dark:border-slate-700',
                                  todayCol && 'bg-emerald-50/25 dark:bg-emerald-950/10'
                                )}
                                style={{
                                  gridTemplateRows: `repeat(${slotsPerHour}, ${
                                    slotsPerHour === 1 ? '3.5rem' : slotsPerHour === 2 ? '2.25rem' : '2rem'
                                  })`,
                                }}
                              >
                                {showNowLine && (
                                  <div
                                    aria-hidden="true"
                                    className="pointer-events-none absolute left-0 right-0 z-20 flex items-center"
                                    style={{ top: `${nowOffsetPct}%` }}
                                  >
                                    <span className="-ml-1 h-2 w-2 rounded-full bg-emerald-600 shadow-sm" />
                                    <span className="h-[1.5px] flex-1 bg-emerald-600/75" />
                                  </div>
                                )}
                                {Array.from({ length: slotsPerHour }).map((_, slot) => (
                                  <TimeSlot
                                    key={slot}
                                    date={date}
                                    hour={hour}
                                    slot={slot}
                                    slotsPerHour={slotsPerHour}
                                    allEvents={filteredEvents}
                                    resolveAssignee={resolveAssignee}
                                    resolveCustomer={resolveCustomer}
                                    onDrop={handleDrop}
                                    onEdit={handleEditEvent}
                                    onDelete={setEventToDelete}
                                    onToggleComplete={handleToggleComplete}
                                    onUnschedule={handleUnschedule}
                                    onQuickAdd={handleQuickAdd}
                                    onQuickExpand={handleQuickExpand}
                                  />
                                ))}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </ScrollArea>
              </div>
            )}
          </div>

          {/* Collapsible Right-Hand Unscheduled Tasks Dock */}
          {isUnscheduledOpen && (
            <UnscheduledPanel
              tasks={unscheduledTasks}
              resolveAssignee={resolveAssignee}
              resolveCustomer={resolveCustomer}
              onEdit={handleEditEvent}
              onToggleComplete={handleToggleComplete}
              onUnschedule={handleUnschedule}
              onCollapse={() => handleToggleUnscheduled(false)}
              onScheduleNew={() => setIsAddDialogOpen(true)}
            />
          )}
        </div>
      </div>

      <ActivityFormDialog
        open={isAddDialogOpen}
        onOpenChange={setIsAddDialogOpen}
        onSaved={() => loadEvents(true)}
      />

      <AlertDialog
        open={!!eventToDelete}
        onOpenChange={(open) => {
          if (!open) setEventToDelete(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Are you sure?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete the event &ldquo;{eventToDelete?.title}&rdquo;.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleConfirmDelete}
              className="bg-destructive hover:bg-destructive/90"
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
