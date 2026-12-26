'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { format as formatDate, set } from 'date-fns';
import {
  ArrowLeft,
  Calendar as CalendarIcon,
  CalendarCheck,
  ClipboardList,
  Clock,
  Flag,
  Folder,
  Play,
  Trash2,
} from 'lucide-react';

import { Button } from '@/components/ui/button';
import { OgeemoIcon } from '@/components/icons/ogeemo-icons';
import { Card, CardContent } from '@/components/ui/card';
import { CustomCalendar } from '@/components/ui/custom-calendar';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { ClientPickerField, ProjectPickerField, WorkerPickerField } from '@/components/time/activity-entity-pickers';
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
import { addTask, deleteTask, updateTask } from '@/services/project-service';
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
  initialWorkType?: 'task' | 'appointment';
  eventToEdit?: TaskEvent | null;
  initialValues?: CreateWorkInitialValues;
  data: ActivityReferenceData;
  onBack: () => void;
  onSaved: () => void;
  onStartTimer?: (event: TaskEvent) => void;
}

export function CreateWorkScreen({
  initialWorkType = 'task',
  eventToEdit = null,
  initialValues,
  data,
  onBack,
  onSaved,
  onStartTimer,
}: CreateWorkScreenProps) {
  const { user } = useAuth();
  const { toast } = useToast();
  const router = useRouter();

  const [workType, setWorkType] = useState<'task' | 'appointment'>(
    eventToEdit?.activityType === 'appointment' ? 'appointment' : initialWorkType,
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
    eventToEdit ? Boolean(eventToEdit.isScheduled && eventToEdit.start) : initialWorkType === 'appointment' || Boolean(initialValues?.start),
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

  const handleWorkTypeChange = (next: string) => {
    if (next === 'project') {
      router.push('/projects/create');
      return;
    }
    const type = next === 'appointment' ? 'appointment' : 'task';
    setWorkType(type);
    if (type === 'appointment') {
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
    if (!user || isSaving) return;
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

  return (
    <div className="mx-auto w-full max-w-4xl space-y-4 p-4 sm:p-6 text-black">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-primary transition-colors"
      >
        <ArrowLeft className="h-4 w-4" /> Activity Manager
      </button>

      <Card className="shadow-md border-black/10">
        <CardContent className="p-6 sm:p-8">
          <form onSubmit={handleSave} className="space-y-6">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b pb-5">
              <div className="flex items-start gap-4">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border bg-white p-1.5 shadow-xs">
                  <OgeemoIcon name="calendar" className="h-9 w-9" framed={false} />
                </div>
                <div>
                  <h1 className="text-2xl font-bold font-headline text-primary">
                    {eventToEdit
                      ? workType === 'appointment'
                        ? 'Edit Appointment'
                        : 'Edit Task'
                      : 'Create or Schedule Work'}
                  </h1>
                  <p className="text-sm text-muted-foreground mt-0.5">
                    {eventToEdit
                      ? 'Update the details, schedule or status of this work item.'
                      : 'Create tasks, appointments, projects and work assignments.'}
                  </p>
                </div>
              </div>
              {eventToEdit && onStartTimer && (
                <Button type="button" variant="outline" size="sm" onClick={() => onStartTimer(eventToEdit)}>
                  <Play className="mr-1.5 h-3.5 w-3.5 fill-current text-primary" /> Start Timer
                </Button>
              )}
            </div>

            <div className="space-y-2">
              <Label className="text-sm font-semibold">
                Work Type <span className="text-destructive">*</span>
              </Label>
              <RadioGroup
                value={workType}
                onValueChange={handleWorkTypeChange}
                className={cn(
                  'grid grid-cols-1 gap-3',
                  eventToEdit ? 'sm:grid-cols-2' : 'sm:grid-cols-3',
                )}
              >
                <Label
                  htmlFor="work-type-task"
                  className={cn(
                    'flex cursor-pointer items-start gap-3 rounded-xl border p-3.5 font-normal transition-colors',
                    workType === 'task' ? 'border-primary bg-primary/10' : 'hover:bg-muted/40',
                  )}
                >
                  <RadioGroupItem value="task" id="work-type-task" className="mt-1" />
                  <ClipboardList className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
                  <div>
                    <span className="block text-sm font-bold">Task</span>
                    <span className="block text-xs text-muted-foreground">
                      A specific piece of work to be completed.
                    </span>
                  </div>
                </Label>

                <Label
                  htmlFor="work-type-appointment"
                  className={cn(
                    'flex cursor-pointer items-start gap-3 rounded-xl border p-3.5 font-normal transition-colors',
                    workType === 'appointment' ? 'border-primary bg-primary/10' : 'hover:bg-muted/40',
                  )}
                >
                  <RadioGroupItem value="appointment" id="work-type-appointment" className="mt-1" />
                  <CalendarIcon className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
                  <div>
                    <span className="block text-sm font-bold">Appointment</span>
                    <span className="block text-xs text-muted-foreground">
                      A scheduled meeting or site visit.
                    </span>
                  </div>
                </Label>

                {!eventToEdit && (
                  <Label
                    htmlFor="work-type-project"
                    className="flex cursor-pointer items-start gap-3 rounded-xl border p-3.5 font-normal transition-colors hover:border-primary/40 hover:bg-muted/40"
                  >
                    <RadioGroupItem value="project" id="work-type-project" className="mt-1" />
                    <Folder className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
                    <div>
                      <span className="block text-sm font-bold">Project</span>
                      <span className="block text-xs text-muted-foreground">
                        Start a multi-task project in the project builder.
                      </span>
                    </div>
                  </Label>
                )}
              </RadioGroup>
            </div>
            <div className="space-y-2">
              <Label htmlFor="work-subject" className="text-sm font-semibold">
                Subject <span className="text-destructive">*</span>
              </Label>
              <Input
                id="work-subject"
                placeholder="e.g. Weekly Property Maintenance – Oakridge Centre"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                autoFocus
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="work-description" className="text-sm font-semibold">
                Description
              </Label>
              <Textarea
                id="work-description"
                rows={3}
                placeholder="Describe the work to be completed..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <ClientPickerField
                data={data}
                selectedContactId={selectedContactId}
                onSelectContact={handleSelectContact}
              />
              <ProjectPickerField
                data={data}
                selectedProjectId={selectedProjectId}
                onSelectProject={setSelectedProjectId}
              />
              <WorkerPickerField
                data={data}
                selectedWorkerId={selectedWorkerId}
                onSelectWorker={setSelectedWorkerId}
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="space-y-2">
                <Label className="text-sm font-semibold">Start Date</Label>
                <Popover open={isStartOpen} onOpenChange={setIsStartOpen}>
                  <PopoverTrigger asChild>
                    <Button type="button" variant="outline" className="h-10 w-full justify-between font-normal">
                      <span className="flex items-center gap-2">
                        <CalendarIcon className="h-4 w-4 text-muted-foreground" />
                        {startDate ? formatDate(startDate, 'EEE, MMM d, yyyy') : 'Select start date'}
                      </span>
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

              <div className="space-y-2">
                <Label className="text-sm font-semibold">
                  {workType === 'appointment' ? 'End Date' : 'Due Date'}
                </Label>
                <Popover open={isDueOpen} onOpenChange={setIsDueOpen}>
                  <PopoverTrigger asChild>
                    <Button type="button" variant="outline" className="h-10 w-full justify-between font-normal">
                      <span className="flex items-center gap-2">
                        <CalendarIcon className="h-4 w-4 text-muted-foreground" />
                        {dueDate ? formatDate(dueDate, 'EEE, MMM d, yyyy') : 'Select due date'}
                      </span>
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

              <div className="space-y-2">
                <Label className="text-sm font-semibold">Priority</Label>
                <Select value={priority} onValueChange={(v) => setPriority(v as PriorityLevel)}>
                  <SelectTrigger className="h-10">
                    <span className="flex items-center gap-2">
                      <Flag className="h-4 w-4 text-muted-foreground" />
                      <SelectValue />
                    </span>
                  </SelectTrigger>
                  <SelectContent>
                    {PRIORITY_OPTIONS.map((opt) => (
                      <SelectItem key={opt.value} value={opt.value}>
                        <span className={cn('inline-flex items-center rounded px-2 py-0.5 text-xs font-semibold border', opt.badgeClass)}>
                          {opt.label}
                        </span>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="rounded-xl border bg-muted/20 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Clock className="h-4 w-4 text-primary" />
                  <Label htmlFor="work-include-time" className="text-sm font-semibold cursor-pointer">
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
                    <Label className="text-xs text-muted-foreground">Start Time</Label>
                    <div className="flex gap-2">
                      <Select value={startHour} onValueChange={setStartHour}>
                        <SelectTrigger className="h-9 bg-background text-xs">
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
                        <SelectTrigger className="h-9 bg-background text-xs">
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
                    <Label className="text-xs text-muted-foreground">End Time</Label>
                    <div className="flex gap-2">
                      <Select value={endHour} onValueChange={setEndHour}>
                        <SelectTrigger className="h-9 bg-background text-xs">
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
                        <SelectTrigger className="h-9 bg-background text-xs">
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

            <div className="space-y-2">
              <Label htmlFor="work-notes" className="text-sm font-semibold">
                Notes
              </Label>
              <Textarea
                id="work-notes"
                rows={3}
                placeholder="Bring equipment and confirm gate access with property manager..."
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4 border-t pt-5">
              <div className="flex flex-wrap items-center gap-4">
                <div className="flex items-center gap-2.5">
                  <Switch
                    id="work-billable"
                    checked={isBillable}
                    onCheckedChange={setIsBillable}
                  />
                  <Label htmlFor="work-billable" className="text-sm font-medium cursor-pointer">
                    Billable {selectedContact ? `($${billableRate}/hr)` : ''}
                  </Label>
                </div>
                {eventToEdit && (
                  <div className="flex items-center gap-2">
                    <Label className="text-xs text-muted-foreground">Status:</Label>
                    <Select value={status} onValueChange={(v) => setStatus(v as TaskStatus)}>
                      <SelectTrigger className="h-8 w-32 text-xs">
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
                    className="text-destructive"
                    onClick={() => void handleDelete()}
                    disabled={isSaving}
                  >
                    <Trash2 className="mr-2 h-4 w-4" /> Delete
                  </Button>
                )}
                <Button type="button" variant="outline" onClick={onBack} disabled={isSaving}>
                  Cancel
                </Button>
                <Button type="submit" disabled={isSaving}>
                  {isSaving
                    ? 'Saving...'
                    : eventToEdit
                      ? 'Save Changes'
                      : workType === 'appointment'
                        ? 'Schedule Appointment'
                        : 'Create Work'}
                </Button>
              </div>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}


