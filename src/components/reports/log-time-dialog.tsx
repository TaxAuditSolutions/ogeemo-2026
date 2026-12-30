'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/context/auth-context';
import { addTimeLog, updateTimeLog, type TimeLog } from '@/services/timelog-service';
import {
  LoaderCircle,
  ChevronsUpDown,
  Check,
  ChevronLeft,
  Calendar as CalendarIcon,
  Clock,
  Save,
  UserPlus,
  Search,
} from 'lucide-react';
import { OgeemoIcon } from '@/components/icons/ogeemo-icons';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { cn } from '@/lib/utils';
import { format, set } from 'date-fns';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { type Worker } from '@/services/payroll-service';
import { type Contact, getContacts } from '@/services/contact-service';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command';
import { Textarea } from '../ui/textarea';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { ScrollArea } from '../ui/scroll-area';
import { CustomCalendar } from '../ui/custom-calendar';
import ContactFormDialog from '@/components/contacts/contact-form-dialog';
import { getFolders as getContactFolders, type FolderData } from '@/services/contact-folder-service';
import { getCompanies, type Company } from '@/core/accounting-service';
import { getIndustries, type Industry } from '@/services/industry-service';
import { presetHourValue, presetMinuteValue, oneHourLaterValue } from '@/lib/schedule-dates';
import { DEFAULT_BILLABLE_RATE, resolveClientBillingRate } from '@/lib/activity-manager-options';

/** Start-time default: the computer's current clock (never a hardcoded 9 AM). */
function currentClock(): { hour: string; minute: string } {
  const now = new Date();
  return { hour: presetHourValue(now), minute: presetMinuteValue(now) };
}

function formatDurationLabel(totalMinutes: number): string {
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours === 0) return `${minutes}m`;
  if (minutes === 0) return `${hours}h 00m`;
  return `${hours}h ${String(minutes).padStart(2, '0')}m`;
}

interface LogTimeDialogProps {
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  workers: Worker[];
  onTimeLogged: () => void;
  entryToEdit?: TimeLog | null;
  preselectedWorkerId?: string | null;
  preselectedContactId?: string | null;
  initialSubject?: string;
  initialNotes?: string;
}

