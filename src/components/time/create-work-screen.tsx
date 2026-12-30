'use client';

import React, { useEffect, useState } from 'react';
import { format as formatDate, set } from 'date-fns';
import {
  Calendar as CalendarIcon,
  Check,
  ChevronLeft,
  Clock,
  Flag,
  LoaderCircle,
  Play,
  Trash2,
} from 'lucide-react';

import { Button } from '@/components/ui/button';
import { OgeemoIcon } from '@/components/icons/ogeemo-icons';
import { CustomCalendar } from '@/components/ui/custom-calendar';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { ClientPickerField, ProjectPickerField, WorkerPickerField } from '@/components/time/activity-entity-pickers';
import { InlineProjectBuilder } from '@/components/projects/inline-project-builder';
import { useAuth } from '@/context/auth-context';
import { useToast } from '@/hooks/use-toast';
import { type ActivityReferenceData } from '@/hooks/use-activity-reference-data';
import {
  DEFAULT_BILLABLE_RATE,
  PRIORITY_OPTIONS,
  priorityToUrgency,
  resolveClientBillingRate,
  urgencyToPriority,
  type PriorityLevel,
} from '@/lib/activity-manager-options';
import { presetHourValue, presetMinuteValue, resolveScheduledWindow } from '@/lib/schedule-dates';
import { cn } from '@/lib/utils';
import { addTask, deleteTask, updateTask, type Project } from '@/services/project-service';
import { type Contact } from '@/services/contact-service';
import { type Event as TaskEvent, type TaskStatus } from '@/types/calendar-types';

const HOUR_OPTIONS = Array.from({ length: 24 }, (_, i) => ({
  value: String(i).padStart(2, '0'),
  label: formatDate(set(new Date(), { hours: i }), 'h a'),
}));

const MINUTE_OPTIONS = Array.from({ length: 12 }, (_, i) => {
  const minutes = i * 5;
  return { value: String(minutes).padStart(2, '0'), label: `:${String(minutes).padStart(2, '0')}` };
});

export type CreateWorkType = 'task' | 'appointment' | 'project';

export interface CreateWorkInitialValues {
  title?: string;
  description?: string;
  notes?: string;
  contactId?: string | null;
  projectId?: string | null;
  start?: Date;
  end?: Date;
}

interface CreateWorkScreenProps {
  initialWorkType?: CreateWorkType;
  eventToEdit?: TaskEvent | null;
  projectToEditId?: string | null;
  initialValues?: CreateWorkInitialValues;
  data: ActivityReferenceData;
  backLabel?: string;
  onBack: () => void;
  onSaved: () => void;
  onProjectCreated?: (project: Project) => void;
  onProjectUpdated?: (projectId: string) => void;
  onStartTimer?: (event: TaskEvent) => void;
}

