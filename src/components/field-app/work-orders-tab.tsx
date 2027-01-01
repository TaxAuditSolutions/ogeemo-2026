'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { format } from 'date-fns';
import {
  AlertTriangle,
  Building2,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronRight,
  Clock,
  FolderKanban,
  Link2,
  LoaderCircle,
  MapPin,
  Pencil,
  Plus,
  Search,
  Trash2,
  Unlink,
  UserCheck,
  Wrench,
} from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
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
  createDirectWorkOrder,
  updateJobVisit,
  updateWorkOrderFields,
  updateWorkOrderStatus,
  type JobVisit,
  type WorkOrder,
  type WorkOrderStatus,
} from '@/core/accounting-service';
import { addTask, updateTask } from '@/services/project-service';
import { resolveWorkOrderStatusSteps } from '@/lib/field-app-sessions';
import {
  combineDateStringAndTime,
  formatContactAddress,
  resolveCrewForIds,
  toTimeInputValue,
  type CrewMemberOption,
} from '@/lib/field-app-helpers';

export interface WorkOrdersTabProps {
  workOrders: WorkOrder[];
  tasks: TaskEvent[];
  jobVisits: JobVisit[];
  crewOptions: CrewMemberOption[];
  contacts: Contact[];
  projects: Project[];
  currentUserId: string;
  initialWorkOrderId?: string | null;
  openCreateSignal?: number;
  onClearInitialWorkOrder?: () => void;
  onRefresh: () => Promise<void>;
}

const NONE_VALUE = '__none__';
const UNASSIGNED_VALUE = '__unassigned__';

interface DraftTaskRow {
  id: string;
  title: string;
  crewKey: string;
  scheduleEnabled: boolean;
  date: string;
  startTime: string;
  endTime: string;
}

