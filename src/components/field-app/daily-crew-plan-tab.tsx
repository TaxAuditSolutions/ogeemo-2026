'use client';

import React, { useMemo, useState } from 'react';
import { addDays, format, isBefore, isSameDay, startOfDay } from 'date-fns';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  ExternalLink,
  LoaderCircle,
  MapPin,
  Pencil,
  Plus,
  UserCheck,
  UserMinus,
} from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { OgeemoIcon } from '@/components/icons/ogeemo-icons';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { cn } from '@/lib/utils';
import type { Event as TaskEvent, Project } from '@/types/calendar-types';
import type { Contact } from '@/services/contact-service';
import {
  updateJobVisit,
  type JobVisit,
  type WorkOrder,
} from '@/core/accounting-service';
import { addTask, updateTask } from '@/services/project-service';
import {
  combineDateStringAndTime,
  detectOverlappingTaskIds,
  formatContactAddress,
  resolveCrewForIds,
  toTimeInputValue,
  type CrewMemberOption,
  type UnifiedFieldTask,
} from '@/lib/field-app-helpers';

export interface DailyCrewPlanTabProps {
  tasks: TaskEvent[];
  workOrders: WorkOrder[];
  jobVisits: JobVisit[];
  crewOptions: CrewMemberOption[];
  contacts: Contact[];
  projects: Project[];
  currentUserId: string;
  onRefresh: () => Promise<void>;
  onOpenWorkOrder: (workOrderId: string) => void;
  onCreateWorkOrder: () => void;
}

const UNASSIGNED_VALUE = '__unassigned__';
const NONE_VALUE = '__none__';

