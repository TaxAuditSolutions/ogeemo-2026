'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/context/auth-context';
import { getEmployees, type Employee } from '@/services/payroll-service';
import { addTask } from '@/services/project-service';
import {
  LoaderCircle,
  Calendar as CalendarIcon,
  Plus,
  Trash2,
  ChevronLeft,
  ChevronsUpDown,
  Check,
  Save,
} from 'lucide-react';
import { OgeemoIcon } from '@/components/icons/ogeemo-icons';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command';
import { Calendar } from '@/components/ui/calendar';
import { cn } from '@/lib/utils';
import { format, set } from 'date-fns';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

interface TimeLogEntry {
  id: number;
  date: string;
  startTime: { hour: string; minute: string };
  endTime: { hour: string; minute: string };
  description: string;
}

function createEmptyLogEntry(): TimeLogEntry {
  return {
    id: Date.now() + Math.floor(Math.random() * 1000),
    date: format(new Date(), 'yyyy-MM-dd'),
    startTime: { hour: '9', minute: '0' },
    endTime: { hour: '17', minute: '0' },
    description: '',
  };
}

function entryDurationMinutes(entry: TimeLogEntry): number {
  const start = parseInt(entry.startTime.hour, 10) * 60 + parseInt(entry.startTime.minute, 10);
  const end = parseInt(entry.endTime.hour, 10) * 60 + parseInt(entry.endTime.minute, 10);
  return end - start;
}