export function LogTimeDialog({
  isOpen,
  onOpenChange,
  workers,
  onTimeLogged,
  entryToEdit = null,
  preselectedWorkerId = null,
  preselectedContactId = null,
  initialSubject = '',
  initialNotes = '',
}: LogTimeDialogProps) {
  const [date, setDate] = useState<Date | undefined>(new Date());
  const [startTime, setStartTime] = useState(currentClock);
  const [endTime, setEndTime] = useState(() => oneHourLaterValue(new Date()));
  const [subject, setSubject] = useState('');
  const [notes, setNotes] = useState('');
  const [selectedWorkerId, setSelectedWorkerId] = useState<string | null>(null);
  const [selectedContactId, setSelectedContactId] = useState<string | null>(null);
  const [isBillable, setIsBillable] = useState(false);
  const [billableRate, setBillableRate] = useState<number | ''>(DEFAULT_BILLABLE_RATE);
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [contactFolders, setContactFolders] = useState<FolderData[]>([]);
  const [companies, setCompanies] = useState<Company[]>([]);
  const [customIndustries, setCustomIndustries] = useState<Industry[]>([]);

  const [isSaving, setIsSaving] = useState(false);
  const [isWorkerPopoverOpen, setIsWorkerPopoverOpen] = useState(false);
  const [isContactPopoverOpen, setIsContactPopoverOpen] = useState(false);
  const [isDatePickerOpen, setIsDatePickerOpen] = useState(false);
  const [isContactFormOpen, setIsContactFormOpen] = useState(false);

  const { user } = useAuth();
  const { toast } = useToast();

  const loadDropdownData = useCallback(async () => {
    if (!user) return;
    try {
      const [fetchedContacts, fetchedFolders, fetchedCompanies, fetchedIndustries] = await Promise.all([
        getContacts(),
        getContactFolders(user.uid),
        getCompanies(user.uid),
        getIndustries(user.uid),
      ]);
      setContacts(fetchedContacts);
      setContactFolders(fetchedFolders);
      setCompanies(fetchedCompanies);
      setCustomIndustries(fetchedIndustries);
    } catch (error: any) {
      console.error('Failed to load dialog support data:', error);
    }
  }, [user]);

  useEffect(() => {
    if (isOpen && user) {
      void loadDropdownData();

      if (entryToEdit) {
        const start = new Date(entryToEdit.startTime);
        const end = new Date(entryToEdit.endTime);
        setDate(start);
        setStartTime({
          hour: String(start.getHours()).padStart(2, '0'),
          minute: String(start.getMinutes()).padStart(2, '0'),
        });
        setEndTime({
          hour: String(end.getHours()).padStart(2, '0'),
          minute: String(end.getMinutes()).padStart(2, '0'),
        });
        setSubject(entryToEdit.subject || '');
        setNotes(entryToEdit.notes || '');
        setSelectedWorkerId(entryToEdit.workerId);
        setSelectedContactId(entryToEdit.contactId || null);
        setIsBillable(entryToEdit.isBillable || false);
        setBillableRate(entryToEdit.billableRate || 0);
      } else {
        setDate(new Date());
        setStartTime(currentClock());
        setEndTime(oneHourLaterValue(new Date()));
        setSubject(initialSubject || '');
        setNotes(initialNotes || '');
        setSelectedWorkerId(preselectedWorkerId || user.uid);
        setSelectedContactId(preselectedContactId);
        setIsBillable(false);
        setBillableRate(DEFAULT_BILLABLE_RATE);
      }
    }
  }, [
    isOpen,
    entryToEdit,
    preselectedWorkerId,
    preselectedContactId,
    initialSubject,
    initialNotes,
    user,
    loadDropdownData,
  ]);

  const durationMinutes = useMemo(() => {
    const startTotal = parseInt(startTime.hour, 10) * 60 + parseInt(startTime.minute, 10);
    const endTotal = parseInt(endTime.hour, 10) * 60 + parseInt(endTime.minute, 10);
    return endTotal - startTotal;
  }, [startTime, endTime]);

  const isTimeRangeValid = durationMinutes > 0;
  const durationHours = isTimeRangeValid ? durationMinutes / 60 : 0;
  const numericRate = typeof billableRate === 'number' && Number.isFinite(billableRate) ? billableRate : 0;
  const estimatedBillableTotal = isBillable && isTimeRangeValid ? durationHours * numericRate : 0;

  const handleSelectContact = (contactId: string | null, contact?: Contact) => {
    setSelectedContactId(contactId);
    if (contactId && !entryToEdit) {
      const found = contact ?? contacts.find((c) => c.id === contactId);
      setBillableRate(
        resolveClientBillingRate(found, typeof billableRate === 'number' && billableRate > 0 ? billableRate : DEFAULT_BILLABLE_RATE),
      );
    }
  };

  const handleSave = async () => {
    if (!user || !selectedWorkerId || !date) {
      toast({
        variant: 'destructive',
        title: 'Missing Information',
        description: 'Please select a worker and a date.',
      });
      return;
    }

    if (!notes.trim()) {
      toast({
        variant: 'destructive',
        title: 'Missing Information',
        description: 'Please provide details of the work done.',
      });
      return;
    }

    const selectedWorker = workers.find((w) => w.id === selectedWorkerId);
    if (!selectedWorker) {
      toast({
        variant: 'destructive',
        title: 'Invalid Employee',
        description: 'Could not find the selected employee.',
      });
      return;
    }

    const selectedContact = contacts.find((c) => c.id === selectedContactId);

    const finalStartTime = set(date, {
      hours: parseInt(startTime.hour, 10),
      minutes: parseInt(startTime.minute, 10),
      seconds: 0,
      milliseconds: 0,
    });
    const finalEndTime = set(date, {
      hours: parseInt(endTime.hour, 10),
      minutes: parseInt(endTime.minute, 10),
      seconds: 0,
      milliseconds: 0,
    });

    if (finalEndTime <= finalStartTime) {
      toast({
        variant: 'destructive',
        title: 'Invalid Times',
        description: 'End time must be after start time.',
      });
      return;
    }

    const durationSeconds = (finalEndTime.getTime() - finalStartTime.getTime()) / 1000;

    setIsSaving(true);
    try {
      const baseData = {
        workerId: selectedWorkerId,
        workerName: selectedWorker.name,
        contactId: selectedContactId,
        contactName: selectedContact?.name || null,
        startTime: finalStartTime,
        endTime: finalEndTime,
        durationSeconds,
        subject: subject.trim(),
        notes,
        isBillable,
        billableRate: isBillable ? Number(billableRate) || 0 : 0,
      };

      if (entryToEdit) {
        await updateTimeLog(entryToEdit.id, baseData);
        toast({ title: 'Time Log Updated' });
      } else {
        const logData = {
          ...baseData,
          userId: user.uid,
          status: 'unprocessed' as const,
        };
        await addTimeLog(logData);
        toast({ title: 'Time Logged Successfully' });
      }
      onTimeLogged();
      onOpenChange(false);
    } catch (error: any) {
      toast({ variant: 'destructive', title: 'Save Failed', description: error.message });
    } finally {
      setIsSaving(false);
    }
  };

  const handleContactSave = (savedContact: Contact, isEditing: boolean) => {
    if (isEditing) {
      setContacts((prev) => prev.map((c) => (c.id === savedContact.id ? savedContact : c)));
    } else {
      setContacts((prev) => [...prev, savedContact]);
    }
    handleSelectContact(savedContact.id, savedContact);
    setIsContactFormOpen(false);
  };

  const hourOptions = useMemo(
    () =>
      Array.from({ length: 24 }, (_, i) => ({
        value: String(i).padStart(2, '0'),
        label: format(set(new Date(), { hours: i }), 'h a'),
      })),
    [],
  );

  const minuteOptions = useMemo(
    () =>
      Array.from({ length: 12 }, (_, i) => {
        const minutes = i * 5;
        return {
          value: String(minutes).padStart(2, '0'),
          label: `:${String(minutes).padStart(2, '0')}`,
        };
      }),
    [],
  );

  const selectedWorkerDisplay = workers.find((w) => w.id === selectedWorkerId);
  const selectedContactDisplay = contacts.find((c) => c.id === selectedContactId);

  return (
    <>
      <Dialog open={isOpen} onOpenChange={onOpenChange}>
        <DialogContent className="w-full h-full max-w-none top-0 left-0 translate-x-0 translate-y-0 rounded-none sm:rounded-none border-0 flex flex-col p-0 overflow-hidden bg-slate-50 dark:bg-slate-950">
          <ScrollArea className="flex-1">
            <div className="mx-auto w-full max-w-4xl space-y-6 px-4 py-6 sm:px-8 sm:py-8">
              {/* Contextual back action */}
              <button
                type="button"
                onClick={() => onOpenChange(false)}
                className="inline-flex items-center gap-1 text-sm font-medium text-[#0c6b53] dark:text-emerald-400 transition-opacity hover:opacity-80"
              >
                <ChevronLeft className="h-4 w-4" />
                <span>Back</span>
              </button>

              {/* Header lockup matching Ogeemo Projects & Activity Manager */}
              <header className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-4">
                  <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-2 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
                    <OgeemoIcon name="employee-time-log-report" className="h-10 w-10" framed={false} />
                  </div>
                  <div>
                    <DialogTitle className="text-2xl sm:text-3xl font-bold font-headline tracking-tight text-slate-900 dark:text-slate-100 leading-tight">
                      {entryToEdit ? 'Edit Time Card Entry' : 'Log Time Card Entry'}
                    </DialogTitle>
                    <DialogDescription className="mt-0.5 text-sm sm:text-base text-slate-500 dark:text-slate-400">
                      {entryToEdit
                        ? 'Update hours, work details, or billing settings for this completed session.'
                        : 'Record a completed work session for payroll and client billing.'}
                    </DialogDescription>
                  </div>
                </div>

                {/* Live session summary — clean unboxed tabular numerals */}
                <div className="flex items-center gap-2 text-sm tabular-nums">
                  {isTimeRangeValid ? (
                    <>
                      <span className="font-semibold text-slate-900 dark:text-slate-100">
                        {formatDurationLabel(durationMinutes)}
                      </span>
                      <span className="text-slate-400" aria-hidden="true">
                        ·
                      </span>
                      <span className="text-slate-500 dark:text-slate-400">
                        {durationHours.toFixed(2)} hrs
                      </span>
                      {isBillable && (
                        <>
                          <span className="text-slate-400" aria-hidden="true">
                            ·
                          </span>
                          <span className="font-semibold text-[#0c6b53] dark:text-emerald-400">
                            ${estimatedBillableTotal.toFixed(2)}
                          </span>
                        </>
                      )}
                    </>
                  ) : (
                    <span className="font-medium text-rose-600 dark:text-rose-400">
                      End time must be after start time
                    </span>
                  )}
                </div>
              </header>

              {/* Main Single-Elevation Form Card */}
              <section className="rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-7 shadow-[0_1px_2px_rgba(15,23,42,0.03)] space-y-6">
                {/* Employee & Client */}
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label className="text-[13px] font-medium text-slate-700 dark:text-slate-200">
                      Employee <span className="text-[#0c6b53] dark:text-emerald-400">*</span>
                    </Label>
                    <Popover open={isWorkerPopoverOpen} onOpenChange={setIsWorkerPopoverOpen}>
                      <PopoverTrigger asChild>
                        <Button
                          type="button"
                          variant="outline"
                          role="combobox"
                          aria-expanded={isWorkerPopoverOpen}
                          disabled={!!entryToEdit}
                          className="h-10 w-full justify-between rounded-lg border-slate-200/90 dark:border-slate-700 bg-white dark:bg-slate-950/60 px-3 text-sm font-normal"
                        >
                          <span
                            className={cn(
                              'truncate',
                              selectedWorkerDisplay
                                ? 'text-slate-900 dark:text-slate-100'
                                : 'text-slate-400 dark:text-slate-500',
                            )}
                          >
                            {selectedWorkerDisplay ? selectedWorkerDisplay.name : 'Select an employee...'}
                          </span>
                          <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 text-slate-400" />
                        </Button>
                      </PopoverTrigger>
                      <PopoverContent className="w-[--radix-popover-trigger-width] p-0" align="start">
                        <Command
                          filter={(value, search) =>
                            value.toLowerCase().includes(search.toLowerCase()) ? 1 : 0
                          }
                        >
                          <CommandInput placeholder="Search employees..." />
                          <CommandList>
                            <CommandEmpty>No employee found.</CommandEmpty>
                            <CommandGroup>
                              {workers.map((w) => (
                                <CommandItem
                                  key={w.id}
                                  value={`${w.name} ${w.employeeNumber || ''}`}
                                  onSelect={() => {
                                    setSelectedWorkerId(w.id);
                                    setIsWorkerPopoverOpen(false);
                                  }}
                                >
                                  <Check
                                    className={cn(
                                      'mr-2 h-4 w-4 text-[#0c6b53]',
                                      selectedWorkerId === w.id ? 'opacity-100' : 'opacity-0',
                                    )}
                                  />
                                  <div className="flex flex-col min-w-0">
                                    <span className="font-medium truncate">{w.name}</span>
                                    {w.employeeNumber && (
                                      <span className="text-xs text-slate-500 tabular-nums">
                                        ID {w.employeeNumber}
                                      </span>
                                    )}
                                  </div>
                                </CommandItem>
                              ))}
                            </CommandGroup>
                          </CommandList>
                        </Command>
                      </PopoverContent>
                    </Popover>
                    {entryToEdit && (
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Employee attribution is locked when editing an existing entry.
                      </p>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-[13px] font-medium text-slate-700 dark:text-slate-200">
                      Client <span className="font-normal text-slate-400 dark:text-slate-500">(optional)</span>
                    </Label>
                    <div className="flex gap-2">
                      <Popover open={isContactPopoverOpen} onOpenChange={setIsContactPopoverOpen}>
                        <PopoverTrigger asChild>
                          <Button
                            type="button"
                            variant="outline"
                            role="combobox"
                            aria-expanded={isContactPopoverOpen}
                            className="h-10 flex-1 min-w-0 justify-start gap-2 rounded-lg border-slate-200/90 dark:border-slate-700 bg-white dark:bg-slate-950/60 px-3 text-sm font-normal"
                          >
                            <Search className="h-4 w-4 shrink-0 text-slate-400" />
                            <span
                              className={cn(
                                'truncate',
                                selectedContactDisplay
                                  ? 'text-slate-900 dark:text-slate-100'
                                  : 'text-slate-400 dark:text-slate-500',
                              )}
                            >
                              {selectedContactDisplay
                                ? selectedContactDisplay.businessName
                                  ? `${selectedContactDisplay.name} — ${selectedContactDisplay.businessName}`
                                  : selectedContactDisplay.name
                                : 'Internal / General operations'}
                            </span>
                            <ChevronsUpDown className="ml-auto h-4 w-4 shrink-0 text-slate-400" />
                          </Button>
                        </PopoverTrigger>
                        <PopoverContent className="w-[--radix-popover-trigger-width] p-0" align="start">
                          <Command
                            filter={(value, search) =>
                              value.toLowerCase().includes(search.toLowerCase()) ? 1 : 0
                            }
                          >
                            <CommandInput placeholder="Search clients..." />
                            <CommandList>
                              <CommandEmpty>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  className="w-full justify-start text-sm text-[#0c6b53]"
                                  onClick={() => {
                                    setIsContactPopoverOpen(false);
                                    setIsContactFormOpen(true);
                                  }}
                                >
                                  <UserPlus className="mr-2 h-4 w-4" /> Add new contact
                                </Button>
                              </CommandEmpty>
                              <CommandGroup>
                                <CommandItem
                                  value="internal general operations"
                                  onSelect={() => {
                                    handleSelectContact(null);
                                    setIsContactPopoverOpen(false);
                                  }}
                                >
                                  <Check
                                    className={cn(
                                      'mr-2 h-4 w-4 text-[#0c6b53]',
                                      !selectedContactId ? 'opacity-100' : 'opacity-0',
                                    )}
                                  />
                                  Internal / General operations
                                </CommandItem>
                                {contacts.map((c) => (
                                  <CommandItem
                                    key={c.id}
                                    value={`${c.name} ${c.businessName || ''}`}
                                    onSelect={() => {
                                      handleSelectContact(c.id, c);
                                      setIsContactPopoverOpen(false);
                                    }}
                                  >
                                    <Check
                                      className={cn(
                                        'mr-2 h-4 w-4 text-[#0c6b53]',
                                        selectedContactId === c.id ? 'opacity-100' : 'opacity-0',
                                      )}
                                    />
                                    <span className="font-medium truncate">{c.name}</span>
                                    {c.businessName && (
                                      <span className="ml-1.5 text-slate-500 truncate">
                                        — {c.businessName}
                                      </span>
                                    )}
                                  </CommandItem>
                                ))}
                              </CommandGroup>
                            </CommandList>
                          </Command>
                        </PopoverContent>
                      </Popover>
                      <Button
                        type="button"
                        variant="outline"
                        size="icon"
                        title="Add new contact"
                        aria-label="Add new contact"
                        className="h-10 w-10 shrink-0 rounded-lg border-slate-200/90 dark:border-slate-700 bg-white dark:bg-slate-950/60 text-slate-600 hover:border-[#0c6b53]/40 hover:text-[#0c6b53]"
                        onClick={() => setIsContactFormOpen(true)}
                      >
                        <UserPlus className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                </div>

                {/* Date & Time Strip */}
                <div className="rounded-xl border border-slate-200/85 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 p-4 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-sm font-semibold text-slate-800 dark:text-slate-200">
                      <Clock className="h-4 w-4 text-[#0c6b53] dark:text-emerald-400" />
                      <span>Date &amp; time</span>
                    </div>
                    <span
                      className={cn(
                        'text-xs font-semibold tabular-nums',
                        isTimeRangeValid
                          ? 'text-[#0c6b53] dark:text-emerald-400'
                          : 'text-rose-600 dark:text-rose-400',
                      )}
                    >
                      {isTimeRangeValid
                        ? `Duration: ${formatDurationLabel(durationMinutes)}`
                        : 'Check start and end times'}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 gap-4 md:grid-cols-[1.35fr_1fr_1fr]">
                    <div className="space-y-1.5">
                      <Label className="text-[13px] font-medium text-slate-700 dark:text-slate-200">
                        Work date <span className="text-[#0c6b53] dark:text-emerald-400">*</span>
                      </Label>
                      <Popover open={isDatePickerOpen} onOpenChange={setIsDatePickerOpen}>
                        <PopoverTrigger asChild>
                          <Button
                            type="button"
                            variant="outline"
                            className="h-10 w-full justify-between rounded-lg border-slate-200/90 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm font-normal"
                          >
                            <span
                              className={cn(
                                'tabular-nums truncate',
                                date
                                  ? 'text-slate-900 dark:text-slate-100'
                                  : 'text-slate-400 dark:text-slate-500',
                              )}
                            >
                              {date ? format(date, 'EEE, MMM d, yyyy') : 'Select a date'}
                            </span>
                            <CalendarIcon className="ml-2 h-4 w-4 shrink-0 text-[#0c6b53]/80 dark:text-emerald-400" />
                          </Button>
                        </PopoverTrigger>
                        <PopoverContent className="w-auto p-0" align="start">
                          <CustomCalendar
                            mode="single"
                            selected={date}
                            onSelect={(d) => {
                              setDate(d);
                              setIsDatePickerOpen(false);
                            }}
                            initialFocus
                          />
                        </PopoverContent>
                      </Popover>
                    </div>

                    <div className="space-y-1.5">
                      <Label className="text-[13px] font-medium text-slate-700 dark:text-slate-200">
                        Start time
                      </Label>
                      <div className="flex gap-2">
                        <Select
                          value={startTime.hour}
                          onValueChange={(v) => setStartTime((p) => ({ ...p, hour: v }))}
                        >
                          <SelectTrigger className="h-10 rounded-lg border-slate-200/90 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm tabular-nums">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {hourOptions.map((o) => (
                              <SelectItem key={o.value} value={o.value}>
                                {o.label}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        <Select
                          value={startTime.minute}
                          onValueChange={(v) => setStartTime((p) => ({ ...p, minute: v }))}
                        >
                          <SelectTrigger className="h-10 rounded-lg border-slate-200/90 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm tabular-nums">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {minuteOptions.map((o) => (
                              <SelectItem key={o.value} value={o.value}>
                                {o.label}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <Label className="text-[13px] font-medium text-slate-700 dark:text-slate-200">
                        End time
                      </Label>
                      <div className="flex gap-2">
                        <Select
                          value={endTime.hour}
                          onValueChange={(v) => setEndTime((p) => ({ ...p, hour: v }))}
                        >
                          <SelectTrigger className="h-10 rounded-lg border-slate-200/90 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm tabular-nums">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {hourOptions.map((o) => (
                              <SelectItem key={o.value} value={o.value}>
                                {o.label}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        <Select
                          value={endTime.minute}
                          onValueChange={(v) => setEndTime((p) => ({ ...p, minute: v }))}
                        >
                          <SelectTrigger className="h-10 rounded-lg border-slate-200/90 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm tabular-nums">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {minuteOptions.map((o) => (
                              <SelectItem key={o.value} value={o.value}>
                                {o.label}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Subject & Work Details */}
                <div className="space-y-4">
                  <div className="space-y-1.5">
                    <Label
                      htmlFor="log-time-subject"
                      className="text-[13px] font-medium text-slate-700 dark:text-slate-200"
                    >
                      Subject <span className="font-normal text-slate-400 dark:text-slate-500">(optional)</span>
                    </Label>
                    <Input
                      id="log-time-subject"
                      placeholder="e.g. Monthly bookkeeping review, Site inspection, Client consultation..."
                      className="h-10 rounded-lg border-slate-200/90 dark:border-slate-700 bg-white dark:bg-slate-950/60"
                      value={subject}
                      onChange={(e) => setSubject(e.target.value)}
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label
                      htmlFor="log-time-description"
                      className="text-[13px] font-medium text-slate-700 dark:text-slate-200"
                    >
                      Work details <span className="text-[#0c6b53] dark:text-emerald-400">*</span>
                    </Label>
                    <Textarea
                      id="log-time-description"
                      placeholder="Describe the tasks completed during this work session..."
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      rows={4}
                      className="rounded-lg border-slate-200/90 dark:border-slate-700 bg-white dark:bg-slate-950/60 text-sm leading-relaxed resize-y"
                    />
                  </div>
                </div>

                {/* Billing Selection */}
                <div className="space-y-3">
                  <Label className="text-[13px] font-medium text-slate-700 dark:text-slate-200">
                    Billing
                  </Label>
                  <RadioGroup
                    value={isBillable ? 'billable' : 'non-billable'}
                    onValueChange={(v) => setIsBillable(v === 'billable')}
                    className="grid grid-cols-1 gap-3 sm:grid-cols-2"
                  >
                    <Label
                      htmlFor="log-time-non-billable"
                      className={cn(
                        'flex cursor-pointer items-start gap-3 rounded-xl border px-4 py-3.5 transition-colors',
                        !isBillable
                          ? 'border-[1.5px] border-[#0c6b53] bg-emerald-50/40 dark:bg-emerald-950/25'
                          : 'border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-950/40 hover:border-slate-300 dark:hover:border-slate-700',
                      )}
                    >
                      <RadioGroupItem value="non-billable" id="log-time-non-billable" className="mt-0.5" />
                      <div className="min-w-0">
                        <span
                          className={cn(
                            'block text-sm font-semibold',
                            !isBillable
                              ? 'text-[#0c6b53] dark:text-emerald-300'
                              : 'text-slate-900 dark:text-slate-100',
                          )}
                        >
                          Non-billable
                        </span>
                        <span className="mt-0.5 block text-xs font-normal text-slate-500 dark:text-slate-400">
                          Internal operations, admin, or payroll-only time
                        </span>
                      </div>
                    </Label>

                    <Label
                      htmlFor="log-time-billable"
                      className={cn(
                        'flex cursor-pointer items-start gap-3 rounded-xl border px-4 py-3.5 transition-colors',
                        isBillable
                          ? 'border-[1.5px] border-[#0c6b53] bg-emerald-50/40 dark:bg-emerald-950/25'
                          : 'border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-950/40 hover:border-slate-300 dark:hover:border-slate-700',
                      )}
                    >
                      <RadioGroupItem value="billable" id="log-time-billable" className="mt-0.5" />
                      <div className="min-w-0">
                        <span
                          className={cn(
                            'block text-sm font-semibold',
                            isBillable
                              ? 'text-[#0c6b53] dark:text-emerald-300'
                              : 'text-slate-900 dark:text-slate-100',
                          )}
                        >
                          Billable to client
                        </span>
                        <span className="mt-0.5 block text-xs font-normal text-slate-500 dark:text-slate-400">
                          Track for client statements and invoice import
                        </span>
                      </div>
                    </Label>
                  </RadioGroup>

                  {isBillable && (
                    <div className="flex flex-wrap items-end justify-between gap-4 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 px-4 py-3.5">
                      <div className="space-y-1.5 w-full sm:w-48">
                        <Label
                          htmlFor="log-time-rate"
                          className="text-xs font-medium text-slate-600 dark:text-slate-400"
                        >
                          Hourly rate ($/hr)
                        </Label>
                        <div className="relative">
                          <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm font-medium text-slate-500">
                            $
                          </span>
                          <Input
                            id="log-time-rate"
                            type="number"
                            min={0}
                            step="0.01"
                            value={billableRate}
                            onChange={(e) =>
                              setBillableRate(e.target.value === '' ? '' : Number(e.target.value))
                            }
                            className="h-9 rounded-lg border-slate-200/90 dark:border-slate-700 bg-white dark:bg-slate-900 pl-7 text-sm font-semibold tabular-nums"
                            placeholder="100.00"
                          />
                        </div>
                      </div>

                      {isTimeRangeValid && (
                        <div className="text-left sm:text-right tabular-nums">
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            {durationHours.toFixed(2)} hrs × ${numericRate.toFixed(2)}/hr
                          </p>
                          <p className="text-base font-bold text-[#0c6b53] dark:text-emerald-400">
                            ${estimatedBillableTotal.toFixed(2)}
                          </p>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Footer Actions */}
                <div className="flex flex-wrap items-center justify-between gap-4 border-t border-slate-100 dark:border-slate-800 pt-5">
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Saves directly to the Employee Time Log for payroll and client billing.
                  </p>
                  <div className="flex items-center gap-3 w-full sm:w-auto justify-end">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => onOpenChange(false)}
                      disabled={isSaving}
                      className="h-10 rounded-lg border-slate-200/90 dark:border-slate-700 px-5 text-sm font-medium whitespace-nowrap"
                    >
                      Cancel
                    </Button>
                    <Button
                      type="button"
                      onClick={handleSave}
                      disabled={isSaving || !isTimeRangeValid}
                      className="h-10 rounded-lg bg-[#0c6b53] hover:bg-[#095542] text-white px-6 text-sm font-semibold whitespace-nowrap"
                    >
                      {isSaving ? (
                        <LoaderCircle className="mr-2 h-4 w-4 animate-spin" />
                      ) : (
                        <Save className="mr-2 h-4 w-4" />
                      )}
                      {isSaving
                        ? 'Saving...'
                        : entryToEdit
                          ? 'Save changes'
                          : 'Log time entry'}
                    </Button>
                  </div>
                </div>
              </section>
            </div>
          </ScrollArea>
        </DialogContent>
      </Dialog>

      <ContactFormDialog
        isOpen={isContactFormOpen}
        onOpenChange={setIsContactFormOpen}
        contactToEdit={null}
        folders={contactFolders}
        onFoldersChange={setContactFolders}
        onSave={handleContactSave}
        companies={companies}
        onCompaniesChange={setCompanies}
        customIndustries={customIndustries}
        onCustomIndustriesChange={setCustomIndustries}
      />
    </>
  );
}