export function DailyCrewPlanTab({
  tasks,
  workOrders,
  jobVisits,
  crewOptions,
  contacts,
  projects,
  currentUserId,
  onRefresh,
  onOpenWorkOrder,
  onCreateWorkOrder,
}: DailyCrewPlanTabProps) {
  const { toast } = useToast();

  const [selectedDateStr, setSelectedDateStr] = useState<string>(() => format(new Date(), 'yyyy-MM-dd'));
  const [employeeFilter, setEmployeeFilter] = useState<string>('all');
  const [queueFilter, setQueueFilter] = useState<'all' | 'work-order' | 'unfinished-past'>('all');

  // Create New Task dialog
  const [isNewTaskOpen, setIsNewTaskOpen] = useState(false);
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [newTaskWorkOrderId, setNewTaskWorkOrderId] = useState<string>(NONE_VALUE);
  const [newTaskContactId, setNewTaskContactId] = useState<string>(NONE_VALUE);
  const [newTaskProjectId, setNewTaskProjectId] = useState<string>(NONE_VALUE);
  const [newTaskLocation, setNewTaskLocation] = useState('');
  const [newTaskCrewKey, setNewTaskCrewKey] = useState<string>(UNASSIGNED_VALUE);
  const [newTaskScheduleEnabled, setNewTaskScheduleEnabled] = useState(true);
  const [newTaskDate, setNewTaskDate] = useState(() => format(new Date(), 'yyyy-MM-dd'));
  const [newTaskStartTime, setNewTaskStartTime] = useState('08:00');
  const [newTaskEndTime, setNewTaskEndTime] = useState('09:30');
  const [newTaskNotes, setNewTaskNotes] = useState('');
  const [isCreatingTask, setIsCreatingTask] = useState(false);

  // Edit / Assign / Reschedule dialog
  const [editingItem, setEditingItem] = useState<UnifiedFieldTask | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editLocation, setEditLocation] = useState('');
  const [editCrewKey, setEditCrewKey] = useState<string>(UNASSIGNED_VALUE);
  const [editScheduleEnabled, setEditScheduleEnabled] = useState(true);
  const [editDate, setEditDate] = useState(() => format(new Date(), 'yyyy-MM-dd'));
  const [editStartTime, setEditStartTime] = useState('08:00');
  const [editEndTime, setEditEndTime] = useState('09:30');
  const [editStatus, setEditStatus] = useState<'todo' | 'inProgress' | 'done'>('todo');
  const [editNotes, setEditNotes] = useState('');
  const [isSavingEdit, setIsSavingEdit] = useState(false);

  // Inspect single employee workday dialog
  const [inspectedCrewKey, setInspectedCrewKey] = useState<string | null>(null);
  const [busyTaskId, setBusyTaskId] = useState<string | null>(null);

  const selectedDate = useMemo(
    () => combineDateStringAndTime(selectedDateStr, '12:00'),
    [selectedDateStr],
  );

  const contactsMap = useMemo(() => {
    const map: Record<string, Contact> = {};
    contacts.forEach((c) => {
      map[c.id] = c;
    });
    return map;
  }, [contacts]);

  const workOrderById = useMemo(() => {
    const map = new Map<string, WorkOrder>();
    workOrders.forEach((wo) => map.set(wo.id, wo));
    return map;
  }, [workOrders]);

  const openWorkOrders = useMemo(
    () => workOrders.filter((wo) => wo.status !== 'completed' && wo.status !== 'cancelled' && wo.status !== 'archived'),
    [workOrders],
  );

  // Normalize unified tasks + legacy job visits into a single operational model
  const allUnifiedItems = useMemo<UnifiedFieldTask[]>(() => {
    const result: UnifiedFieldTask[] = [];
    const workOrderIdsWithTasks = new Set<string>();

    for (const task of tasks) {
      const wo = task.workOrderId ? workOrderById.get(task.workOrderId) ?? null : null;
      if (wo && (wo.status === 'cancelled' || wo.status === 'archived')) continue;
      if (wo) workOrderIdsWithTasks.add(wo.id);

      const contactId = task.contactId || wo?.contactId || null;
      const contact = contactId ? contactsMap[contactId] ?? null : null;
      const worksite =
        task.locationName?.trim() ||
        (wo?.workType === 'internal' ? wo.locationName?.trim() || 'Main yard' : '') ||
        wo?.companyName ||
        contact?.businessName ||
        contact?.name ||
        wo?.title ||
        'General task';
      const address =
        (wo?.locationName && wo.locationName.trim() !== worksite ? wo.locationName.trim() : '') ||
        formatContactAddress(contact) ||
        '';

      const assigneeIds = Array.from(
        new Set([
          ...(task.workerId ? [task.workerId] : []),
          ...(Array.isArray(task.assignedEmployeeIds) ? task.assignedEmployeeIds : []),
        ]),
      );
      const crew = resolveCrewForIds(crewOptions, assigneeIds, task.assignedWorkerName);

      result.push({
        id: task.id,
        source: 'task',
        title: task.title || 'Untitled task',
        worksite,
        address,
        workOrderId: wo?.id ?? task.workOrderId ?? null,
        workOrderNumber: wo?.workOrderNumber ?? null,
        projectId: task.projectId ?? wo?.projectId ?? null,
        contactId,
        scheduledStart: task.start ? new Date(task.start) : null,
        scheduledEnd: task.end ? new Date(task.end) : null,
        routeOrder: typeof task.routeOrder === 'number' ? task.routeOrder : 9999,
        status: task.status === 'done' ? 'done' : task.status === 'inProgress' ? 'inProgress' : 'todo',
        assignedEmployeeIds: assigneeIds,
        assignedWorkerName: crew?.label || task.assignedWorkerName || '',
        notes: task.notes || task.description || '',
        accessNotes: wo?.accessNotes || '',
        problemNote: task.problemNote || '',
        rawTask: task,
        workOrder: wo,
      });
    }

    // Include legacy JobVisits that aren't already represented by unified tasks on their work order
    for (const visit of jobVisits) {
      if (visit.status === 'cancelled') continue;
      const wo = workOrderById.get(visit.workOrderId);
      if (!wo || wo.status === 'cancelled' || wo.status === 'archived') continue;
      if (workOrderIdsWithTasks.has(wo.id)) continue;

      const contact = wo.contactId ? contactsMap[wo.contactId] ?? null : null;
      const worksite =
        wo.workType === 'internal'
          ? wo.locationName?.trim() || 'Main yard'
          : wo.companyName || contact?.businessName || contact?.name || wo.title || 'Worksite';
      const address = wo.locationName?.trim() || formatContactAddress(contact) || '';
      const assigneeIds =
        visit.assignedEmployeeIds && visit.assignedEmployeeIds.length > 0
          ? visit.assignedEmployeeIds
          : wo.assignedEmployeeIds || [];
      const crew = resolveCrewForIds(crewOptions, assigneeIds, wo.assignedWorkerName);

      result.push({
        id: `visit:${visit.id}`,
        source: 'visit',
        title: visit.title || wo.title || 'Scheduled visit',
        worksite,
        address,
        workOrderId: wo.id,
        workOrderNumber: wo.workOrderNumber,
        projectId: wo.projectId ?? null,
        contactId: wo.contactId || null,
        scheduledStart: visit.scheduledStart ? new Date(visit.scheduledStart) : null,
        scheduledEnd: visit.scheduledEnd ? new Date(visit.scheduledEnd) : null,
        routeOrder: 9999,
        status:
          visit.status === 'completed' || wo.status === 'completed'
            ? 'done'
            : visit.status === 'in_progress'
              ? 'inProgress'
              : 'todo',
        assignedEmployeeIds: assigneeIds,
        assignedWorkerName: crew?.label || wo.assignedWorkerName || '',
        notes: visit.notes || wo.notes || '',
        accessNotes: wo.accessNotes || '',
        problemNote: '',
        rawVisit: visit,
        workOrder: wo,
      });
    }

    return result;
  }, [contactsMap, crewOptions, jobVisits, tasks, workOrderById]);

  const sortDayTasks = (a: UnifiedFieldTask, b: UnifiedFieldTask) => {
    if (a.routeOrder !== b.routeOrder) return a.routeOrder - b.routeOrder;
    const aTime = a.scheduledStart ? a.scheduledStart.getTime() : Number.MAX_SAFE_INTEGER;
    const bTime = b.scheduledStart ? b.scheduledStart.getTime() : Number.MAX_SAFE_INTEGER;
    if (aTime !== bTime) return aTime - bTime;
    return a.title.localeCompare(b.title);
  };

  // Tasks scheduled on selectedDate, grouped by employee
  const { crewSchedules, dayConflictIds, dayScheduledCount, dayUnfinishedCount } = useMemo(() => {
    const todayStart = startOfDay(new Date());
    const isSelectedPastOrToday = !isBefore(todayStart, startOfDay(selectedDate));

    const scheduledOnDay = allUnifiedItems.filter(
      (item) => item.scheduledStart && isSameDay(item.scheduledStart, selectedDate),
    );

    const byCrewKey = new Map<string, { crew: CrewMemberOption | null; name: string; items: UnifiedFieldTask[] }>();

    for (const item of scheduledOnDay) {
      const crew = resolveCrewForIds(crewOptions, item.assignedEmployeeIds, item.assignedWorkerName);
      const key = crew ? crew.key : item.assignedWorkerName ? `name:${item.assignedWorkerName}` : UNASSIGNED_VALUE;
      const name = crew?.label || item.assignedWorkerName || 'Unassigned (scheduled)';
      if (employeeFilter !== 'all' && key !== employeeFilter) continue;

      const bucket = byCrewKey.get(key) || { crew, name, items: [] };
      bucket.items.push(item);
      byCrewKey.set(key, bucket);
    }

    // If a specific employee is selected in filter and has zero tasks today, still show their card cleanly
    if (employeeFilter !== 'all' && !byCrewKey.has(employeeFilter)) {
      const matched = crewOptions.find((c) => c.key === employeeFilter) || null;
      if (matched) {
        byCrewKey.set(matched.key, { crew: matched, name: matched.label, items: [] });
      }
    }

    const conflictIds = new Set<string>();
    const schedules = Array.from(byCrewKey.entries())
      .map(([key, bucket]) => {
        const sorted = [...bucket.items].sort(sortDayTasks);
        const overlaps = key === UNASSIGNED_VALUE ? new Set<string>() : detectOverlappingTaskIds(sorted);
        overlaps.forEach((id) => conflictIds.add(id));
        const completedCount = sorted.filter((i) => i.status === 'done').length;
        const unfinishedCount = isSelectedPastOrToday
          ? sorted.filter((i) => i.status !== 'done').length
          : 0;
        return {
          key,
          crew: bucket.crew,
          name: bucket.name,
          items: sorted,
          conflictIds: overlaps,
          completedCount,
          unfinishedCount,
        };
      })
      .sort((a, b) => {
        if (a.key === UNASSIGNED_VALUE) return 1;
        if (b.key === UNASSIGNED_VALUE) return -1;
        return a.name.localeCompare(b.name);
      });

    const totalScheduled = schedules.reduce((sum, s) => sum + s.items.length, 0);
    const totalUnfinished = schedules.reduce((sum, s) => sum + s.unfinishedCount, 0);

    return {
      crewSchedules: schedules,
      dayConflictIds: conflictIds,
      dayScheduledCount: totalScheduled,
      dayUnfinishedCount: totalUnfinished,
    };
  }, [allUnifiedItems, crewOptions, employeeFilter, selectedDate]);

  // Unassigned, unscheduled, or unfinished past tasks queue
  const unassignedAndUnscheduled = useMemo(() => {
    const todayStart = startOfDay(new Date());
    return allUnifiedItems
      .filter((item) => {
        if (item.status === 'done') return false;
        const isUnassigned = item.assignedEmployeeIds.length === 0 && !item.assignedWorkerName;
        const isUnscheduled = !item.scheduledStart;
        const isUnfinishedPast = Boolean(item.scheduledStart && isBefore(item.scheduledStart, todayStart));

        if (queueFilter === 'work-order') {
          return Boolean(item.workOrderId) && (isUnassigned || isUnscheduled || isUnfinishedPast);
        }
        if (queueFilter === 'unfinished-past') {
          return isUnfinishedPast;
        }
        return isUnassigned || isUnscheduled || isUnfinishedPast;
      })
      .sort((a, b) => {
        // Prioritize work-order field tasks, then newest/scheduled
        const aWo = a.workOrderId ? 0 : 1;
        const bWo = b.workOrderId ? 0 : 1;
        if (aWo !== bWo) return aWo - bWo;
        return a.title.localeCompare(b.title);
      });
  }, [allUnifiedItems, queueFilter]);

  const handleShiftDay = (delta: number) => {
    const next = addDays(selectedDate, delta);
    setSelectedDateStr(format(next, 'yyyy-MM-dd'));
  };

  const handleOpenNewTask = () => {
    setNewTaskTitle('');
    setNewTaskWorkOrderId(NONE_VALUE);
    setNewTaskContactId(NONE_VALUE);
    setNewTaskProjectId(NONE_VALUE);
    setNewTaskLocation('');
    setNewTaskCrewKey(employeeFilter !== 'all' ? employeeFilter : UNASSIGNED_VALUE);
    setNewTaskScheduleEnabled(true);
    setNewTaskDate(selectedDateStr);
    setNewTaskStartTime('08:00');
    setNewTaskEndTime('09:30');
    setNewTaskNotes('');
    setIsNewTaskOpen(true);
  };

  const handleNewTaskWorkOrderChange = (woId: string) => {
    setNewTaskWorkOrderId(woId);
    if (woId === NONE_VALUE) return;
    const wo = workOrderById.get(woId);
    if (!wo) return;
    if (wo.contactId) setNewTaskContactId(wo.contactId);
    if (wo.projectId) setNewTaskProjectId(wo.projectId);
    const contact = wo.contactId ? contactsMap[wo.contactId] : null;
    const derivedSite =
      wo.workType === 'internal'
        ? wo.locationName || 'Main yard'
        : wo.companyName || contact?.businessName || contact?.name || wo.locationName || '';
    if (derivedSite) setNewTaskLocation(derivedSite);
  };

  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTaskTitle.trim()) {
      toast({ variant: 'destructive', title: 'Task description required', description: 'Enter what work needs to be done.' });
      return;
    }

    let startDt: Date | undefined;
    let endDt: Date | undefined;
    if (newTaskScheduleEnabled) {
      startDt = combineDateStringAndTime(newTaskDate, newTaskStartTime);
      endDt = combineDateStringAndTime(newTaskDate, newTaskEndTime);
      if (endDt <= startDt) {
        toast({ variant: 'destructive', title: 'Invalid time window', description: 'End time must be after start time.' });
        return;
      }
    }

    const selectedCrew = newTaskCrewKey !== UNASSIGNED_VALUE
      ? crewOptions.find((c) => c.key === newTaskCrewKey) ?? null
      : null;

    setIsCreatingTask(true);
    try {
      await addTask({
        title: newTaskTitle.trim(),
        notes: newTaskNotes.trim(),
        description: newTaskNotes.trim(),
        status: 'todo',
        position: 0,
        userId: currentUserId,
        workOrderId: newTaskWorkOrderId !== NONE_VALUE ? newTaskWorkOrderId : null,
        contactId: newTaskContactId !== NONE_VALUE ? newTaskContactId : null,
        projectId: newTaskProjectId !== NONE_VALUE ? newTaskProjectId : null,
        locationName: newTaskLocation.trim() || undefined,
        workerId: selectedCrew?.key ?? null,
        assignedEmployeeIds: selectedCrew ? selectedCrew.ids : [],
        assignedWorkerName: selectedCrew?.label,
        start: startDt,
        end: endDt,
        isScheduled: Boolean(startDt),
        activityType: 'task',
      });

      setIsNewTaskOpen(false);
      await onRefresh();
      toast({
        title: 'Task created',
        description: selectedCrew
          ? `"${newTaskTitle.trim()}" assigned to ${selectedCrew.label} and synced across Ogeemo.`
          : `"${newTaskTitle.trim()}" added to the unassigned queue.`,
      });
    } catch (error: any) {
      toast({
        variant: 'destructive',
        title: 'Could not create task',
        description: error?.message || 'Please try again.',
      });
    } finally {
      setIsCreatingTask(false);
    }
  };

  const handleOpenEditItem = (item: UnifiedFieldTask, defaultToSelectedDay = false) => {
    setEditingItem(item);
    setEditTitle(item.title);
    setEditLocation(item.worksite !== 'General task' ? item.worksite : '');
    const crew = resolveCrewForIds(crewOptions, item.assignedEmployeeIds, item.assignedWorkerName);
    setEditCrewKey(crew?.key ?? UNASSIGNED_VALUE);

    const hasSchedule = Boolean(item.scheduledStart);
    setEditScheduleEnabled(hasSchedule || defaultToSelectedDay);
    if (item.scheduledStart) {
      setEditDate(format(item.scheduledStart, 'yyyy-MM-dd'));
      setEditStartTime(toTimeInputValue(item.scheduledStart));
      setEditEndTime(
        item.scheduledEnd
          ? toTimeInputValue(item.scheduledEnd)
          : toTimeInputValue(new Date(item.scheduledStart.getTime() + 60 * 60 * 1000)),
      );
    } else {
      setEditDate(selectedDateStr);
      setEditStartTime('08:00');
      setEditEndTime('09:30');
    }
    setEditStatus(item.status);
    setEditNotes(item.notes || '');
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingItem) return;
    if (!editTitle.trim()) {
      toast({ variant: 'destructive', title: 'Task description required' });
      return;
    }

    let startDt: Date | null = null;
    let endDt: Date | null = null;
    if (editScheduleEnabled) {
      startDt = combineDateStringAndTime(editDate, editStartTime);
      endDt = combineDateStringAndTime(editDate, editEndTime);
      if (endDt <= startDt) {
        toast({ variant: 'destructive', title: 'Invalid time window', description: 'End time must be after start time.' });
        return;
      }
    }

    const selectedCrew = editCrewKey !== UNASSIGNED_VALUE
      ? crewOptions.find((c) => c.key === editCrewKey) ?? null
      : null;

    setIsSavingEdit(true);
    try {
      if (editingItem.source === 'task' && editingItem.rawTask) {
        await updateTask(editingItem.rawTask.id, {
          title: editTitle.trim(),
          locationName: editLocation.trim() || undefined,
          workerId: selectedCrew?.key ?? null,
          assignedEmployeeIds: selectedCrew ? selectedCrew.ids : [],
          assignedWorkerName: selectedCrew?.label ?? '',
          start: startDt as any,
          end: endDt as any,
          isScheduled: Boolean(startDt),
          status: editStatus,
          notes: editNotes.trim(),
        });
      } else if (editingItem.source === 'visit' && editingItem.rawVisit) {
        await updateJobVisit(editingItem.rawVisit.id, {
          title: editTitle.trim(),
          assignedEmployeeIds: selectedCrew ? selectedCrew.ids : [],
          scheduledStart: startDt ?? undefined,
          scheduledEnd: endDt ?? undefined,
          status: editStatus === 'done' ? 'completed' : editStatus === 'inProgress' ? 'in_progress' : 'scheduled',
          notes: editNotes.trim(),
        });
      }

      setEditingItem(null);
      await onRefresh();
      toast({
        title: 'Schedule updated',
        description: selectedCrew
          ? `"${editTitle.trim()}" updated for ${selectedCrew.label}.`
          : `"${editTitle.trim()}" updated.`,
      });
    } catch (error: any) {
      toast({
        variant: 'destructive',
        title: 'Could not update task',
        description: error?.message || 'Please try again.',
      });
    } finally {
      setIsSavingEdit(false);
    }
  };

  const handleToggleComplete = async (item: UnifiedFieldTask) => {
    setBusyTaskId(item.id);
    try {
      const nextDone = item.status !== 'done';
      if (item.source === 'task' && item.rawTask) {
        await updateTask(item.rawTask.id, { status: nextDone ? 'done' : 'todo' });
      } else if (item.source === 'visit' && item.rawVisit) {
        await updateJobVisit(item.rawVisit.id, { status: nextDone ? 'completed' : 'scheduled' });
      }
      await onRefresh();
    } catch (error: any) {
      toast({ variant: 'destructive', title: 'Could not update status', description: error?.message });
    } finally {
      setBusyTaskId(null);
    }
  };

  const handleReorder = async (items: UnifiedFieldTask[], index: number, direction: -1 | 1) => {
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= items.length) return;
    const current = items[index];
    const swapWith = items[targetIdx];
    if (current.source !== 'task' || swapWith.source !== 'task') {
      toast({
        title: 'Order applies to scheduled tasks',
        description: 'Adjust the scheduled time to reorder legacy visits.',
      });
      return;
    }

    setBusyTaskId(current.id);
    try {
      // Assign explicit contiguous routeOrder numbers across all task items in this day
      const reordered = [...items];
      const [moved] = reordered.splice(index, 1);
      reordered.splice(targetIdx, 0, moved);

      await Promise.all(
        reordered
          .map((item, idx) => ({ item, order: idx + 1 }))
          .filter(({ item }) => item.source === 'task' && item.rawTask)
          .map(({ item, order }) => updateTask(item.rawTask!.id, { routeOrder: order })),
      );
      await onRefresh();
    } catch (error: any) {
      toast({ variant: 'destructive', title: 'Could not reorder tasks', description: error?.message });
    } finally {
      setBusyTaskId(null);
    }
  };

  const inspectedSchedule = useMemo(
    () => crewSchedules.find((s) => s.key === inspectedCrewKey) ?? null,
    [crewSchedules, inspectedCrewKey],
  );

  return (
    <div className="space-y-5">
      {/* Top Toolbar: Date Navigation + Employee Filter + Primary Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-3 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950 p-0.5">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => handleShiftDay(-1)}
              className="h-8 w-8 text-slate-600 hover:text-slate-900"
              aria-label="Previous day"
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setSelectedDateStr(format(new Date(), 'yyyy-MM-dd'))}
              className="h-8 px-2.5 text-xs font-semibold text-[#0c6b53] dark:text-emerald-400"
            >
              Today
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => handleShiftDay(1)}
              className="h-8 w-8 text-slate-600 hover:text-slate-900"
              aria-label="Next day"
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>

          <Input
            type="date"
            value={selectedDateStr}
            onChange={(e) => e.target.value && setSelectedDateStr(e.target.value)}
            className="h-9 w-[158px] text-sm tabular-nums"
          />

          <span className="hidden md:inline text-sm font-semibold text-slate-800 dark:text-slate-200 pl-1">
            {format(selectedDate, 'EEEE, MMMM d, yyyy')}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Select value={employeeFilter} onValueChange={setEmployeeFilter}>
            <SelectTrigger className="h-9 w-[175px] text-sm">
              <SelectValue placeholder="All crew" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All crew members</SelectItem>
              {crewOptions.map((c) => (
                <SelectItem key={c.key} value={c.key}>
                  {c.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleOpenNewTask}
            className="h-9 border-slate-300 dark:border-slate-700 font-semibold text-slate-700 dark:text-slate-200 hover:border-[#0c6b53] hover:text-[#0c6b53]"
          >
            <Plus className="mr-1.5 h-4 w-4" />
            New task
          </Button>

          <Button
            type="button"
            size="sm"
            onClick={onCreateWorkOrder}
            className="h-9 bg-[#0c6b53] hover:bg-[#095541] text-white font-semibold"
          >
            <Plus className="mr-1.5 h-4 w-4" />
            New work order
          </Button>
        </div>
      </div>

      {/* Flat Single-Elevation Day Overview Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-5 divide-y sm:divide-y-0 sm:divide-x divide-slate-200/80 dark:divide-slate-800 rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
        <div className="px-4 py-3.5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Scheduled tasks</p>
          <p className="mt-1 text-xl font-bold text-slate-900 dark:text-slate-100 tabular-nums">{dayScheduledCount}</p>
        </div>
        <div className="px-4 py-3.5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Crew scheduled</p>
          <p className="mt-1 text-xl font-bold text-slate-900 dark:text-slate-100 tabular-nums">
            {crewSchedules.filter((s) => s.key !== UNASSIGNED_VALUE && s.items.length > 0).length}
          </p>
        </div>
        <div className="px-4 py-3.5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Unassigned / unscheduled</p>
          <p className="mt-1 text-xl font-bold text-slate-900 dark:text-slate-100 tabular-nums">
            {unassignedAndUnscheduled.length}
          </p>
        </div>
        <div className="px-4 py-3.5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Time conflicts</p>
          <p
            className={cn(
              'mt-1 text-xl font-bold tabular-nums',
              dayConflictIds.size > 0 ? 'text-amber-700 dark:text-amber-400' : 'text-slate-900 dark:text-slate-100',
            )}
          >
            {dayConflictIds.size}
          </p>
        </div>
        <div className="col-span-2 sm:col-span-1 px-4 py-3.5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Unfinished work</p>
          <p
            className={cn(
              'mt-1 text-xl font-bold tabular-nums',
              dayUnfinishedCount > 0 ? 'text-amber-700 dark:text-amber-400' : 'text-[#0c6b53] dark:text-emerald-400',
            )}
          >
            {dayUnfinishedCount}
          </p>
        </div>
      </div>

      {/* Main Two-Column Dispatch Layout */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Left/Main (8 cols): Employee Workday Schedules */}
        <div className="lg:col-span-8 space-y-4">
          {crewSchedules.length === 0 ? (
            <div className="rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 px-6 py-12 text-center space-y-3 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
              <CalendarDays className="mx-auto h-9 w-9 text-slate-300 dark:text-slate-600" />
              <div>
                <p className="text-base font-semibold text-slate-800 dark:text-slate-100">
                  No crew work scheduled for {format(selectedDate, 'EEEE, MMM d')}
                </p>
                <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                  Assign tasks from the queue on the right, or create a new task or work order to build today&apos;s crew plan.
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                <Button type="button" variant="outline" size="sm" onClick={handleOpenNewTask}>
                  <Plus className="mr-1.5 h-4 w-4" />
                  Create task
                </Button>
                <Button
                  type="button"
                  size="sm"
                  onClick={onCreateWorkOrder}
                  className="bg-[#0c6b53] hover:bg-[#095541] text-white"
                >
                  <Plus className="mr-1.5 h-4 w-4" />
                  Create work order
                </Button>
              </div>
            </div>
          ) : (
            crewSchedules.map((schedule) => (
              <section
                key={schedule.key}
                className="rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.03)] overflow-hidden"
              >
                {/* Employee Card Header */}
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 px-5 py-3.5">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#eef5f2] dark:bg-emerald-950/50">
                      <OgeemoIcon name="employees" className="h-5 w-5" framed={false} />
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 truncate">
                          {schedule.name}
                        </h3>
                        <span className="text-xs font-medium text-slate-500 dark:text-slate-400 tabular-nums">
                          {schedule.completedCount} of {schedule.items.length} done
                        </span>
                        {schedule.conflictIds.size > 0 && (
                          <span className="inline-flex items-center gap-1 rounded-md bg-[#fff3d6] dark:bg-amber-950/60 px-2 py-0.5 text-xs font-semibold text-amber-800 dark:text-amber-300">
                            <AlertTriangle className="h-3 w-3" />
                            Schedule overlap
                          </span>
                        )}
                      </div>
                      {schedule.crew?.subtitle && (
                        <p className="text-xs text-slate-500 dark:text-slate-400 truncate">{schedule.crew.subtitle}</p>
                      )}
                    </div>
                  </div>

                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setInspectedCrewKey(schedule.key)}
                    className="h-8 text-xs font-medium text-slate-700 dark:text-slate-200"
                  >
                    View workday
                  </Button>
                </div>

                {/* Employee Task Rows */}
                {schedule.items.length === 0 ? (
                  <p className="px-5 py-6 text-sm text-slate-500 dark:text-slate-400">
                    No tasks scheduled for {schedule.name} on {format(selectedDate, 'MMM d')}.
                  </p>
                ) : (
                  <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                    {schedule.items.map((item, idx) => {
                      const hasConflict = schedule.conflictIds.has(item.id);
                      const isDone = item.status === 'done';
                      return (
                        <div
                          key={item.id}
                          className={cn(
                            'flex flex-col sm:flex-row sm:items-center gap-3 px-5 py-3.5 transition-colors',
                            hasConflict && 'bg-[#fffaf0] dark:bg-amber-950/15',
                          )}
                        >
                          <span className="w-7 shrink-0 text-sm font-semibold text-slate-400 tabular-nums">
                            {String(idx + 1).padStart(2, '0')}
                          </span>

                          <div className="min-w-0 flex-1 space-y-0.5">
                            <div className="flex flex-wrap items-center gap-2">
                              <span
                                className={cn(
                                  'text-sm font-semibold',
                                  isDone
                                    ? 'line-through text-slate-400 dark:text-slate-500'
                                    : 'text-slate-900 dark:text-slate-100',
                                )}
                              >
                                {item.title}
                              </span>
                              {item.workOrderId && item.workOrderNumber && (
                                <button
                                  type="button"
                                  onClick={() => onOpenWorkOrder(item.workOrderId!)}
                                  className="inline-flex items-center gap-0.5 text-xs font-medium text-[#0c6b53] hover:underline dark:text-emerald-400"
                                >
                                  {item.workOrderNumber}
                                  <ExternalLink className="h-3 w-3" />
                                </button>
                              )}
                              {hasConflict && (
                                <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700 dark:text-amber-400">
                                  <AlertTriangle className="h-3 w-3" />
                                  Overlap
                                </span>
                              )}
                              {item.problemNote && (
                                <span className="inline-flex items-center gap-1 rounded bg-amber-100/80 dark:bg-amber-950/60 px-1.5 py-0.5 text-[11px] font-semibold text-amber-800 dark:text-amber-300">
                                  Issue flagged
                                </span>
                              )}
                            </div>

                            <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400">
                              <span className="inline-flex items-center gap-1 font-medium text-slate-600 dark:text-slate-300">
                                <MapPin className="h-3 w-3 text-[#0c6b53]" />
                                {item.worksite}
                                {item.address ? ` · ${item.address}` : ''}
                              </span>
                              <span className="inline-flex items-center gap-1 tabular-nums">
                                <Clock className="h-3 w-3 text-slate-400" />
                                {item.scheduledStart
                                  ? `${format(item.scheduledStart, 'h:mm a')}${item.scheduledEnd ? ` – ${format(item.scheduledEnd, 'h:mm a')}` : ''}`
                                  : 'Flexible'}
                              </span>
                            </div>
                          </div>

                          {/* Row Controls */}
                          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                            {isDone ? (
                              <span className="inline-flex items-center gap-1 rounded-full bg-[#e6f4ee] dark:bg-emerald-950/50 px-2.5 py-0.5 text-xs font-semibold text-[#0c6b53] dark:text-emerald-300">
                                Completed
                              </span>
                            ) : (
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                disabled={busyTaskId === item.id}
                                onClick={() => void handleToggleComplete(item)}
                                className="h-7 px-2 text-xs text-slate-600 hover:text-[#0c6b53]"
                                title="Mark complete"
                              >
                                {busyTaskId === item.id ? (
                                  <LoaderCircle className="h-3.5 w-3.5 animate-spin" />
                                ) : (
                                  <Check className="h-3.5 w-3.5" />
                                )}
                              </Button>
                            )}

                            <div className="inline-flex items-center">
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                disabled={idx === 0 || busyTaskId === item.id}
                                onClick={() => void handleReorder(schedule.items, idx, -1)}
                                className="h-7 w-7 text-slate-400 hover:text-slate-700"
                                title="Move earlier in sequence"
                              >
                                <ArrowUp className="h-3.5 w-3.5" />
                              </Button>
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                disabled={idx === schedule.items.length - 1 || busyTaskId === item.id}
                                onClick={() => void handleReorder(schedule.items, idx, 1)}
                                className="h-7 w-7 text-slate-400 hover:text-slate-700"
                                title="Move later in sequence"
                              >
                                <ArrowDown className="h-3.5 w-3.5" />
                              </Button>
                            </div>

                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => handleOpenEditItem(item)}
                              className="h-7 px-2.5 text-xs font-medium"
                            >
                              <Pencil className="mr-1 h-3 w-3" />
                              Edit
                            </Button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            ))
          )}
        </div>

        {/* Right (4 cols): Unassigned & Unscheduled Queue */}
        <aside className="lg:col-span-4 space-y-3">
          <section className="rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.03)] overflow-hidden">
            <div className="border-b border-slate-100 dark:border-slate-800 px-4 py-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  Unassigned &amp; unscheduled
                </h3>
                <span className="rounded-full bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-xs font-semibold text-slate-700 dark:text-slate-300 tabular-nums">
                  {unassignedAndUnscheduled.length}
                </span>
              </div>

              <div className="flex items-center gap-1 rounded-lg bg-slate-100/80 dark:bg-slate-950 p-0.5 text-xs">
                {(
                  [
                    ['all', 'All'],
                    ['work-order', 'Work orders'],
                    ['unfinished-past', 'Past unfinished'],
                  ] as const
                ).map(([val, label]) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setQueueFilter(val)}
                    className={cn(
                      'flex-1 rounded-md px-2 py-1 font-medium transition-colors',
                      queueFilter === val
                        ? 'bg-white dark:bg-slate-800 text-[#0c6b53] dark:text-emerald-300 shadow-2xs'
                        : 'text-slate-500 hover:text-slate-800 dark:text-slate-400',
                    )}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {unassignedAndUnscheduled.length === 0 ? (
              <div className="px-4 py-8 text-center space-y-1">
                <CheckCircle2 className="mx-auto h-6 w-6 text-[#0c6b53]/70" />
                <p className="text-sm font-medium text-slate-700 dark:text-slate-200">Queue is clear</p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  All open tasks are assigned and scheduled.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[620px] overflow-y-auto">
                {unassignedAndUnscheduled.map((item) => {
                  const isUnassigned = item.assignedEmployeeIds.length === 0 && !item.assignedWorkerName;
                  const isUnscheduled = !item.scheduledStart;
                  const isPastDue = Boolean(item.scheduledStart && isBefore(item.scheduledStart, startOfDay(new Date())));

                  return (
                    <div key={item.id} className="px-4 py-3 space-y-2 hover:bg-slate-50/70 dark:hover:bg-slate-800/30 transition-colors">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 leading-snug">
                            {item.title}
                          </p>
                          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 truncate">
                            {item.worksite}
                            {item.workOrderNumber ? ` · ${item.workOrderNumber}` : ''}
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-medium">
                          {isUnassigned && (
                            <span className="inline-flex items-center gap-1 rounded bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 text-slate-600 dark:text-slate-300">
                              <UserMinus className="h-3 w-3" /> Unassigned
                            </span>
                          )}
                          {isUnscheduled && (
                            <span className="inline-flex items-center gap-1 rounded bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 text-slate-600 dark:text-slate-300">
                              <Clock className="h-3 w-3" /> Unscheduled
                            </span>
                          )}
                          {isPastDue && item.scheduledStart && (
                            <span className="inline-flex items-center gap-1 rounded bg-[#fff3d6] dark:bg-amber-950/60 px-1.5 py-0.5 text-amber-800 dark:text-amber-300">
                              Unfinished ({format(item.scheduledStart, 'MMM d')})
                            </span>
                          )}
                        </div>

                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => handleOpenEditItem(item, true)}
                          className="h-7 px-2.5 text-xs font-semibold border-[#0c6b53]/40 text-[#0c6b53] hover:bg-[#eef5f2] dark:border-emerald-700 dark:text-emerald-300"
                        >
                          <UserCheck className="mr-1 h-3 w-3" />
                          Assign
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </aside>
      </div>

      {/* Create New Task Dialog (Unified Ogeemo Task) */}
      <Dialog open={isNewTaskOpen} onOpenChange={setIsNewTaskOpen}>
        <DialogContent className="sm:max-w-lg max-h-[92vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-slate-900 dark:text-slate-100">Create task</DialogTitle>
            <DialogDescription>
              Create a field task directly on the Daily Crew Plan. Changes sync automatically with Calendar, Action Manager, Projects, and Employee View.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={(e) => void handleCreateTask(e)} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="plan-new-title">Task description</Label>
              <Input
                id="plan-new-title"
                value={newTaskTitle}
                onChange={(e) => setNewTaskTitle(e.target.value)}
                placeholder="e.g. Check site access, Remove waste, Snow clearing"
                required
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="plan-new-wo">Work order (optional)</Label>
                <Select value={newTaskWorkOrderId} onValueChange={handleNewTaskWorkOrderChange}>
                  <SelectTrigger id="plan-new-wo">
                    <SelectValue placeholder="None" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={NONE_VALUE}>None (standalone task)</SelectItem>
                    {openWorkOrders.map((wo) => (
                      <SelectItem key={wo.id} value={wo.id}>
                        {wo.title} ({wo.workOrderNumber})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="plan-new-location">Worksite / location</Label>
                <Input
                  id="plan-new-location"
                  value={newTaskLocation}
                  onChange={(e) => setNewTaskLocation(e.target.value)}
                  placeholder="e.g. Main yard or Northgate Commercial"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="plan-new-project">Project (optional)</Label>
                <Select value={newTaskProjectId} onValueChange={setNewTaskProjectId}>
                  <SelectTrigger id="plan-new-project">
                    <SelectValue placeholder="No project" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={NONE_VALUE}>No project</SelectItem>
                    {projects.map((p) => (
                      <SelectItem key={p.id} value={p.id}>
                        {p.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="plan-new-crew">Assign employee</Label>
                <Select value={newTaskCrewKey} onValueChange={setNewTaskCrewKey}>
                  <SelectTrigger id="plan-new-crew">
                    <SelectValue placeholder="Leave unassigned" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={UNASSIGNED_VALUE}>Leave unassigned</SelectItem>
                    {crewOptions.map((c) => (
                      <SelectItem key={c.key} value={c.key}>
                        {c.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-3.5 space-y-3">
              <label className="flex items-center gap-2 text-sm font-medium text-slate-800 dark:text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={newTaskScheduleEnabled}
                  onChange={(e) => setNewTaskScheduleEnabled(e.target.checked)}
                  className="h-4 w-4 accent-[#0c6b53]"
                />
                Schedule date &amp; time now (uncheck to leave unscheduled)
              </label>

              {newTaskScheduleEnabled && (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div className="space-y-1">
                    <Label htmlFor="plan-new-date" className="text-xs">Date</Label>
                    <Input
                      id="plan-new-date"
                      type="date"
                      value={newTaskDate}
                      onChange={(e) => setNewTaskDate(e.target.value)}
                      className="tabular-nums"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="plan-new-start" className="text-xs">Start</Label>
                    <Input
                      id="plan-new-start"
                      type="time"
                      value={newTaskStartTime}
                      onChange={(e) => setNewTaskStartTime(e.target.value)}
                      className="tabular-nums"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="plan-new-end" className="text-xs">End</Label>
                    <Input
                      id="plan-new-end"
                      type="time"
                      value={newTaskEndTime}
                      onChange={(e) => setNewTaskEndTime(e.target.value)}
                      className="tabular-nums"
                    />
                  </div>
                </div>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="plan-new-notes">Instructions / notes (optional)</Label>
              <Textarea
                id="plan-new-notes"
                rows={2}
                value={newTaskNotes}
                onChange={(e) => setNewTaskNotes(e.target.value)}
                placeholder="Access code, materials, or special instructions…"
              />
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setIsNewTaskOpen(false)}>
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={isCreatingTask}
                className="bg-[#0c6b53] hover:bg-[#095541] text-white font-semibold"
              >
                {isCreatingTask && <LoaderCircle className="mr-1.5 h-4 w-4 animate-spin" />}
                Save task
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Edit / Assign / Reschedule Task Dialog */}
      <Dialog open={Boolean(editingItem)} onOpenChange={(open) => !open && setEditingItem(null)}>
        <DialogContent className="sm:max-w-lg max-h-[92vh] overflow-y-auto">
          {editingItem && (
            <>
              <DialogHeader>
                <DialogTitle className="text-slate-900 dark:text-slate-100">
                  Assign &amp; schedule task
                </DialogTitle>
                <DialogDescription>
                  Update assignment, schedule window, or status. Changes immediately reflect in Employee View and Calendar.
                </DialogDescription>
              </DialogHeader>

              <form onSubmit={(e) => void handleSaveEdit(e)} className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="edit-task-title">Task description</Label>
                  <Input
                    id="edit-task-title"
                    value={editTitle}
                    onChange={(e) => setEditTitle(e.target.value)}
                    required
                  />
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="edit-task-crew">Assigned employee</Label>
                    <Select value={editCrewKey} onValueChange={setEditCrewKey}>
                      <SelectTrigger id="edit-task-crew">
                        <SelectValue placeholder="Unassigned" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value={UNASSIGNED_VALUE}>Unassigned</SelectItem>
                        {crewOptions.map((c) => (
                          <SelectItem key={c.key} value={c.key}>
                            {c.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="edit-task-status">Status</Label>
                    <Select value={editStatus} onValueChange={(v) => setEditStatus(v as typeof editStatus)}>
                      <SelectTrigger id="edit-task-status">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="todo">Scheduled / Open</SelectItem>
                        <SelectItem value="inProgress">In progress</SelectItem>
                        <SelectItem value="done">Completed</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                {editingItem.source === 'task' && (
                  <div className="space-y-1.5">
                    <Label htmlFor="edit-task-location">Worksite / location</Label>
                    <Input
                      id="edit-task-location"
                      value={editLocation}
                      onChange={(e) => setEditLocation(e.target.value)}
                      placeholder="e.g. Main yard"
                    />
                  </div>
                )}

                <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-3.5 space-y-3">
                  <label className="flex items-center gap-2 text-sm font-medium text-slate-800 dark:text-slate-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={editScheduleEnabled}
                      onChange={(e) => setEditScheduleEnabled(e.target.checked)}
                      className="h-4 w-4 accent-[#0c6b53]"
                    />
                    Scheduled on a date &amp; time
                  </label>

                  {editScheduleEnabled && (
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                      <div className="space-y-1">
                        <Label htmlFor="edit-task-date" className="text-xs">Date</Label>
                        <Input
                          id="edit-task-date"
                          type="date"
                          value={editDate}
                          onChange={(e) => setEditDate(e.target.value)}
                          className="tabular-nums"
                        />
                      </div>
                      <div className="space-y-1">
                        <Label htmlFor="edit-task-start" className="text-xs">Start</Label>
                        <Input
                          id="edit-task-start"
                          type="time"
                          value={editStartTime}
                          onChange={(e) => setEditStartTime(e.target.value)}
                          className="tabular-nums"
                        />
                      </div>
                      <div className="space-y-1">
                        <Label htmlFor="edit-task-end" className="text-xs">End</Label>
                        <Input
                          id="edit-task-end"
                          type="time"
                          value={editEndTime}
                          onChange={(e) => setEditEndTime(e.target.value)}
                          className="tabular-nums"
                        />
                      </div>
                    </div>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="edit-task-notes">Notes</Label>
                  <Textarea
                    id="edit-task-notes"
                    rows={2}
                    value={editNotes}
                    onChange={(e) => setEditNotes(e.target.value)}
                  />
                </div>

                <DialogFooter>
                  <Button type="button" variant="outline" onClick={() => setEditingItem(null)}>
                    Cancel
                  </Button>
                  <Button
                    type="submit"
                    disabled={isSavingEdit}
                    className="bg-[#0c6b53] hover:bg-[#095541] text-white font-semibold"
                  >
                    {isSavingEdit && <LoaderCircle className="mr-1.5 h-4 w-4 animate-spin" />}
                    Save changes
                  </Button>
                </DialogFooter>
              </form>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Individual Employee Workday Preview Dialog */}
      <Dialog open={Boolean(inspectedSchedule)} onOpenChange={(open) => !open && setInspectedCrewKey(null)}>
        <DialogContent className="sm:max-w-lg">
          {inspectedSchedule && (
            <>
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2 text-slate-900 dark:text-slate-100">
                  <OgeemoIcon name="employees" className="h-5 w-5" framed={false} />
                  {inspectedSchedule.name} — Workday Plan
                </DialogTitle>
                <DialogDescription>
                  {format(selectedDate, 'EEEE, MMMM d, yyyy')} · {inspectedSchedule.completedCount} of{' '}
                  {inspectedSchedule.items.length} tasks completed
                </DialogDescription>
              </DialogHeader>

              <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[60vh] overflow-y-auto">
                {inspectedSchedule.items.length === 0 ? (
                  <p className="py-6 text-sm text-slate-500 text-center">No scheduled stops on this date.</p>
                ) : (
                  inspectedSchedule.items.map((item, idx) => (
                    <div key={item.id} className="flex items-start justify-between gap-3 py-3 text-sm">
                      <div className="flex items-start gap-3 min-w-0">
                        <span className="font-semibold text-slate-400 tabular-nums">
                          {String(idx + 1).padStart(2, '0')}
                        </span>
                        <div className="min-w-0">
                          <p className="font-semibold text-slate-900 dark:text-slate-100">{item.worksite}</p>
                          <p className="text-slate-600 dark:text-slate-300">{item.title}</p>
                          {item.scheduledStart && (
                            <p className="text-xs text-slate-500 tabular-nums mt-0.5">
                              {format(item.scheduledStart, 'h:mm a')}
                              {item.scheduledEnd ? ` – ${format(item.scheduledEnd, 'h:mm a')}` : ''}
                            </p>
                          )}
                          {item.problemNote && (
                            <p className="mt-1 text-xs font-medium text-amber-700 dark:text-amber-400">
                              Issue: {item.problemNote}
                            </p>
                          )}
                        </div>
                      </div>

                      <span
                        className={cn(
                          'shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold',
                          item.status === 'done'
                            ? 'bg-[#e6f4ee] text-[#0c6b53] dark:bg-emerald-950/60 dark:text-emerald-300'
                            : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
                        )}
                      >
                        {item.status === 'done' ? 'Completed' : item.status === 'inProgress' ? 'In progress' : 'Scheduled'}
                      </span>
                    </div>
                  ))
                )}
              </div>

              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setInspectedCrewKey(null)}>
                  Close
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