export default function LogEmployeeTimePage() {
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [selectedEmployeeId, setSelectedEmployeeId] = useState<string | null>(null);
  const [timeEntries, setTimeEntries] = useState<TimeLogEntry[]>(() => [createEmptyLogEntry()]);

  const [isSaving, setIsSaving] = useState(false);
  const [isEmployeePopoverOpen, setIsEmployeePopoverOpen] = useState(false);

  const { user } = useAuth();
  const { toast } = useToast();

  const loadEmployees = useCallback(async () => {
    if (!user) {
      setIsLoading(false);
      return;
    }
    setIsLoading(true);
    try {
      const fetchedEmployees = await getEmployees(user.uid);
      setEmployees(fetchedEmployees);
    } catch (error: any) {
      toast({ variant: 'destructive', title: 'Failed to load employees', description: error.message });
    } finally {
      setIsLoading(false);
    }
  }, [user, toast]);

  useEffect(() => {
    void loadEmployees();
  }, [loadEmployees]);

  const handleAddEntry = () => {
    setTimeEntries((prev) => [...prev, createEmptyLogEntry()]);
  };

  const handleRemoveEntry = (id: number) => {
    setTimeEntries((prev) => prev.filter((entry) => entry.id !== id));
  };

  const handleEntryChange = (id: number, field: keyof TimeLogEntry, value: any) => {
    setTimeEntries((prev) =>
      prev.map((entry) => (entry.id === id ? { ...entry, [field]: value } : entry)),
    );
  };

  const handleTimeChange = (
    id: number,
    timeField: 'startTime' | 'endTime',
    part: 'hour' | 'minute',
    value: string,
  ) => {
    setTimeEntries((prev) =>
      prev.map((entry) => {
        if (entry.id === id) {
          return { ...entry, [timeField]: { ...entry[timeField], [part]: value } };
        }
        return entry;
      }),
    );
  };

  const totalHours = useMemo(() => {
    const mins = timeEntries.reduce((sum, entry) => sum + Math.max(0, entryDurationMinutes(entry)), 0);
    return mins / 60;
  }, [timeEntries]);

  const handleSaveAllLogs = async () => {
    if (!user || !selectedEmployeeId) {
      toast({
        variant: 'destructive',
        title: 'Missing Information',
        description: 'Please select an employee.',
      });
      return;
    }
    if (timeEntries.length === 0) {
      toast({
        variant: 'destructive',
        title: 'No Entries',
        description: 'Please add at least one time entry to log.',
      });
      return;
    }

    setIsSaving(true);
    try {
      let successfulLogs = 0;
      for (const entry of timeEntries) {
        if (!entry.date) {
          toast({
            variant: 'destructive',
            title: 'Invalid Entry',
            description: `Entry for "${entry.description}" is missing a date.`,
          });
          continue;
        }

        const logDate = new Date(entry.date);
        const startTime = set(logDate, {
          hours: parseInt(entry.startTime.hour, 10),
          minutes: parseInt(entry.startTime.minute, 10),
        });
        const endTime = set(logDate, {
          hours: parseInt(entry.endTime.hour, 10),
          minutes: parseInt(entry.endTime.minute, 10),
        });

        if (endTime <= startTime) {
          toast({
            variant: 'destructive',
            title: 'Invalid Times',
            description: `End time must be after start time for entry on ${entry.date}.`,
          });
          continue;
        }

        const durationSeconds = (endTime.getTime() - startTime.getTime()) / 1000;

        const taskData = {
          title: `Time Log: ${employees.find((e) => e.id === selectedEmployeeId)?.name}`,
          description: entry.description,
          start: startTime,
          end: endTime,
          duration: durationSeconds,
          durationSource: 'manual' as const,
          workerId: selectedEmployeeId,
          userId: user.uid,
          status: 'done' as const,
          isBillable: false,
          position: 0,
        };

        await addTask(taskData);
        successfulLogs++;
      }

      if (successfulLogs > 0) {
        toast({
          title: 'Time Logged Successfully',
          description: `${successfulLogs} time ${successfulLogs === 1 ? 'entry has' : 'entries have'} been saved.`,
        });
        setTimeEntries([createEmptyLogEntry()]);
      }
    } catch (error: any) {
      toast({ variant: 'destructive', title: 'Save Failed', description: error.message });
    } finally {
      setIsSaving(false);
    }
  };

  const hourOptions = useMemo(
    () =>
      Array.from({ length: 24 }, (_, i) => ({
        value: String(i),
        label: format(set(new Date(), { hours: i }), 'h a'),
      })),
    [],
  );

  const minuteOptions = useMemo(
    () =>
      Array.from({ length: 12 }, (_, i) => {
        const minutes = i * 5;
        return { value: String(minutes), label: `:${minutes.toString().padStart(2, '0')}` };
      }),
    [],
  );

  const selectedEmployee = employees.find((e) => e.id === selectedEmployeeId);

  if (isLoading) {
    return (
      <div className="flex h-full w-full items-center justify-center p-8">
        <LoaderCircle className="h-8 w-8 animate-spin text-[#0c6b53]" />
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-5xl space-y-6 px-4 py-6 sm:px-8 sm:py-8">
      <Link
        href="/hr-manager"
        className="inline-flex items-center gap-1 text-sm font-medium text-[#0c6b53] dark:text-emerald-400 transition-opacity hover:opacity-80"
      >
        <ChevronLeft className="h-4 w-4" />
        <span>Back to HR Hub</span>
      </Link>

      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-2 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
            <OgeemoIcon name="employee-time-log-report" className="h-10 w-10" framed={false} />
          </div>
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold font-headline tracking-tight text-slate-900 dark:text-slate-100 leading-tight">
              Log Employee Time
            </h1>
            <p className="mt-0.5 text-sm sm:text-base text-slate-500 dark:text-slate-400">
              Add one or more time card entries for payroll calculation.
            </p>
          </div>
        </div>

        <div className="text-sm tabular-nums text-slate-600 dark:text-slate-400">
          <span className="font-semibold text-slate-900 dark:text-slate-100">
            {timeEntries.length} {timeEntries.length === 1 ? 'entry' : 'entries'}
          </span>
          <span className="mx-2 text-slate-400" aria-hidden="true">
            ·
          </span>
          <span className="font-semibold text-[#0c6b53] dark:text-emerald-400">
            {totalHours.toFixed(2)} hrs total
          </span>
        </div>
      </header>

      <section className="overflow-hidden rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
        <div className="border-b border-slate-200/80 dark:border-slate-800 bg-[#eef5f2] dark:bg-emerald-950/35 px-5 py-3.5 sm:px-7">
          <h2 className="text-sm font-semibold text-[#23433a] dark:text-emerald-200">
            New Time Card Entry
          </h2>
        </div>

        <div className="p-5 sm:p-7 space-y-6">
          {/* Employee Picker */}
          <div className="space-y-1.5 max-w-sm">
            <Label className="text-[13px] font-medium text-slate-700 dark:text-slate-200">
              Employee <span className="text-[#0c6b53] dark:text-emerald-400">*</span>
            </Label>
            <Popover open={isEmployeePopoverOpen} onOpenChange={setIsEmployeePopoverOpen}>
              <PopoverTrigger asChild>
                <Button
                  type="button"
                  variant="outline"
                  role="combobox"
                  className="h-10 w-full justify-between rounded-lg border-slate-200/90 dark:border-slate-700 bg-white dark:bg-slate-950/60 px-3 text-sm font-normal"
                >
                  <span
                    className={cn(
                      'truncate',
                      selectedEmployee
                        ? 'text-slate-900 dark:text-slate-100'
                        : 'text-slate-400 dark:text-slate-500',
                    )}
                  >
                    {selectedEmployee ? selectedEmployee.name : 'Select an employee...'}
                  </span>
                  <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 text-slate-400" />
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-[--radix-popover-trigger-width] p-0" align="start">
                <Command>
                  <CommandInput placeholder="Search employees..." />
                  <CommandList>
                    <CommandEmpty>No employee found.</CommandEmpty>
                    <CommandGroup>
                      {employees.map((emp) => (
                        <CommandItem
                          key={emp.id}
                          value={emp.name}
                          onSelect={() => {
                            setSelectedEmployeeId(emp.id);
                            setIsEmployeePopoverOpen(false);
                          }}
                        >
                          <Check
                            className={cn(
                              'mr-2 h-4 w-4 text-[#0c6b53]',
                              selectedEmployeeId === emp.id ? 'opacity-100' : 'opacity-0',
                            )}
                          />
                          {emp.name}
                        </CommandItem>
                      ))}
                    </CommandGroup>
                  </CommandList>
                </Command>
              </PopoverContent>
            </Popover>
          </div>

          {/* Entry Rows */}
          <div className="space-y-3 border-t border-slate-100 dark:border-slate-800 pt-5">
            {timeEntries.map((entry) => {
              const mins = entryDurationMinutes(entry);
              const isValidRow = mins > 0;
              return (
                <div
                  key={entry.id}
                  className="grid grid-cols-1 md:grid-cols-[1.1fr_1.35fr_1.35fr_1.8fr_auto] gap-3.5 items-end rounded-xl border border-slate-200/85 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/40 p-4"
                >
                  <div className="space-y-1.5">
                    <Label
                      htmlFor={`log-date-${entry.id}`}
                      className="text-[13px] font-medium text-slate-700 dark:text-slate-200"
                    >
                      Date
                    </Label>
                    <Popover>
                      <PopoverTrigger asChild>
                        <Button
                          id={`log-date-${entry.id}`}
                          type="button"
                          variant="outline"
                          className="h-10 w-full justify-between rounded-lg border-slate-200/90 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm font-normal tabular-nums"
                        >
                          <span className="truncate">
                            {entry.date ? format(new Date(entry.date), 'MMM d, yyyy') : 'Pick a date'}
                          </span>
                          <CalendarIcon className="ml-2 h-4 w-4 shrink-0 text-[#0c6b53]/80" />
                        </Button>
                      </PopoverTrigger>
                      <PopoverContent className="w-auto p-0" align="start">
                        <Calendar
                          mode="single"
                          selected={entry.date ? new Date(entry.date) : undefined}
                          onSelect={(date) =>
                            date && handleEntryChange(entry.id, 'date', format(date, 'yyyy-MM-dd'))
                          }
                          initialFocus
                        />
                      </PopoverContent>
                    </Popover>
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-[13px] font-medium text-slate-700 dark:text-slate-200">
                      Start time
                    </Label>
                    <div className="flex gap-1.5">
                      <Select
                        value={entry.startTime.hour}
                        onValueChange={(v) => handleTimeChange(entry.id, 'startTime', 'hour', v)}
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
                        value={entry.startTime.minute}
                        onValueChange={(v) => handleTimeChange(entry.id, 'startTime', 'minute', v)}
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
                    <div className="flex gap-1.5">
                      <Select
                        value={entry.endTime.hour}
                        onValueChange={(v) => handleTimeChange(entry.id, 'endTime', 'hour', v)}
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
                        value={entry.endTime.minute}
                        onValueChange={(v) => handleTimeChange(entry.id, 'endTime', 'minute', v)}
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
                    <div className="flex items-center justify-between gap-2">
                      <Label
                        htmlFor={`log-description-${entry.id}`}
                        className="text-[13px] font-medium text-slate-700 dark:text-slate-200"
                      >
                        Description{' '}
                        <span className="font-normal text-slate-400 dark:text-slate-500">
                          (optional)
                        </span>
                      </Label>
                      <span
                        className={cn(
                          'text-xs font-medium tabular-nums',
                          isValidRow ? 'text-[#0c6b53] dark:text-emerald-400' : 'text-rose-600',
                        )}
                      >
                        {isValidRow ? `${(mins / 60).toFixed(2)}h` : 'Invalid'}
                      </span>
                    </div>
                    <Input
                      id={`log-description-${entry.id}`}
                      placeholder="e.g. Regular shift"
                      className="h-10 rounded-lg border-slate-200/90 dark:border-slate-700 bg-white dark:bg-slate-900"
                      value={entry.description}
                      onChange={(e) => handleEntryChange(entry.id, 'description', e.target.value)}
                    />
                  </div>

                  <div className="flex justify-end">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label="Remove entry"
                      onClick={() => handleRemoveEntry(entry.id)}
                      disabled={timeEntries.length <= 1}
                      className="h-10 w-10 rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              );
            })}

            <Button
              type="button"
              variant="outline"
              onClick={handleAddEntry}
              className="h-9 rounded-lg border-slate-200/90 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-medium text-[#0c6b53] dark:text-emerald-400 hover:border-[#0c6b53]/40 hover:bg-emerald-50/50"
            >
              <Plus className="mr-1.5 h-4 w-4" /> Add time entry
            </Button>
          </div>

          {/* Footer Actions */}
          <div className="flex flex-wrap items-center justify-between gap-4 border-t border-slate-100 dark:border-slate-800 pt-5">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Time logs created here are included when calculating gross pay during a payroll run.
            </p>
            <Button
              type="button"
              onClick={handleSaveAllLogs}
              disabled={isSaving || !selectedEmployeeId}
              className="h-10 rounded-lg bg-[#0c6b53] hover:bg-[#095542] text-white px-6 text-sm font-semibold whitespace-nowrap"
            >
              {isSaving ? (
                <LoaderCircle className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <Save className="mr-2 h-4 w-4" />
              )}
              {isSaving
                ? 'Saving...'
                : `Log ${timeEntries.length} ${timeEntries.length === 1 ? 'entry' : 'entries'}`}
            </Button>
          </div>
        </div>
      </section>
    </div>
  );
}