export function CreateWorkScreen({
  initialWorkType = 'task',
  eventToEdit = null,
  projectToEditId = null,
  initialValues,
  data,
  backLabel = 'Activity Manager',
  onBack,
  onSaved,
  onProjectCreated,
  onProjectUpdated,
  onStartTimer,
}: CreateWorkScreenProps) {
  const { user } = useAuth();
  const { toast } = useToast();

  const [workType, setWorkType] = useState<CreateWorkType>(
    projectToEditId
      ? 'project'
      : eventToEdit?.activityType === 'appointment'
        ? 'appointment'
        : eventToEdit
          ? 'task'
          : initialWorkType,
  );
  const [subject, setSubject] = useState(eventToEdit?.title || initialValues?.title || '');
  const [description, setDescription] = useState(eventToEdit?.description || initialValues?.description || '');
  const [notes, setNotes] = useState(eventToEdit?.notes || initialValues?.notes || '');
  const [status, setStatus] = useState<TaskStatus>(eventToEdit?.status || 'todo');
  const [selectedContactId, setSelectedContactId] = useState<string | null>(
    eventToEdit?.contactId ?? initialValues?.contactId ?? null,
  );
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(
    eventToEdit?.projectId ?? initialValues?.projectId ?? null,
  );
  const [selectedWorkerId, setSelectedWorkerId] = useState<string | null>(
    () => eventToEdit?.workerId ?? user?.uid ?? null,
  );
  const [priority, setPriority] = useState<PriorityLevel>(() => urgencyToPriority(eventToEdit?.urgency));
  const [isBillable, setIsBillable] = useState(Boolean(eventToEdit?.isBillable));
  const [billableRate, setBillableRate] = useState<number>(
    typeof eventToEdit?.billableRate === 'number' && eventToEdit.billableRate > 0
      ? eventToEdit.billableRate
      : DEFAULT_BILLABLE_RATE,
  );

  const now = new Date();
  const seedStart = eventToEdit?.start ? new Date(eventToEdit.start) : initialValues?.start ?? now;
  const seedEnd = eventToEdit?.end ? new Date(eventToEdit.end) : initialValues?.end;
  const [startDate, setStartDate] = useState<Date | undefined>(seedStart);
  const [dueDate, setDueDate] = useState<Date | undefined>(
    eventToEdit?.dueDate ? new Date(eventToEdit.dueDate) : seedEnd ?? seedStart,
  );
  const [includeTime, setIncludeTime] = useState<boolean>(
    eventToEdit
      ? Boolean(eventToEdit.isScheduled && eventToEdit.start)
      : initialWorkType === 'appointment' || Boolean(initialValues?.start),
  );
  const [startHour, setStartHour] = useState<string>(() => presetHourValue(seedStart));
  const [startMinute, setStartMinute] = useState<string>(() => presetMinuteValue(seedStart));
  const [endHour, setEndHour] = useState<string>(() => {
    if (seedEnd) return presetHourValue(seedEnd);
    const nextH = (parseInt(presetHourValue(seedStart), 10) + 1) % 24;
    return String(nextH).padStart(2, '0');
  });
  const [endMinute, setEndMinute] = useState<string>(() => (seedEnd ? presetMinuteValue(seedEnd) : presetMinuteValue(seedStart)));

  useEffect(() => {
    if (projectToEditId) {
      setWorkType('project');
    }
  }, [projectToEditId]);

  useEffect(() => {
    if (!eventToEdit) return;
    setWorkType(eventToEdit.activityType === 'appointment' ? 'appointment' : 'task');
    setSubject(eventToEdit.title || '');
    setDescription(eventToEdit.description || '');
    setNotes(eventToEdit.notes || '');
    setStatus(eventToEdit.status || 'todo');
    setSelectedContactId(eventToEdit.contactId ?? null);
    setSelectedProjectId(eventToEdit.projectId ?? null);
    setSelectedWorkerId(eventToEdit.workerId ?? user?.uid ?? null);
    setPriority(urgencyToPriority(eventToEdit.urgency));
    setIsBillable(Boolean(eventToEdit.isBillable));
    if (typeof eventToEdit.billableRate === 'number' && eventToEdit.billableRate > 0) {
      setBillableRate(eventToEdit.billableRate);
    }
    if (eventToEdit.start) {
      const s = new Date(eventToEdit.start);
      setStartDate(s);
      setStartHour(String(s.getHours()).padStart(2, '0'));
      setStartMinute(presetMinuteValue(s));
      setIncludeTime(Boolean(eventToEdit.isScheduled));
    }
    if (eventToEdit.end) {
      const e = new Date(eventToEdit.end);
      setEndHour(String(e.getHours()).padStart(2, '0'));
      setEndMinute(presetMinuteValue(e));
    }
    if (eventToEdit.dueDate) {
      setDueDate(new Date(eventToEdit.dueDate));
    } else if (eventToEdit.end) {
      setDueDate(new Date(eventToEdit.end));
    }
  }, [eventToEdit, user?.uid]);

  const [isStartOpen, setIsStartOpen] = useState(false);
  const [isDueOpen, setIsDueOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  const selectedContact = data.contacts.find((c) => c.id === selectedContactId);

  const handleWorkTypeChange = (next: CreateWorkType) => {
    setWorkType(next);
    if (next === 'appointment') {
      setIncludeTime(true);
    }
  };

  const handleSelectContact = (contactId: string | null, contact?: Contact) => {
    setSelectedContactId(contactId);
    if (contactId) {
      const found = contact ?? data.contacts.find((c) => c.id === contactId);
      setBillableRate(resolveClientBillingRate(found, billableRate));
    }
  };

  const handleDelete = async () => {
    if (!eventToEdit || isSaving) return;
    setIsSaving(true);
    try {
      await deleteTask(eventToEdit.id);
      await data.reloadEvents();
      toast({ title: 'Work Item Deleted' });
      onSaved();
    } catch (error: any) {
      toast({ variant: 'destructive', title: 'Failed to delete', description: error.message });
    } finally {
      setIsSaving(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || isSaving || workType === 'project') return;
    if (!subject.trim()) {
      toast({ variant: 'destructive', title: 'Missing Subject', description: 'Enter a subject for this work item.' });
      return;
    }

    const schedule = resolveScheduledWindow({
      enabled: Boolean(startDate),
      startDate,
      endDate: dueDate || startDate,
      isAllDay: !includeTime,
      startTimeTouched: true,
      startHour,
      startMinute,
      endHour,
      endMinute,
      now: new Date(),
    });

    const combinedDescription =
      notes.trim() && description.trim() !== notes.trim()
        ? [description.trim(), notes.trim()].filter(Boolean).join('\n\n')
        : description.trim();

    const payload = {
      title: subject.trim(),
      description: combinedDescription,
      ...(notes.trim() ? { notes: notes.trim() } : {}),
      ...(schedule.start ? { start: schedule.start } : {}),
      ...(schedule.end ? { end: schedule.end } : {}),
      dueDate: dueDate ?? null,
      isScheduled: schedule.isScheduled,
      status,
      projectId: selectedProjectId,
      contactId: selectedContactId,
      workerId: selectedWorkerId || user.uid,
      urgency: priorityToUrgency(priority),
      isBillable,
      billableRate: isBillable ? Number(billableRate) || 0 : 0,
      activityType: workType,
    };

    setIsSaving(true);
    try {
      if (eventToEdit) {
        await updateTask(eventToEdit.id, payload);
        toast({ title: workType === 'appointment' ? 'Appointment Updated' : 'Task Updated' });
      } else {
        await addTask({
          ...payload,
          position: 0,
          userId: user.uid,
        });
        toast({
          title: workType === 'appointment' ? 'Appointment Scheduled' : 'Task Created',
          description: schedule.isScheduled ? 'Added to your Activity Manager and Calendar.' : 'Saved to your Activity Manager.',
        });
      }
      await data.reloadEvents();
      onSaved();
    } catch (error: any) {
      toast({ variant: 'destructive', title: 'Failed to save work', description: error.message });
    } finally {
      setIsSaving(false);
    }
  };

  const headingTitle = projectToEditId
    ? 'Edit Project'
    : eventToEdit
      ? workType === 'appointment'
        ? 'Edit Appointment'
        : 'Edit Task'
      : workType === 'project' && backLabel === 'Projects'
        ? 'Create a Project'
        : 'Create or Schedule Work';

  const headingSubtitle = projectToEditId
    ? 'Update project details, lead, dates, status, and location.'
    : eventToEdit
      ? 'Update the details, schedule, or status of this work item.'
      : workType === 'project'
        ? 'Establish a new project and start planning the work.'
        : 'Create a task, schedule an appointment, or establish a new project.';

  const headerIcon: 'projects' | 'to-do-list' | 'calendar' =
    projectToEditId || workType === 'project'
      ? 'projects'
      : workType === 'task'
        ? 'to-do-list'
        : 'calendar';

  const workTypeCards: ReadonlyArray<{
    id: CreateWorkType;
    title: string;
    subtitle: string;
    icon: 'to-do-list' | 'calendar' | 'projects';
  }> = eventToEdit
    ? [
        { id: 'task', title: 'Task', subtitle: 'A specific piece of work', icon: 'to-do-list' },
        { id: 'appointment', title: 'Appointment', subtitle: 'A scheduled meeting or visit', icon: 'calendar' },
      ]
    : [
        { id: 'task', title: 'Task', subtitle: 'A specific piece of work', icon: 'to-do-list' },
        { id: 'appointment', title: 'Appointment', subtitle: 'A scheduled meeting or visit', icon: 'calendar' },
        { id: 'project', title: 'Project', subtitle: 'A larger body of work', icon: 'projects' },
      ];

  return (
    <div className="mx-auto w-full max-w-5xl space-y-6 px-4 py-6 sm:px-8 sm:py-8">
      {/* Contextual back breadcrumb */}
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-1 text-sm font-medium text-[#0c6b53] dark:text-emerald-400 transition-opacity hover:opacity-80"
      >
        <ChevronLeft className="h-4 w-4" />
        <span>Back to {backLabel}</span>
      </button>

      {/* Page heading matching Projects landing page header */}
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-2 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
            <OgeemoIcon name={headerIcon} className="h-10 w-10" framed={false} />
          </div>
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold font-headline tracking-tight text-slate-900 dark:text-slate-100 leading-tight">
              {headingTitle}
            </h1>
            <p className="mt-0.5 text-sm sm:text-base text-slate-500 dark:text-slate-400">
              {headingSubtitle}
            </p>
          </div>
        </div>

        {eventToEdit && onStartTimer && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onStartTimer(eventToEdit)}
            className="h-10 rounded-xl border-slate-200/90 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 text-sm font-semibold text-[#0c6b53] dark:text-emerald-300 hover:border-[#0c6b53]/40 hover:bg-emerald-50/70 whitespace-nowrap"
          >
            <Play className="mr-1.5 h-3.5 w-3.5 fill-current" /> Start Timer
          </Button>
        )}
      </header>

      {/* 3-card Work Type selector (hidden only when editing an existing Project) */}
      {!projectToEditId && (
        <div
          role="radiogroup"
          aria-label="Work type"
          className={cn(
            'grid grid-cols-1 gap-4',
            eventToEdit ? 'sm:grid-cols-2' : 'sm:grid-cols-3',
          )}
        >
          {workTypeCards.map((card) => {
            const isSelected = workType === card.id;
            return (
              <button
                key={card.id}
                type="button"
                role="radio"
                aria-checked={isSelected}
                onClick={() => handleWorkTypeChange(card.id)}
                className={cn(
                  'relative flex items-center gap-4 rounded-2xl border px-5 py-4 text-left shadow-[0_1px_2px_rgba(15,23,42,0.03)] transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40',
                  isSelected
                    ? 'border-[1.5px] border-[#0c6b53] bg-emerald-50/35 dark:bg-emerald-950/25'
                    : 'border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 hover:-translate-y-0.5 hover:border-[#0c6b53]/40 hover:shadow-[0_8px_20px_-10px_rgba(15,23,42,0.14)]',
                )}
              >
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-slate-200/70 dark:border-slate-800 bg-white dark:bg-slate-900 p-1.5">
                  <OgeemoIcon name={card.icon} className="h-9 w-9" framed={false} />
                </div>
                <div className="min-w-0 pr-5">
                  <span
                    className={cn(
                      'block text-[15px] font-bold leading-snug',
                      isSelected ? 'text-[#0c6b53] dark:text-emerald-300' : 'text-slate-900 dark:text-slate-100',
                    )}
                  >
                    {card.title}
                  </span>
                  <span className="mt-0.5 block text-xs text-slate-500 dark:text-slate-400">
                    {card.subtitle}
                  </span>
                </div>
                {isSelected && (
                  <span
                    aria-hidden="true"
                    className="absolute right-3.5 top-3.5 flex h-5 w-5 items-center justify-center rounded-full bg-[#0c6b53] text-white"
                  >
                    <Check className="h-3 w-3 stroke-[3]" />
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}

      {/* Main Single-Elevation Form Card */}
      <section className="rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-7 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
        {workType === 'project' ? (
          <InlineProjectBuilder
            data={data}
            projectToEditId={projectToEditId}
            initialValues={{
              name: subject || initialValues?.title,
              description: description || initialValues?.description,
              contactId: selectedContactId ?? initialValues?.contactId ?? null,
              startDate: initialValues?.start,
              endDate: initialValues?.end,
            }}
            onCancel={onBack}
            onCreated={onProjectCreated}
            onUpdated={onProjectUpdated}
          />
        ) : (
          <form onSubmit={handleSave} className="space-y-5">
            {/* Subject */}
            <div className="space-y-1.5">
              <Label htmlFor="work-subject" className="text-[13px] font-medium text-slate-700 dark:text-slate-200">
                {workType === 'appointment' ? 'Appointment title' : 'Task subject'} <span className="text-primary">*</span>
              </Label>
              <Input
                id="work-subject"
                placeholder={
                  workType === 'appointment'
                    ? 'e.g. Site Walkthrough – Oakridge Centre'
                    : 'e.g. Weekly Property Maintenance – Oakridge Centre'
                }
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                className="h-10 rounded-lg border-slate-200/90 dark:border-slate-700 bg-white dark:bg-slate-950/60"
                autoFocus
              />
            </div>

            {/* Description */}
            <div className="space-y-1.5">
              <Label htmlFor="work-description" className="text-[13px] font-medium text-slate-700 dark:text-slate-200">
                Description <span className="font-normal text-slate-400 dark:text-slate-500">(optional)</span>
              </Label>
              <Textarea
                id="work-description"
                rows={3}
                placeholder="Describe the work to be completed..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="rounded-lg border-slate-200/90 dark:border-slate-700 bg-white dark:bg-slate-950/60 resize-y"
              />
            </div>

            {/* Entity pickers: Client, Project, Assigned To */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <ClientPickerField
                data={data}
                selectedContactId={selectedContactId}
                onSelectContact={handleSelectContact}
                optionalLabel
              />
              <ProjectPickerField
                data={data}
                selectedProjectId={selectedProjectId}
                onSelectProject={setSelectedProjectId}
                optionalLabel
              />
              <WorkerPickerField
                data={data}
                selectedWorkerId={selectedWorkerId}
                onSelectWorker={setSelectedWorkerId}
              />
            </div>

            {/* Dates & Priority */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label className="text-[13px] font-medium text-slate-700 dark:text-slate-200">Start date</Label>
                <Popover open={isStartOpen} onOpenChange={setIsStartOpen}>
                  <PopoverTrigger asChild>
                    <Button
                      type="button"
                      variant="outline"
                      className="h-10 w-full justify-between rounded-lg border-slate-200/90 dark:border-slate-700 bg-white dark:bg-slate-950/60 px-3 font-normal"
                    >
                      <span className={cn('tabular-nums', startDate ? 'text-slate-900 dark:text-slate-100' : 'text-slate-400 dark:text-slate-500')}>
                        {startDate ? formatDate(startDate, 'EEE, MMM d, yyyy') : 'Select start date'}
                      </span>
                      <CalendarIcon className="h-4 w-4 shrink-0 text-primary/80" />
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-auto p-0" align="start">
                    <CustomCalendar
                      mode="single"
                      selected={startDate}
                      onSelect={(d) => {
                        setStartDate(d);
                        if (d && (!dueDate || dueDate < d)) setDueDate(d);
                        setIsStartOpen(false);
                      }}
                      initialFocus
                    />
                  </PopoverContent>
                </Popover>
              </div>

              <div className="space-y-1.5">
                <Label className="text-[13px] font-medium text-slate-700 dark:text-slate-200">
                  {workType === 'appointment' ? 'End date' : 'Due date'}
                </Label>
                <Popover open={isDueOpen} onOpenChange={setIsDueOpen}>
                  <PopoverTrigger asChild>
                    <Button
                      type="button"
                      variant="outline"
                      className="h-10 w-full justify-between rounded-lg border-slate-200/90 dark:border-slate-700 bg-white dark:bg-slate-950/60 px-3 font-normal"
                    >
                      <span className={cn('tabular-nums', dueDate ? 'text-slate-900 dark:text-slate-100' : 'text-slate-400 dark:text-slate-500')}>
                        {dueDate ? formatDate(dueDate, 'EEE, MMM d, yyyy') : 'Select due date'}
                      </span>
                      <CalendarIcon className="h-4 w-4 shrink-0 text-primary/80" />
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-auto p-0" align="start">
                    <CustomCalendar
                      mode="single"
                      selected={dueDate}
                      onSelect={(d) => {
                        setDueDate(d);
                        setIsDueOpen(false);
                      }}
                      initialFocus
                    />
                  </PopoverContent>
                </Popover>
              </div>

              <div className="space-y-1.5">
                <Label className="text-[13px] font-medium text-slate-700 dark:text-slate-200">Priority</Label>
                <Select value={priority} onValueChange={(v) => setPriority(v as PriorityLevel)}>
                  <SelectTrigger className="h-10 rounded-lg border-slate-200/90 dark:border-slate-700 bg-white dark:bg-slate-950/60">
                    <span className="flex items-center gap-2">
                      <Flag className="h-4 w-4 text-slate-400" />
                      <SelectValue />
                    </span>
                  </SelectTrigger>
                  <SelectContent>
                    {PRIORITY_OPTIONS.map((opt) => (
                      <SelectItem key={opt.value} value={opt.value}>
                        {opt.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* Specific Calendar Time section */}
            <div className="rounded-xl border border-slate-200/85 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/40 p-4 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Clock className="h-4 w-4 text-primary" />
                  <Label htmlFor="work-include-time" className="text-sm font-medium text-slate-800 dark:text-slate-200 cursor-pointer">
                    Set Specific Calendar Time
                  </Label>
                </div>
                <Switch
                  id="work-include-time"
                  checked={includeTime}
                  onCheckedChange={setIncludeTime}
                />
              </div>
              {includeTime && (
                <div className="grid grid-cols-1 gap-4 pt-1 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label className="text-xs text-slate-500 dark:text-slate-400">Start Time</Label>
                    <div className="flex gap-2">
                      <Select value={startHour} onValueChange={setStartHour}>
                        <SelectTrigger className="h-9 rounded-lg bg-white dark:bg-slate-900 text-xs tabular-nums">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {HOUR_OPTIONS.map((o) => (
                            <SelectItem key={o.value} value={o.value}>
                              {o.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <Select value={startMinute} onValueChange={setStartMinute}>
                        <SelectTrigger className="h-9 rounded-lg bg-white dark:bg-slate-900 text-xs tabular-nums">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {MINUTE_OPTIONS.map((o) => (
                            <SelectItem key={o.value} value={o.value}>
                              {o.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs text-slate-500 dark:text-slate-400">End Time</Label>
                    <div className="flex gap-2">
                      <Select value={endHour} onValueChange={setEndHour}>
                        <SelectTrigger className="h-9 rounded-lg bg-white dark:bg-slate-900 text-xs tabular-nums">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {HOUR_OPTIONS.map((o) => (
                            <SelectItem key={o.value} value={o.value}>
                              {o.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <Select value={endMinute} onValueChange={setEndMinute}>
                        <SelectTrigger className="h-9 rounded-lg bg-white dark:bg-slate-900 text-xs tabular-nums">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {MINUTE_OPTIONS.map((o) => (
                            <SelectItem key={o.value} value={o.value}>
                              {o.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Notes */}
            <div className="space-y-1.5">
              <Label htmlFor="work-notes" className="text-[13px] font-medium text-slate-700 dark:text-slate-200">
                Notes <span className="font-normal text-slate-400 dark:text-slate-500">(optional)</span>
              </Label>
              <Textarea
                id="work-notes"
                rows={3}
                placeholder="Bring equipment and confirm gate access with property manager..."
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="rounded-lg border-slate-200/90 dark:border-slate-700 bg-white dark:bg-slate-950/60 resize-y"
              />
            </div>

            {/* Footer bar */}
            <div className="flex flex-wrap items-center justify-between gap-4 border-t border-slate-100 dark:border-slate-800 pt-5">
              <div className="flex flex-wrap items-center gap-4">
                <div className="flex items-center gap-2.5">
                  <Switch
                    id="work-billable"
                    checked={isBillable}
                    onCheckedChange={setIsBillable}
                  />
                  <Label htmlFor="work-billable" className="text-sm font-medium text-slate-700 dark:text-slate-200 cursor-pointer tabular-nums">
                    Billable {selectedContact ? `($${billableRate}/hr)` : ''}
                  </Label>
                </div>
                {eventToEdit && (
                  <div className="flex items-center gap-2">
                    <Label className="text-xs text-slate-500 dark:text-slate-400">Status:</Label>
                    <Select value={status} onValueChange={(v) => setStatus(v as TaskStatus)}>
                      <SelectTrigger className="h-8 w-32 rounded-lg text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="todo">To Do</SelectItem>
                        <SelectItem value="inProgress">In Progress</SelectItem>
                        <SelectItem value="done">Done</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                )}
              </div>

              <div className="flex items-center gap-3">
                {eventToEdit && (
                  <Button
                    type="button"
                    variant="outline"
                    className="h-10 rounded-lg text-destructive border-slate-200/90 dark:border-slate-700"
                    onClick={() => void handleDelete()}
                    disabled={isSaving}
                  >
                    <Trash2 className="mr-1.5 h-4 w-4" /> Delete
                  </Button>
                )}
                <Button
                  type="button"
                  variant="outline"
                  onClick={onBack}
                  disabled={isSaving}
                  className="h-10 rounded-lg border-slate-200/90 dark:border-slate-700 px-5 text-sm font-medium whitespace-nowrap"
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={isSaving}
                  className="h-10 rounded-lg px-6 text-sm font-medium whitespace-nowrap"
                >
                  {isSaving && <LoaderCircle className="mr-2 h-4 w-4 animate-spin" />}
                  {isSaving
                    ? 'Saving...'
                    : eventToEdit
                      ? 'Save changes'
                      : workType === 'appointment'
                        ? 'Schedule appointment'
                        : 'Create task'}
                </Button>
              </div>
            </div>
          </form>
        )}
      </section>
    </div>
  );
}