function makeDraftTask(defaultDate: string): DraftTaskRow {
  return {
    id: `draft_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    title: '',
    crewKey: UNASSIGNED_VALUE,
    scheduleEnabled: false,
    date: defaultDate,
    startTime: '08:00',
    endTime: '09:30',
  };
}

export function WorkOrdersTab({
  workOrders,
  tasks,
  jobVisits,
  crewOptions,
  contacts,
  projects,
  currentUserId,
  initialWorkOrderId,
  openCreateSignal = 0,
  onClearInitialWorkOrder,
  onRefresh,
}: WorkOrdersTabProps) {
  const { toast } = useToast();

  // Landing filters
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'open' | 'completed' | 'all'>('open');
  const [typeFilter, setTypeFilter] = useState<'all' | 'client' | 'internal'>('all');
  const [projectFilter, setProjectFilter] = useState<string>('all');

  // Detail drill-down
  const [selectedWorkOrderId, setSelectedWorkOrderId] = useState<string | null>(initialWorkOrderId ?? null);

  // Create Work Order modal
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [workType, setWorkType] = useState<'client' | 'internal'>('client');
  const [createContactId, setCreateContactId] = useState<string>('');
  const [createProjectId, setCreateProjectId] = useState<string>(NONE_VALUE);
  const [createTitle, setCreateTitle] = useState('');
  const [createLocation, setCreateLocation] = useState('');
  const [createNotes, setCreateNotes] = useState('');
  const [createAccessNotes, setCreateAccessNotes] = useState('');
  const [draftTasks, setDraftTasks] = useState<DraftTaskRow[]>(() => [makeDraftTask(format(new Date(), 'yyyy-MM-dd'))]);
  const [isCreatingWo, setIsCreatingWo] = useState(false);

  // Edit Work Order Details modal
  const [isEditWoOpen, setIsEditWoOpen] = useState(false);
  const [editWoTitle, setEditWoTitle] = useState('');
  const [editWoLocation, setEditWoLocation] = useState('');
  const [editWoProjectId, setEditWoProjectId] = useState<string>(NONE_VALUE);
  const [editWoNotes, setEditWoNotes] = useState('');
  const [editWoAccessNotes, setEditWoAccessNotes] = useState('');
  const [isSavingWo, setIsSavingWo] = useState(false);

  // Add Task to existing Work Order modal
  const [isAddTaskOpen, setIsAddTaskOpen] = useState(false);
  const [addTaskTitle, setAddTaskTitle] = useState('');
  const [addTaskCrewKey, setAddTaskCrewKey] = useState<string>(UNASSIGNED_VALUE);
  const [addTaskScheduleEnabled, setAddTaskScheduleEnabled] = useState(false);
  const [addTaskDate, setAddTaskDate] = useState(() => format(new Date(), 'yyyy-MM-dd'));
  const [addTaskStartTime, setAddTaskStartTime] = useState('08:00');
  const [addTaskEndTime, setAddTaskEndTime] = useState('09:30');
  const [addTaskNotes, setAddTaskNotes] = useState('');
  const [isAddingTask, setIsAddingTask] = useState(false);

  // Link Existing Ogeemo Task modal
  const [isLinkTaskOpen, setIsLinkTaskOpen] = useState(false);
  const [linkSearch, setLinkSearch] = useState('');
  const [linkingTaskId, setLinkingTaskId] = useState<string | null>(null);

  // Edit / Assign / Schedule individual Task modal
  const [editingTask, setEditingTask] = useState<TaskEvent | null>(null);
  const [editTaskTitle, setEditTaskTitle] = useState('');
  const [editTaskCrewKey, setEditTaskCrewKey] = useState<string>(UNASSIGNED_VALUE);
  const [editTaskScheduleEnabled, setEditTaskScheduleEnabled] = useState(false);
  const [editTaskDate, setEditTaskDate] = useState(() => format(new Date(), 'yyyy-MM-dd'));
  const [editTaskStartTime, setEditTaskStartTime] = useState('08:00');
  const [editTaskEndTime, setEditTaskEndTime] = useState('09:30');
  const [editTaskNotes, setEditTaskNotes] = useState('');
  const [isSavingTask, setIsSavingTask] = useState(false);

  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    if (initialWorkOrderId) {
      setSelectedWorkOrderId(initialWorkOrderId);
      onClearInitialWorkOrder?.();
    }
  }, [initialWorkOrderId, onClearInitialWorkOrder]);

  useEffect(() => {
    if (openCreateSignal > 0) {
      handleOpenCreateModal();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openCreateSignal]);

  const contactsMap = useMemo(() => {
    const map: Record<string, Contact> = {};
    contacts.forEach((c) => {
      map[c.id] = c;
    });
    return map;
  }, [contacts]);

  const projectsMap = useMemo(() => {
    const map: Record<string, Project> = {};
    projects.forEach((p) => {
      map[p.id] = p;
    });
    return map;
  }, [projects]);

  const sortedContacts = useMemo(
    () =>
      [...contacts].sort((a, b) =>
        (a.businessName || a.name || '').localeCompare(b.businessName || b.name || ''),
      ),
    [contacts],
  );

  // Compute progress & next scheduled visit per work order
  const workOrderMetaMap = useMemo(() => {
    const map = new Map<
      string,
      {
        linkedTasks: TaskEvent[];
        linkedVisits: JobVisit[];
        totalItems: number;
        doneItems: number;
        nextScheduled: Date | null;
      }
    >();

    for (const wo of workOrders) {
      const woTasks = tasks.filter((t) => t.workOrderId === wo.id);
      const woVisits = jobVisits.filter((v) => v.workOrderId === wo.id && v.status !== 'cancelled');
      const useTasks = woTasks.length > 0;
      const totalItems = useTasks ? woTasks.length : woVisits.length;
      const doneItems = useTasks
        ? woTasks.filter((t) => t.status === 'done').length
        : woVisits.filter((v) => v.status === 'completed').length;

      const candidateDates: Date[] = [];
      woTasks.forEach((t) => {
        if (t.status !== 'done' && t.start) candidateDates.push(new Date(t.start));
      });
      if (candidateDates.length === 0) {
        woVisits.forEach((v) => {
          if (v.status !== 'completed' && v.scheduledStart) candidateDates.push(new Date(v.scheduledStart));
        });
      }
      if (candidateDates.length === 0 && wo.scheduledStart && wo.status !== 'completed') {
        candidateDates.push(new Date(wo.scheduledStart));
      }
      candidateDates.sort((a, b) => a.getTime() - b.getTime());

      map.set(wo.id, {
        linkedTasks: woTasks,
        linkedVisits: woVisits,
        totalItems,
        doneItems,
        nextScheduled: candidateDates[0] ?? null,
      });
    }
    return map;
  }, [jobVisits, tasks, workOrders]);

  const filteredWorkOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return workOrders
      .filter((wo) => {
        if (wo.status === 'cancelled' || wo.status === 'archived') return false;
        const isCompleted = wo.status === 'completed';
        if (statusFilter === 'open' && isCompleted) return false;
        if (statusFilter === 'completed' && !isCompleted) return false;

        const isInternal = wo.workType === 'internal' || !wo.contactId;
        if (typeFilter === 'client' && isInternal) return false;
        if (typeFilter === 'internal' && !isInternal) return false;

        if (projectFilter !== 'all' && wo.projectId !== projectFilter) return false;

        if (q) {
          const contact = wo.contactId ? contactsMap[wo.contactId] : null;
          const project = wo.projectId ? projectsMap[wo.projectId] : null;
          const hay = [
            wo.title,
            wo.workOrderNumber,
            wo.companyName,
            wo.locationName,
            wo.notes,
            contact?.businessName,
            contact?.name,
            project?.name,
          ]
            .filter(Boolean)
            .join(' ')
            .toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const aTime = a.createdAt ? new Date(a.createdAt).getTime() : 0;
        const bTime = b.createdAt ? new Date(b.createdAt).getTime() : 0;
        return bTime - aTime;
      });
  }, [contactsMap, projectFilter, projectsMap, searchQuery, statusFilter, typeFilter, workOrders]);

  const selectedWorkOrder = useMemo(
    () => workOrders.find((wo) => wo.id === selectedWorkOrderId) ?? null,
    [selectedWorkOrderId, workOrders],
  );

  // Tasks eligible to be linked into the selected Work Order (unlinked, open Ogeemo tasks)
  const linkableTasks = useMemo(() => {
    const q = linkSearch.trim().toLowerCase();
    return tasks
      .filter((t) => {
        if (t.workOrderId) return false;
        if (t.status === 'done') return false;
        if (!q) return true;
        return (
          t.title.toLowerCase().includes(q) ||
          (t.locationName || '').toLowerCase().includes(q) ||
          (t.notes || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => a.title.localeCompare(b.title));
  }, [linkSearch, tasks]);

  const handleOpenCreateModal = () => {
    setWorkType('client');
    setCreateContactId('');
    setCreateProjectId(NONE_VALUE);
    setCreateTitle('');
    setCreateLocation('');
    setCreateNotes('');
    setCreateAccessNotes('');
    setDraftTasks([makeDraftTask(format(new Date(), 'yyyy-MM-dd'))]);
    setIsCreateOpen(true);
  };

  const handleCreateContactChange = (contactId: string) => {
    setCreateContactId(contactId);
    const contact = contactsMap[contactId];
    if (contact) {
      const addr = formatContactAddress(contact);
      if (addr) setCreateLocation(addr);
    }
  };

  const handleCreateWorkOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!createTitle.trim()) {
      toast({
        variant: 'destructive',
        title: 'Work description required',
        description: 'Describe the work for this work order (e.g. Spring yard cleanup).',
      });
      return;
    }

    const selectedContact = workType === 'client' ? contactsMap[createContactId] ?? null : null;
    if (workType === 'client' && !selectedContact) {
      toast({
        variant: 'destructive',
        title: 'Client required',
        description: 'Select a client contact or switch to Internal work.',
      });
      return;
    }

    // Validate any scheduled draft task windows
    const cleanDraftTasks = draftTasks.filter((t) => t.title.trim().length > 0);
    for (const dt of cleanDraftTasks) {
      if (dt.scheduleEnabled) {
        const s = combineDateStringAndTime(dt.date, dt.startTime);
        const en = combineDateStringAndTime(dt.date, dt.endTime);
        if (en <= s) {
          toast({
            variant: 'destructive',
            title: `Check time window for "${dt.title}"`,
            description: 'End time must be after start time.',
          });
          return;
        }
      }
    }

    setIsCreatingWo(true);
    try {
      const resolvedLocation =
        createLocation.trim() ||
        (workType === 'internal' ? 'Main yard' : formatContactAddress(selectedContact));

      const createdWo = await createDirectWorkOrder({
        workType,
        contactId: selectedContact?.id ?? '',
        companyName:
          workType === 'internal'
            ? resolvedLocation || 'Internal'
            : selectedContact?.businessName || selectedContact?.name || 'Client',
        projectId: createProjectId !== NONE_VALUE ? createProjectId : null,
        title: createTitle.trim(),
        locationName: resolvedLocation,
        notes: createNotes.trim(),
        accessNotes: createAccessNotes.trim() || undefined,
      });

      // Create each task as a real unified Ogeemo task linked to this work order
      for (let i = 0; i < cleanDraftTasks.length; i++) {
        const dt = cleanDraftTasks[i];
        const crew =
          dt.crewKey !== UNASSIGNED_VALUE
            ? crewOptions.find((c) => c.key === dt.crewKey) ?? null
            : null;
        const startDt = dt.scheduleEnabled ? combineDateStringAndTime(dt.date, dt.startTime) : undefined;
        const endDt = dt.scheduleEnabled ? combineDateStringAndTime(dt.date, dt.endTime) : undefined;

        await addTask({
          title: dt.title.trim(),
          notes: '',
          description: '',
          status: 'todo',
          position: i,
          routeOrder: i + 1,
          userId: currentUserId,
          workOrderId: createdWo.id,
          projectId: createProjectId !== NONE_VALUE ? createProjectId : null,
          contactId: selectedContact?.id ?? null,
          locationName:
            workType === 'internal'
              ? resolvedLocation || 'Main yard'
              : selectedContact?.businessName || selectedContact?.name || resolvedLocation,
          workerId: crew?.key ?? null,
          assignedEmployeeIds: crew ? crew.ids : [],
          assignedWorkerName: crew?.label,
          start: startDt,
          end: endDt,
          isScheduled: Boolean(startDt),
          activityType: 'task',
        });
      }

      setIsCreateOpen(false);
      await onRefresh();
      setSelectedWorkOrderId(createdWo.id);
      toast({
        title: `Work order ${createdWo.workOrderNumber} created`,
        description:
          cleanDraftTasks.length > 0
            ? `Added ${cleanDraftTasks.length} ${cleanDraftTasks.length === 1 ? 'task' : 'tasks'} synced across Ogeemo.`
            : 'Add or link tasks anytime from the work order detail screen.',
      });
    } catch (error: any) {
      toast({
        variant: 'destructive',
        title: 'Could not create work order',
        description: error?.message || 'Please check the required fields and try again.',
      });
    } finally {
      setIsCreatingWo(false);
    }
  };

  const handleOpenEditWo = (wo: WorkOrder) => {
    setEditWoTitle(wo.title || '');
    setEditWoLocation(wo.locationName || '');
    setEditWoProjectId(wo.projectId || NONE_VALUE);
    setEditWoNotes(wo.notes || '');
    setEditWoAccessNotes(wo.accessNotes || '');
    setIsEditWoOpen(true);
  };

  const handleSaveEditWo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedWorkOrder) return;
    if (!editWoTitle.trim()) {
      toast({ variant: 'destructive', title: 'Work description required' });
      return;
    }
    setIsSavingWo(true);
    try {
      await updateWorkOrderFields(selectedWorkOrder.id, {
        title: editWoTitle.trim(),
        locationName: editWoLocation.trim(),
        projectId: editWoProjectId !== NONE_VALUE ? editWoProjectId : null,
        notes: editWoNotes.trim(),
        accessNotes: editWoAccessNotes.trim(),
      });
      setIsEditWoOpen(false);
      await onRefresh();
      toast({ title: 'Work order updated' });
    } catch (error: any) {
      toast({ variant: 'destructive', title: 'Could not update work order', description: error?.message });
    } finally {
      setIsSavingWo(false);
    }
  };

  const handleChangeWorkOrderStatus = async (wo: WorkOrder, target: WorkOrderStatus) => {
    setBusyId(wo.id);
    try {
      if (target === 'in_progress' || target === 'completed') {
        const steps = resolveWorkOrderStatusSteps(
          (wo.status || 'pending') as 'pending' | 'scheduled' | 'in_progress' | 'completed' | 'cancelled',
          target,
        );
        if (steps.length > 0) {
          for (const step of steps) {
            await updateWorkOrderStatus(wo.id, step, currentUserId);
          }
        } else {
          await updateWorkOrderFields(wo.id, { status: target });
        }
      } else {
        await updateWorkOrderFields(wo.id, { status: target });
      }
      await onRefresh();
      toast({
        title: 'Work order status updated',
        description: `${wo.title} is now ${target.replace(/_/g, ' ')}.`,
      });
    } catch (error: any) {
      toast({ variant: 'destructive', title: 'Could not update status', description: error?.message });
    } finally {
      setBusyId(null);
    }
  };

  const handleAddTaskToWo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedWorkOrder) return;
    if (!addTaskTitle.trim()) {
      toast({ variant: 'destructive', title: 'Task description required' });
      return;
    }

    let startDt: Date | undefined;
    let endDt: Date | undefined;
    if (addTaskScheduleEnabled) {
      startDt = combineDateStringAndTime(addTaskDate, addTaskStartTime);
      endDt = combineDateStringAndTime(addTaskDate, addTaskEndTime);
      if (endDt <= startDt) {
        toast({ variant: 'destructive', title: 'Invalid time window', description: 'End time must be after start time.' });
        return;
      }
    }

    const crew =
      addTaskCrewKey !== UNASSIGNED_VALUE
        ? crewOptions.find((c) => c.key === addTaskCrewKey) ?? null
        : null;
    const contact = selectedWorkOrder.contactId ? contactsMap[selectedWorkOrder.contactId] : null;
    const siteLabel =
      selectedWorkOrder.workType === 'internal'
        ? selectedWorkOrder.locationName || 'Main yard'
        : selectedWorkOrder.companyName || contact?.businessName || contact?.name || selectedWorkOrder.locationName || '';

    setIsAddingTask(true);
    try {
      await addTask({
        title: addTaskTitle.trim(),
        notes: addTaskNotes.trim(),
        description: addTaskNotes.trim(),
        status: 'todo',
        position: 0,
        userId: currentUserId,
        workOrderId: selectedWorkOrder.id,
        projectId: selectedWorkOrder.projectId ?? null,
        contactId: selectedWorkOrder.contactId || null,
        locationName: siteLabel || undefined,
        workerId: crew?.key ?? null,
        assignedEmployeeIds: crew ? crew.ids : [],
        assignedWorkerName: crew?.label,
        start: startDt,
        end: endDt,
        isScheduled: Boolean(startDt),
        activityType: 'task',
      });

      setAddTaskTitle('');
      setAddTaskNotes('');
      setIsAddTaskOpen(false);
      await onRefresh();
      toast({ title: 'Task added to work order' });
    } catch (error: any) {
      toast({ variant: 'destructive', title: 'Could not add task', description: error?.message });
    } finally {
      setIsAddingTask(false);
    }
  };

  const handleLinkExistingTask = async (task: TaskEvent) => {
    if (!selectedWorkOrder) return;
    setLinkingTaskId(task.id);
    try {
      const contact = selectedWorkOrder.contactId ? contactsMap[selectedWorkOrder.contactId] : null;
      const siteLabel =
        task.locationName ||
        (selectedWorkOrder.workType === 'internal'
          ? selectedWorkOrder.locationName || 'Main yard'
          : selectedWorkOrder.companyName || contact?.businessName || contact?.name || selectedWorkOrder.locationName || '');

      await updateTask(task.id, {
        workOrderId: selectedWorkOrder.id,
        ...(selectedWorkOrder.projectId && !task.projectId ? { projectId: selectedWorkOrder.projectId } : {}),
        ...(selectedWorkOrder.contactId && !task.contactId ? { contactId: selectedWorkOrder.contactId } : {}),
        ...(siteLabel ? { locationName: siteLabel } : {}),
      });
      await onRefresh();
      toast({
        title: 'Task linked',
        description: `"${task.title}" is now linked to ${selectedWorkOrder.workOrderNumber}.`,
      });
    } catch (error: any) {
      toast({ variant: 'destructive', title: 'Could not link task', description: error?.message });
    } finally {
      setLinkingTaskId(null);
    }
  };

  const handleUnlinkTask = async (task: TaskEvent) => {
    setBusyId(task.id);
    try {
      await updateTask(task.id, { workOrderId: null });
      await onRefresh();
      toast({
        title: 'Task unlinked',
        description: `"${task.title}" remains in Ogeemo without this work order link.`,
      });
    } catch (error: any) {
      toast({ variant: 'destructive', title: 'Could not unlink task', description: error?.message });
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleTaskDone = async (task: TaskEvent) => {
    setBusyId(task.id);
    try {
      await updateTask(task.id, { status: task.status === 'done' ? 'todo' : 'done' });
      await onRefresh();
    } catch (error: any) {
      toast({ variant: 'destructive', title: 'Could not update task', description: error?.message });
    } finally {
      setBusyId(null);
    }
  };

  const handleOpenEditTask = (task: TaskEvent) => {
    setEditingTask(task);
    setEditTaskTitle(task.title);
    const ids = [
      ...(task.workerId ? [task.workerId] : []),
      ...(Array.isArray(task.assignedEmployeeIds) ? task.assignedEmployeeIds : []),
    ];
    const crew = resolveCrewForIds(crewOptions, ids, task.assignedWorkerName);
    setEditTaskCrewKey(crew?.key ?? UNASSIGNED_VALUE);
    if (task.start) {
      const startDt = new Date(task.start);
      setEditTaskScheduleEnabled(true);
      setEditTaskDate(format(startDt, 'yyyy-MM-dd'));
      setEditTaskStartTime(toTimeInputValue(startDt));
      setEditTaskEndTime(
        task.end ? toTimeInputValue(new Date(task.end)) : toTimeInputValue(new Date(startDt.getTime() + 60 * 60 * 1000)),
      );
    } else {
      setEditTaskScheduleEnabled(false);
      setEditTaskDate(format(new Date(), 'yyyy-MM-dd'));
      setEditTaskStartTime('08:00');
      setEditTaskEndTime('09:30');
    }
    setEditTaskNotes(task.notes || '');
  };

  const handleSaveTaskEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTask) return;
    if (!editTaskTitle.trim()) {
      toast({ variant: 'destructive', title: 'Task description required' });
      return;
    }

    let startDt: Date | null = null;
    let endDt: Date | null = null;
    if (editTaskScheduleEnabled) {
      startDt = combineDateStringAndTime(editTaskDate, editTaskStartTime);
      endDt = combineDateStringAndTime(editTaskDate, editTaskEndTime);
      if (endDt <= startDt) {
        toast({ variant: 'destructive', title: 'Invalid time window', description: 'End time must be after start time.' });
        return;
      }
    }

    const crew =
      editTaskCrewKey !== UNASSIGNED_VALUE
        ? crewOptions.find((c) => c.key === editTaskCrewKey) ?? null
        : null;

    setIsSavingTask(true);
    try {
      await updateTask(editingTask.id, {
        title: editTaskTitle.trim(),
        workerId: crew?.key ?? null,
        assignedEmployeeIds: crew ? crew.ids : [],
        assignedWorkerName: crew?.label ?? '',
        start: startDt as any,
        end: endDt as any,
        isScheduled: Boolean(startDt),
        notes: editTaskNotes.trim(),
      });
      setEditingTask(null);
      await onRefresh();
      toast({ title: 'Task updated' });
    } catch (error: any) {
      toast({ variant: 'destructive', title: 'Could not update task', description: error?.message });
    } finally {
      setIsSavingTask(false);
    }
  };

  // =========================================================================
  // VIEW B: MANAGE SINGLE WORK ORDER DETAIL
  // =========================================================================
  if (selectedWorkOrder) {
    const meta = workOrderMetaMap.get(selectedWorkOrder.id);
    const woTasks = meta?.linkedTasks ?? [];
    const woVisits = meta?.linkedVisits ?? [];
    const contact = selectedWorkOrder.contactId ? contactsMap[selectedWorkOrder.contactId] : null;
    const project = selectedWorkOrder.projectId ? projectsMap[selectedWorkOrder.projectId] : null;
    const isInternal = selectedWorkOrder.workType === 'internal' || !selectedWorkOrder.contactId;
    const clientLabel = isInternal
      ? 'Internal work'
      : selectedWorkOrder.companyName || contact?.businessName || contact?.name || 'Client';

    return (
      <div className="space-y-5">
        {/* Breadcrumb */}
        <nav className="flex items-center gap-2 text-sm text-slate-500 dark:text-slate-400">
          <button
            type="button"
            onClick={() => setSelectedWorkOrderId(null)}
            className="font-medium text-[#0c6b53] hover:underline dark:text-emerald-400"
          >
            Work Orders
          </button>
          <ChevronRight className="h-4 w-4 text-slate-400" />
          <span className="truncate font-medium text-slate-700 dark:text-slate-200">
            {selectedWorkOrder.title || selectedWorkOrder.workOrderNumber}
          </span>
        </nav>

        {/* Work Order Header Card */}
        <section className="rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)] space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-1.5 min-w-0">
              <div className="flex flex-wrap items-center gap-2.5">
                <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
                  {selectedWorkOrder.title || 'Work Order'}
                </h2>
                <span className="rounded-md bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-xs font-medium text-slate-600 dark:text-slate-300 tabular-nums">
                  {selectedWorkOrder.workOrderNumber}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-slate-600 dark:text-slate-300">
                <span className="inline-flex items-center gap-1.5 font-medium">
                  <Building2 className="h-4 w-4 text-[#0c6b53]" />
                  {clientLabel}
                </span>
                {project && (
                  <span className="inline-flex items-center gap-1.5">
                    <FolderKanban className="h-4 w-4 text-slate-400" />
                    {project.name}
                  </span>
                )}
                {selectedWorkOrder.locationName && (
                  <span className="inline-flex items-center gap-1.5">
                    <MapPin className="h-4 w-4 text-slate-400" />
                    {selectedWorkOrder.locationName}
                  </span>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Select
                value={selectedWorkOrder.status}
                disabled={busyId === selectedWorkOrder.id}
                onValueChange={(v) => void handleChangeWorkOrderStatus(selectedWorkOrder, v as WorkOrderStatus)}
              >
                <SelectTrigger className="h-9 w-[155px] text-sm font-medium">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="pending">Open</SelectItem>
                  <SelectItem value="scheduled">Scheduled</SelectItem>
                  <SelectItem value="in_progress">In progress</SelectItem>
                  <SelectItem value="completed">Completed</SelectItem>
                </SelectContent>
              </Select>

              <Button type="button" variant="outline" size="sm" onClick={() => handleOpenEditWo(selectedWorkOrder)}>
                <Pencil className="mr-1.5 h-3.5 w-3.5" />
                Edit details
              </Button>
            </div>
          </div>

          {(selectedWorkOrder.notes || selectedWorkOrder.accessNotes) && (
            <div className="grid grid-cols-1 gap-3 pt-1 sm:grid-cols-2">
              {selectedWorkOrder.notes && (
                <div className="rounded-lg border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 p-3 text-sm">
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Work instructions</p>
                  <p className="mt-1 whitespace-pre-wrap text-slate-700 dark:text-slate-200">
                    {selectedWorkOrder.notes}
                  </p>
                </div>
              )}
              {selectedWorkOrder.accessNotes && (
                <div className="rounded-lg border border-amber-200/80 dark:border-amber-900 bg-[#fff9ec] dark:bg-amber-950/30 p-3 text-sm">
                  <p className="text-xs font-semibold uppercase tracking-wide text-amber-800 dark:text-amber-300">
                    Site access notes
                  </p>
                  <p className="mt-1 whitespace-pre-wrap text-slate-700 dark:text-slate-200">
                    {selectedWorkOrder.accessNotes}
                  </p>
                </div>
              )}
            </div>
          )}
        </section>

        {/* Tasks in This Work Order */}
        <section className="rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.03)] overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 px-5 py-4">
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">Work order tasks</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                {meta?.doneItems ?? 0} of {meta?.totalItems ?? 0} completed · Assign and schedule each task independently
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setLinkSearch('');
                  setIsLinkTaskOpen(true);
                }}
              >
                <Link2 className="mr-1.5 h-3.5 w-3.5" />
                Link existing task
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={() => {
                  setAddTaskTitle('');
                  setAddTaskCrewKey(UNASSIGNED_VALUE);
                  setAddTaskScheduleEnabled(false);
                  setAddTaskDate(format(new Date(), 'yyyy-MM-dd'));
                  setAddTaskStartTime('08:00');
                  setAddTaskEndTime('09:30');
                  setAddTaskNotes('');
                  setIsAddTaskOpen(true);
                }}
                className="bg-[#0c6b53] hover:bg-[#095541] text-white font-semibold"
              >
                <Plus className="mr-1.5 h-4 w-4" />
                Add task
              </Button>
            </div>
          </div>

          {woTasks.length === 0 && woVisits.length === 0 ? (
            <div className="px-5 py-10 text-center space-y-2">
              <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
                No tasks in this work order yet
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Add a new task or link an existing Ogeemo task. Tasks can remain unassigned or unscheduled until you plan them on Daily Crew Plan.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {woTasks.map((task) => {
                const isDone = task.status === 'done';
                const ids = [
                  ...(task.workerId ? [task.workerId] : []),
                  ...(Array.isArray(task.assignedEmployeeIds) ? task.assignedEmployeeIds : []),
                ];
                const crew = resolveCrewForIds(crewOptions, ids, task.assignedWorkerName);
                const assigneeLabel = crew?.label || task.assignedWorkerName || 'Unassigned';

                return (
                  <div
                    key={task.id}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-5 py-3.5"
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <button
                        type="button"
                        disabled={busyId === task.id}
                        onClick={() => void handleToggleTaskDone(task)}
                        aria-label={isDone ? 'Mark task open' : 'Mark task complete'}
                        className={cn(
                          'mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded border transition-colors',
                          isDone
                            ? 'border-[#0c6b53] bg-[#0c6b53] text-white'
                            : 'border-slate-300 dark:border-slate-600 hover:border-[#0c6b53]',
                        )}
                      >
                        {isDone && <Check className="h-3.5 w-3.5 stroke-[2.5]" />}
                      </button>

                      <div className="min-w-0 space-y-0.5">
                        <p
                          className={cn(
                            'text-sm font-semibold',
                            isDone ? 'line-through text-slate-400' : 'text-slate-900 dark:text-slate-100',
                          )}
                        >
                          {task.title}
                        </p>
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400">
                          <span className="inline-flex items-center gap-1 font-medium">
                            <UserCheck className="h-3 w-3 text-[#0c6b53]" />
                            {assigneeLabel}
                          </span>
                          <span className="inline-flex items-center gap-1 tabular-nums">
                            <Clock className="h-3 w-3 text-slate-400" />
                            {task.start
                              ? `${format(new Date(task.start), 'EEE, MMM d · h:mm a')}${task.end ? ` – ${format(new Date(task.end), 'h:mm a')}` : ''}`
                              : 'Unscheduled'}
                          </span>
                        </div>
                        {task.problemNote && (
                          <p className="inline-flex items-center gap-1 text-xs font-medium text-amber-700 dark:text-amber-400 pt-0.5">
                            <AlertTriangle className="h-3 w-3" />
                            Issue: {task.problemNote}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0 pl-8 sm:pl-0">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => handleOpenEditTask(task)}
                        className="h-7 px-2.5 text-xs"
                      >
                        <Pencil className="mr-1 h-3 w-3" />
                        Assign / schedule
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        disabled={busyId === task.id}
                        onClick={() => void handleUnlinkTask(task)}
                        className="h-7 w-7 text-slate-400 hover:text-slate-700"
                        title="Unlink from work order (keeps task in Ogeemo)"
                      >
                        <Unlink className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                );
              })}

              {/* Legacy JobVisits (read/complete compatible if older WO has visits without tasks) */}
              {woTasks.length === 0 &&
                woVisits.map((visit) => {
                  const isDone = visit.status === 'completed';
                  const crew = resolveCrewForIds(crewOptions, visit.assignedEmployeeIds || [], selectedWorkOrder.assignedWorkerName);
                  return (
                    <div
                      key={visit.id}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-5 py-3.5"
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <button
                          type="button"
                          onClick={async () => {
                            await updateJobVisit(visit.id, { status: isDone ? 'scheduled' : 'completed' });
                            await onRefresh();
                          }}
                          className={cn(
                            'mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded border transition-colors',
                            isDone
                              ? 'border-[#0c6b53] bg-[#0c6b53] text-white'
                              : 'border-slate-300 dark:border-slate-600 hover:border-[#0c6b53]',
                          )}
                        >
                          {isDone && <Check className="h-3.5 w-3.5 stroke-[2.5]" />}
                        </button>
                        <div className="min-w-0 space-y-0.5">
                          <p className={cn('text-sm font-semibold', isDone ? 'line-through text-slate-400' : 'text-slate-900 dark:text-slate-100')}>
                            {visit.title || selectedWorkOrder.title}
                          </p>
                          <div className="flex flex-wrap items-center gap-x-3 text-xs text-slate-500">
                            <span>{crew?.label || selectedWorkOrder.assignedWorkerName || 'Unassigned'}</span>
                            {visit.scheduledStart && (
                              <span className="tabular-nums">
                                {format(new Date(visit.scheduledStart), 'EEE, MMM d · h:mm a')}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                      <span className="text-xs font-medium text-slate-500 pl-8 sm:pl-0">
                        {isDone ? 'Completed' : 'Scheduled visit'}
                      </span>
                    </div>
                  );
                })}
            </div>
          )}
        </section>

        <div>
          <Button type="button" variant="outline" onClick={() => setSelectedWorkOrderId(null)}>
            Back to work orders
          </Button>
        </div>

        {/* Edit Work Order Details Modal */}
        <Dialog open={isEditWoOpen} onOpenChange={setIsEditWoOpen}>
          <DialogContent className="sm:max-w-lg">
            <DialogHeader>
              <DialogTitle>Edit work order</DialogTitle>
              <DialogDescription>{selectedWorkOrder.workOrderNumber}</DialogDescription>
            </DialogHeader>
            <form onSubmit={(e) => void handleSaveEditWo(e)} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="edit-wo-title">Work description</Label>
                <Input id="edit-wo-title" value={editWoTitle} onChange={(e) => setEditWoTitle(e.target.value)} required />
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="edit-wo-location">Worksite / location</Label>
                  <Input id="edit-wo-location" value={editWoLocation} onChange={(e) => setEditWoLocation(e.target.value)} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="edit-wo-project">Project (optional)</Label>
                  <Select value={editWoProjectId} onValueChange={setEditWoProjectId}>
                    <SelectTrigger id="edit-wo-project">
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
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="edit-wo-notes">Work instructions</Label>
                <Textarea id="edit-wo-notes" rows={3} value={editWoNotes} onChange={(e) => setEditWoNotes(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="edit-wo-access">Site access notes</Label>
                <Textarea id="edit-wo-access" rows={2} value={editWoAccessNotes} onChange={(e) => setEditWoAccessNotes(e.target.value)} />
              </div>
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setIsEditWoOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" disabled={isSavingWo} className="bg-[#0c6b53] hover:bg-[#095541] text-white">
                  {isSavingWo && <LoaderCircle className="mr-1.5 h-4 w-4 animate-spin" />}
                  Save changes
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>

        {/* Add New Task to Work Order Modal */}
        <Dialog open={isAddTaskOpen} onOpenChange={setIsAddTaskOpen}>
          <DialogContent className="sm:max-w-lg">
            <DialogHeader>
              <DialogTitle>Add task to work order</DialogTitle>
              <DialogDescription>
                This creates a unified Ogeemo task linked to {selectedWorkOrder.workOrderNumber}. You may leave it unassigned or unscheduled.
              </DialogDescription>
            </DialogHeader>
            <form onSubmit={(e) => void handleAddTaskToWo(e)} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="wo-add-task-title">Task description</Label>
                <Input
                  id="wo-add-task-title"
                  value={addTaskTitle}
                  onChange={(e) => setAddTaskTitle(e.target.value)}
                  placeholder="e.g. Clear main entrance, Remove debris"
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="wo-add-task-crew">Assign employee (optional)</Label>
                <Select value={addTaskCrewKey} onValueChange={setAddTaskCrewKey}>
                  <SelectTrigger id="wo-add-task-crew">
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
              <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-3.5 space-y-3">
                <label className="flex items-center gap-2 text-sm font-medium cursor-pointer">
                  <input
                    type="checkbox"
                    checked={addTaskScheduleEnabled}
                    onChange={(e) => setAddTaskScheduleEnabled(e.target.checked)}
                    className="h-4 w-4 accent-[#0c6b53]"
                  />
                  Schedule date &amp; time now
                </label>
                {addTaskScheduleEnabled && (
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <Input type="date" value={addTaskDate} onChange={(e) => setAddTaskDate(e.target.value)} className="tabular-nums" />
                    <Input type="time" value={addTaskStartTime} onChange={(e) => setAddTaskStartTime(e.target.value)} className="tabular-nums" />
                    <Input type="time" value={addTaskEndTime} onChange={(e) => setAddTaskEndTime(e.target.value)} className="tabular-nums" />
                  </div>
                )}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="wo-add-task-notes">Notes (optional)</Label>
                <Textarea id="wo-add-task-notes" rows={2} value={addTaskNotes} onChange={(e) => setAddTaskNotes(e.target.value)} />
              </div>
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setIsAddTaskOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" disabled={isAddingTask} className="bg-[#0c6b53] hover:bg-[#095541] text-white">
                  {isAddingTask && <LoaderCircle className="mr-1.5 h-4 w-4 animate-spin" />}
                  Add task
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>

        {/* Link Existing Ogeemo Task Modal */}
        <Dialog open={isLinkTaskOpen} onOpenChange={setIsLinkTaskOpen}>
          <DialogContent className="sm:max-w-lg">
            <DialogHeader>
              <DialogTitle>Link existing Ogeemo task</DialogTitle>
              <DialogDescription>
                Connect an existing open task to {selectedWorkOrder.workOrderNumber}. The task stays the exact same record across Calendar, Action Manager, and Projects.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-3">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <Input
                  value={linkSearch}
                  onChange={(e) => setLinkSearch(e.target.value)}
                  placeholder="Search open tasks…"
                  className="pl-9"
                />
              </div>
              <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 rounded-lg border border-slate-200 dark:border-slate-800">
                {linkableTasks.length === 0 ? (
                  <p className="p-6 text-center text-sm text-slate-500">
                    No unlinked open tasks found matching your search.
                  </p>
                ) : (
                  linkableTasks.map((task) => (
                    <div key={task.id} className="flex items-center justify-between gap-3 px-3.5 py-2.5">
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">{task.title}</p>
                        <p className="text-xs text-slate-500 truncate">
                          {task.start ? format(new Date(task.start), 'MMM d, h:mm a') : 'Unscheduled'}
                          {task.locationName ? ` · ${task.locationName}` : ''}
                        </p>
                      </div>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={linkingTaskId === task.id}
                        onClick={() => void handleLinkExistingTask(task)}
                        className="h-8 shrink-0 border-[#0c6b53]/40 text-[#0c6b53] hover:bg-[#eef5f2]"
                      >
                        {linkingTaskId === task.id ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" /> : 'Link'}
                      </Button>
                    </div>
                  ))
                )}
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setIsLinkTaskOpen(false)}>
                Done
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Edit / Assign / Schedule Task Modal */}
        <Dialog open={Boolean(editingTask)} onOpenChange={(open) => !open && setEditingTask(null)}>
          <DialogContent className="sm:max-w-lg">
            {editingTask && (
              <>
                <DialogHeader>
                  <DialogTitle>Assign &amp; schedule task</DialogTitle>
                  <DialogDescription>Schedule or reassign this task independently.</DialogDescription>
                </DialogHeader>
                <form onSubmit={(e) => void handleSaveTaskEdit(e)} className="space-y-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="wo-edit-t-title">Task description</Label>
                    <Input id="wo-edit-t-title" value={editTaskTitle} onChange={(e) => setEditTaskTitle(e.target.value)} required />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="wo-edit-t-crew">Assigned employee</Label>
                    <Select value={editTaskCrewKey} onValueChange={setEditTaskCrewKey}>
                      <SelectTrigger id="wo-edit-t-crew">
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
                  <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-3.5 space-y-3">
                    <label className="flex items-center gap-2 text-sm font-medium cursor-pointer">
                      <input
                        type="checkbox"
                        checked={editTaskScheduleEnabled}
                        onChange={(e) => setEditTaskScheduleEnabled(e.target.checked)}
                        className="h-4 w-4 accent-[#0c6b53]"
                      />
                      Scheduled on a date &amp; time
                    </label>
                    {editTaskScheduleEnabled && (
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                        <Input type="date" value={editTaskDate} onChange={(e) => setEditTaskDate(e.target.value)} className="tabular-nums" />
                        <Input type="time" value={editTaskStartTime} onChange={(e) => setEditTaskStartTime(e.target.value)} className="tabular-nums" />
                        <Input type="time" value={editTaskEndTime} onChange={(e) => setEditTaskEndTime(e.target.value)} className="tabular-nums" />
                      </div>
                    )}
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="wo-edit-t-notes">Notes</Label>
                    <Textarea id="wo-edit-t-notes" rows={2} value={editTaskNotes} onChange={(e) => setEditTaskNotes(e.target.value)} />
                  </div>
                  <DialogFooter>
                    <Button type="button" variant="outline" onClick={() => setEditingTask(null)}>
                      Cancel
                    </Button>
                    <Button type="submit" disabled={isSavingTask} className="bg-[#0c6b53] hover:bg-[#095541] text-white">
                      {isSavingTask && <LoaderCircle className="mr-1.5 h-4 w-4 animate-spin" />}
                      Save task
                    </Button>
                  </DialogFooter>
                </form>
              </>
            )}
          </DialogContent>
        </Dialog>
      </div>
    );
  }

  // =========================================================================
  // VIEW A: WORK ORDERS LANDING PAGE
  // =========================================================================
  return (
    <div className="space-y-5">
      {/* Filter & Action Toolbar */}
      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-3 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
        <div className="relative flex-1 min-w-[210px]">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <Input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search work description, client, site, project, or WO#…"
            className="h-9 pl-9"
          />
        </div>

        {/* Status Segmented Control */}
        <div className="inline-flex items-center rounded-lg bg-slate-100/80 dark:bg-slate-950 p-0.5 text-xs font-semibold">
          {(
            [
              ['open', 'Open'],
              ['completed', 'Completed'],
              ['all', 'All'],
            ] as const
          ).map(([val, label]) => (
            <button
              key={val}
              type="button"
              onClick={() => setStatusFilter(val)}
              className={cn(
                'rounded-md px-3 py-1.5 transition-colors',
                statusFilter === val
                  ? 'bg-white dark:bg-slate-800 text-[#0c6b53] dark:text-emerald-300 shadow-2xs'
                  : 'text-slate-500 hover:text-slate-800 dark:text-slate-400',
              )}
            >
              {label}
            </button>
          ))}
        </div>

        <Select value={typeFilter} onValueChange={(v) => setTypeFilter(v as typeof typeFilter)}>
          <SelectTrigger className="h-9 w-[135px] text-sm">
            <SelectValue placeholder="All types" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Client &amp; Internal</SelectItem>
            <SelectItem value="client">Client work</SelectItem>
            <SelectItem value="internal">Internal work</SelectItem>
          </SelectContent>
        </Select>

        {projects.length > 0 && (
          <Select value={projectFilter} onValueChange={setProjectFilter}>
            <SelectTrigger className="h-9 w-[165px] text-sm">
              <SelectValue placeholder="All projects" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All projects</SelectItem>
              {projects.map((p) => (
                <SelectItem key={p.id} value={p.id}>
                  {p.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}

        <Button
          type="button"
          size="sm"
          onClick={handleOpenCreateModal}
          className="ml-auto h-9 bg-[#0c6b53] hover:bg-[#095541] text-white font-semibold"
        >
          <Plus className="mr-1.5 h-4 w-4" />
          New work order
        </Button>
      </div>

      {/* Work Orders Table */}
      <section className="rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.03)] overflow-hidden">
        {filteredWorkOrders.length === 0 ? (
          <div className="px-6 py-12 text-center space-y-3">
            <Wrench className="mx-auto h-9 w-9 text-slate-300 dark:text-slate-600" />
            <div>
              <p className="text-base font-semibold text-slate-800 dark:text-slate-100">
                No work orders match this filter
              </p>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                Create a client or internal work order to organize worksite tasks without separate timers.
              </p>
            </div>
            <Button
              type="button"
              size="sm"
              onClick={handleOpenCreateModal}
              className="bg-[#0c6b53] hover:bg-[#095541] text-white"
            >
              <Plus className="mr-1.5 h-4 w-4" />
              New work order
            </Button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200/80 dark:border-slate-800 bg-[#edf3f0]/70 dark:bg-slate-950/60 text-xs font-semibold text-slate-600 dark:text-slate-400">
                  <th className="py-3 pl-5 pr-4">Work description</th>
                  <th className="py-3 px-4">Client / Project</th>
                  <th className="py-3 px-4">Task progress</th>
                  <th className="py-3 px-4">Next scheduled</th>
                  <th className="py-3 pl-4 pr-5 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                {filteredWorkOrders.map((wo) => {
                  const meta = workOrderMetaMap.get(wo.id);
                  const total = meta?.totalItems ?? 0;
                  const done = meta?.doneItems ?? 0;
                  const pct = total > 0 ? Math.round((done / total) * 100) : 0;
                  const contact = wo.contactId ? contactsMap[wo.contactId] : null;
                  const project = wo.projectId ? projectsMap[wo.projectId] : null;
                  const isInternal = wo.workType === 'internal' || !wo.contactId;

                  return (
                    <tr
                      key={wo.id}
                      onClick={() => setSelectedWorkOrderId(wo.id)}
                      className="group cursor-pointer hover:bg-slate-50/80 dark:hover:bg-slate-800/35 transition-colors"
                    >
                      <td className="py-3.5 pl-5 pr-4 align-top">
                        <p className="text-base font-semibold text-slate-900 dark:text-slate-100 group-hover:text-[#0c6b53] dark:group-hover:text-emerald-400 transition-colors">
                          {wo.title || 'Work Order'}
                        </p>
                        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                          <span className="tabular-nums">{wo.workOrderNumber}</span>
                          {wo.locationName ? ` · ${wo.locationName}` : ''}
                        </p>
                      </td>

                      <td className="py-3.5 px-4 align-top">
                        <p className="font-medium text-slate-800 dark:text-slate-200">
                          {isInternal
                            ? 'Internal'
                            : wo.companyName || contact?.businessName || contact?.name || 'Client'}
                        </p>
                        {project && (
                          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{project.name}</p>
                        )}
                      </td>

                      <td className="py-3.5 px-4 align-top">
                        {total === 0 ? (
                          <span className="text-xs text-slate-400">No tasks yet</span>
                        ) : (
                          <div className="w-32 space-y-1.5">
                            <p className="text-xs font-medium text-slate-700 dark:text-slate-300 tabular-nums">
                              {done} of {total} {total === 1 ? 'task' : 'tasks'}
                            </p>
                            <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                              <div
                                className="h-full rounded-full bg-[#0c6b53] dark:bg-emerald-500 transition-all"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </div>
                        )}
                      </td>

                      <td className="py-3.5 px-4 align-top text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                        {meta?.nextScheduled ? (
                          <span className="inline-flex items-center gap-1 font-medium">
                            <CalendarDays className="h-3.5 w-3.5 text-slate-400" />
                            {format(meta.nextScheduled, 'MMM d, h:mm a')}
                          </span>
                        ) : (
                          <span className="text-slate-400">Unscheduled</span>
                        )}
                      </td>

                      <td className="py-3.5 pl-4 pr-5 align-top text-right">
                        <div className="inline-flex items-center gap-2">
                          <span
                            className={cn(
                              'inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold',
                              wo.status === 'completed'
                                ? 'bg-[#e6f4ee] text-[#0c6b53] dark:bg-emerald-950/60 dark:text-emerald-300'
                                : wo.status === 'in_progress'
                                  ? 'bg-[#fff3d6] text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                                  : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
                            )}
                          >
                            {wo.status === 'completed'
                              ? 'Completed'
                              : wo.status === 'in_progress'
                                ? 'In progress'
                                : wo.status === 'scheduled'
                                  ? 'Scheduled'
                                  : 'Open'}
                          </span>
                          <ChevronRight className="h-4 w-4 text-slate-400 group-hover:text-[#0c6b53]" />
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Create Work Order Dialog (Client vs Internal + Optional Project + Multi-Task Builder) */}
      <Dialog open={isCreateOpen} onOpenChange={setIsCreateOpen}>
        <DialogContent className="sm:max-w-2xl max-h-[92vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-slate-900 dark:text-slate-100">Create work order</DialogTitle>
            <DialogDescription>
              Create client or internal work with an auto-generated reference number and one or more Ogeemo tasks.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={(e) => void handleCreateWorkOrder(e)} className="space-y-4">
            {/* Client vs Internal Toggle */}
            <div className="space-y-1.5">
              <Label>Work type</Label>
              <div className="grid grid-cols-2 gap-2 rounded-lg bg-slate-100/80 dark:bg-slate-950 p-1">
                <button
                  type="button"
                  onClick={() => setWorkType('client')}
                  className={cn(
                    'rounded-md py-2 text-sm font-semibold transition-colors',
                    workType === 'client'
                      ? 'bg-white dark:bg-slate-800 text-[#0c6b53] dark:text-emerald-300 shadow-2xs'
                      : 'text-slate-600 dark:text-slate-400',
                  )}
                >
                  Client work
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setWorkType('internal');
                    if (!createLocation) setCreateLocation('Main yard');
                  }}
                  className={cn(
                    'rounded-md py-2 text-sm font-semibold transition-colors',
                    workType === 'internal'
                      ? 'bg-white dark:bg-slate-800 text-[#0c6b53] dark:text-emerald-300 shadow-2xs'
                      : 'text-slate-600 dark:text-slate-400',
                  )}
                >
                  Internal work
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {workType === 'client' && (
                <div className="space-y-1.5">
                  <Label htmlFor="wo-create-client">Client (required)</Label>
                  <Select value={createContactId} onValueChange={handleCreateContactChange}>
                    <SelectTrigger id="wo-create-client">
                      <SelectValue placeholder="Choose client contact…" />
                    </SelectTrigger>
                    <SelectContent>
                      {sortedContacts.map((c) => (
                        <SelectItem key={c.id} value={c.id}>
                          {c.businessName || c.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}

              <div className={cn('space-y-1.5', workType === 'internal' && 'sm:col-span-2')}>
                <Label htmlFor="wo-create-project">Project (optional)</Label>
                <Select value={createProjectId} onValueChange={setCreateProjectId}>
                  <SelectTrigger id="wo-create-project">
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
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="wo-create-title">Work description</Label>
                <Input
                  id="wo-create-title"
                  value={createTitle}
                  onChange={(e) => setCreateTitle(e.target.value)}
                  placeholder="e.g. Winter entrance maintenance, Yard cleanup"
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="wo-create-location">Worksite / location</Label>
                <Input
                  id="wo-create-location"
                  value={createLocation}
                  onChange={(e) => setCreateLocation(e.target.value)}
                  placeholder={workType === 'internal' ? 'e.g. Main yard' : 'Street address or site name'}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="wo-create-notes">Work instructions (optional)</Label>
                <Textarea
                  id="wo-create-notes"
                  rows={2}
                  value={createNotes}
                  onChange={(e) => setCreateNotes(e.target.value)}
                  placeholder="Scope of work or deliverables…"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="wo-create-access">Site access notes (optional)</Label>
                <Textarea
                  id="wo-create-access"
                  rows={2}
                  value={createAccessNotes}
                  onChange={(e) => setCreateAccessNotes(e.target.value)}
                  placeholder="Gate code, key location, parking…"
                />
              </div>
            </div>

            {/* Multiple Tasks Builder */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-3 bg-slate-50/50 dark:bg-slate-950/40">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">Tasks in this work order</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Each task can be assigned and scheduled independently—or left unassigned/unscheduled.
                  </p>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setDraftTasks((prev) => [...prev, makeDraftTask(format(new Date(), 'yyyy-MM-dd'))])}
                >
                  <Plus className="mr-1 h-3.5 w-3.5" />
                  Add task
                </Button>
              </div>

              <div className="space-y-2.5">
                {draftTasks.map((dt, idx) => (
                  <div
                    key={dt.id}
                    className="rounded-lg border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 space-y-2.5"
                  >
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold text-slate-400 tabular-nums w-5">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      <Input
                        value={dt.title}
                        onChange={(e) =>
                          setDraftTasks((prev) =>
                            prev.map((row) => (row.id === dt.id ? { ...row, title: e.target.value } : row)),
                          )
                        }
                        placeholder="Task description (e.g. Remove waste, Check site access)"
                        className="h-9 flex-1"
                      />
                      {draftTasks.length > 1 && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          onClick={() => setDraftTasks((prev) => prev.filter((row) => row.id !== dt.id))}
                          className="h-8 w-8 text-slate-400 hover:text-red-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      )}
                    </div>

                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 pl-7">
                      <Select
                        value={dt.crewKey}
                        onValueChange={(v) =>
                          setDraftTasks((prev) =>
                            prev.map((row) => (row.id === dt.id ? { ...row, crewKey: v } : row)),
                          )
                        }
                      >
                        <SelectTrigger className="h-8 text-xs">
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

                      <label className="flex items-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-300 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={dt.scheduleEnabled}
                          onChange={(e) =>
                            setDraftTasks((prev) =>
                              prev.map((row) =>
                                row.id === dt.id ? { ...row, scheduleEnabled: e.target.checked } : row,
                              ),
                            )
                          }
                          className="h-3.5 w-3.5 accent-[#0c6b53]"
                        />
                        Schedule date &amp; time
                      </label>
                    </div>

                    {dt.scheduleEnabled && (
                      <div className="grid grid-cols-3 gap-2 pl-7">
                        <Input
                          type="date"
                          value={dt.date}
                          onChange={(e) =>
                            setDraftTasks((prev) =>
                              prev.map((row) => (row.id === dt.id ? { ...row, date: e.target.value } : row)),
                            )
                          }
                          className="h-8 text-xs tabular-nums"
                        />
                        <Input
                          type="time"
                          value={dt.startTime}
                          onChange={(e) =>
                            setDraftTasks((prev) =>
                              prev.map((row) => (row.id === dt.id ? { ...row, startTime: e.target.value } : row)),
                            )
                          }
                          className="h-8 text-xs tabular-nums"
                        />
                        <Input
                          type="time"
                          value={dt.endTime}
                          onChange={(e) =>
                            setDraftTasks((prev) =>
                              prev.map((row) => (row.id === dt.id ? { ...row, endTime: e.target.value } : row)),
                            )
                          }
                          className="h-8 text-xs tabular-nums"
                        />
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setIsCreateOpen(false)}>
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={isCreatingWo}
                className="bg-[#0c6b53] hover:bg-[#095541] text-white font-semibold"
              >
                {isCreatingWo && <LoaderCircle className="mr-1.5 h-4 w-4 animate-spin" />}
                Create work order
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
