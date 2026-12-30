'use client';

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useSearchParams } from 'next/navigation';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  TableFooter,
} from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import {
  LoaderCircle,
  Printer,
  Calendar as CalendarIcon,
  FilterX,
  Bot,
  User,
  Briefcase,
  HelpCircle,
} from 'lucide-react';
import { format, isWithinInterval, startOfDay, endOfDay } from 'date-fns';
import { type DateRange } from 'react-day-picker';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { CustomCalendar } from '@/components/ui/custom-calendar';
import { useAuth } from '@/context/auth-context';
import { useToast } from '@/hooks/use-toast';
import { useReactToPrint } from '@/hooks/use-react-to-print';
import { getContacts, type Contact } from '@/services/contact-service';
import { getTimeLogs, type TimeLog } from '@/services/timelog-service';
import { getTasksForUser } from '@/services/project-service';
import { type Event as TaskEvent } from '@/types/calendar-types';
import { cn, formatTime, formatCurrency } from '@/lib/utils';
import { isScheduledPlaceholder } from '@/lib/duration-source';
import { resolveEntryStart } from '@/lib/time-entry-date';
import { ReportsPageHeader } from '@/components/reports/page-header';
import { OgeemoIcon } from '@/components/icons/ogeemo-icons';
import { ContactSelector } from '@/components/contacts/contact-selector';
import { Label } from '@/components/ui/label';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';

type CombinedActivity = {
  id: string;
  date: Date;
  subject: string;
  details: string;
  workerName: string;
  durationSeconds: number;
  isBillable: boolean;
  billableRate: number;
  source: 'Manual Log' | 'Activity Manager' | 'Field App' | 'Ritual';
  type: 'Staff / Employee' | 'Ritual';
  scheduledOnly?: boolean;
};

export function WorkActivityView() {
  const { user } = useAuth();
  const { toast } = useToast();
  const { handlePrint, contentRef } = useReactToPrint();
  const searchParams = useSearchParams();

  const [contacts, setContacts] = useState<Contact[]>([]);
  const [timeLogs, setTimeLogs] = useState<TimeLog[]>([]);
  const [tasks, setTasks] = useState<TaskEvent[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const [selectedContactId, setSelectedContactId] = useState<string | null>(searchParams.get('contactId'));
  const [dateRange, setDateRange] = useState<DateRange | undefined>(undefined);
  const [showDetails, setShowDetails] = useState<boolean>(false);

  const [isStartOpen, setIsStartOpen] = useState(false);
  const [isEndOpen, setIsEndOpen] = useState(false);

  const loadData = useCallback(async () => {
    if (!user) return;
    setIsLoading(true);
    try {
      const [fetchedContacts, fetchedLogs, fetchedTasks] = await Promise.all([
        getContacts(),
        getTimeLogs(),
        getTasksForUser(),
      ]);
      setContacts(fetchedContacts);
      setTimeLogs(fetchedLogs);
      setTasks(fetchedTasks);
    } catch (error: any) {
      toast({ variant: 'destructive', title: 'Load Failed', description: error.message });
    } finally {
      setIsLoading(false);
    }
  }, [user, toast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const activityData = useMemo(() => {
    if (!selectedContactId) return [];

    const filteredLogs = timeLogs.filter(l => l.contactId === selectedContactId);
    const filteredTasks = tasks.filter(t => t.contactId === selectedContactId && (t.duration || 0) > 0);

    const combined: CombinedActivity[] = [
      ...filteredLogs.map(l => ({
        id: l.id,
        date: new Date(l.startTime),
        subject: l.subject || 'Work Session',
        details: l.notes || '',
        workerName: l.workerName,
        durationSeconds: l.durationSeconds,
        isBillable: l.isBillable || false,
        billableRate: l.billableRate || 0,
        source: (l.location ? 'Field App' : 'Manual Log') as 'Field App' | 'Manual Log',
        type: 'Staff / Employee' as const,
      })),
      ...filteredTasks.map(t => ({
        id: t.id,
        date: resolveEntryStart(t) ?? new Date(0),
        subject: t.title,
        details: t.description || '',
        workerName: t.ritualType ? 'System Ritual' : 'Staff Member',
        durationSeconds: t.duration || 0,
        isBillable: t.isBillable || false,
        billableRate: t.billableRate || 0,
        source: (t.ritualType ? 'Ritual' : 'Activity Manager') as 'Ritual' | 'Activity Manager',
        type: (t.ritualType ? 'Ritual' : 'Staff / Employee') as 'Ritual' | 'Staff / Employee',
        scheduledOnly: isScheduledPlaceholder(t),
      })),
    ];

    let final = combined;
    if (dateRange?.from) {
      const rangeEnd = dateRange.to ? endOfDay(dateRange.to) : endOfDay(dateRange.from);
      final = final.filter(a => isWithinInterval(a.date, { start: startOfDay(dateRange.from!), end: rangeEnd }));
    }

    return final.sort((a, b) => b.date.getTime() - a.date.getTime());
  }, [selectedContactId, timeLogs, tasks, dateRange]);

  const stats = useMemo(() => {
    const worked = activityData.filter(a => !a.scheduledOnly);
    const totalSeconds = worked.reduce((sum, a) => sum + a.durationSeconds, 0);
    const billableSeconds = worked.filter(a => a.isBillable).reduce((sum, a) => sum + a.durationSeconds, 0);
    const ritualSeconds = activityData.filter(a => a.type === 'Ritual').reduce((sum, a) => sum + a.durationSeconds, 0);
    const earned = worked
      .filter(a => a.isBillable)
      .reduce((sum, a) => sum + (a.durationSeconds / 3600) * (a.billableRate || 0), 0);

    return { totalSeconds, billableSeconds, ritualSeconds, earned };
  }, [activityData]);

  const selectedContact = contacts.find(c => c.id === selectedContactId);

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6 px-4 py-6 sm:px-8 sm:py-8">
      <ReportsPageHeader pageTitle="Work Activity Summary" showReportsHubButton={false} />

      <header className="flex flex-wrap items-center justify-between gap-4 print:hidden">
        <div className="flex items-center gap-4">
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-2 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
            <OgeemoIcon name="work-activity-summary" className="h-10 w-10" framed={false} />
          </div>
          <div className="space-y-0.5">
            <h1 className="text-2xl sm:text-3xl font-bold font-headline tracking-tight text-slate-900 dark:text-slate-100 leading-tight">
              Work Activity Summary
            </h1>
            <p className="text-sm sm:text-base text-slate-500 dark:text-slate-400">
              A consolidated timeline of work sessions, tasks, and notes for a client.
            </p>
          </div>
        </div>
        <Button
          onClick={handlePrint}
          disabled={!selectedContactId}
          className="h-10 rounded-xl bg-[#0c6b53] hover:bg-[#095542] text-white px-4 font-medium shadow-xs"
        >
          <Printer className="mr-2 h-4 w-4" />
          Print Report
        </Button>
      </header>

      {/* Filter Bar Card */}
      <section className="rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.03)] overflow-hidden print:hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 bg-[#eef5f2] dark:bg-emerald-950/35 px-5 py-3 border-b border-slate-200/75 dark:border-slate-800">
          <h2 className="text-sm font-semibold text-[#23433a] dark:text-emerald-200">
            Report Filters
          </h2>
          {(selectedContactId || dateRange?.from) && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setSelectedContactId(null);
                setDateRange(undefined);
              }}
              className="h-7 px-2 text-xs text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
            >
              <FilterX className="mr-1.5 h-3.5 w-3.5" />
              Clear filters
            </Button>
          )}
        </div>

        <div className="p-5 grid grid-cols-1 md:grid-cols-3 gap-5">
          <div className="space-y-2">
            <Label className="text-xs font-medium text-slate-600 dark:text-slate-300">
              Client or contact
            </Label>
            <ContactSelector
              contacts={contacts}
              selectedContactId={selectedContactId}
              onSelectContact={setSelectedContactId}
              className="w-full"
            />
          </div>

          <div className="space-y-2">
            <Label className="text-xs font-medium text-slate-600 dark:text-slate-300">
              Date range
            </Label>
            <div className="flex gap-2">
              <Popover open={isStartOpen} onOpenChange={setIsStartOpen}>
                <PopoverTrigger asChild>
                  <Button
                    variant="outline"
                    className={cn(
                      'h-10 flex-1 justify-start rounded-xl border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs font-normal',
                      !dateRange?.from && 'text-slate-500 dark:text-slate-400'
                    )}
                  >
                    <CalendarIcon className="mr-2 h-3.5 w-3.5 shrink-0 opacity-60" />
                    <span className="truncate">
                      {dateRange?.from ? format(dateRange.from, 'PP') : 'Start date'}
                    </span>
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0" align="start">
                  <CustomCalendar
                    mode="single"
                    selected={dateRange?.from}
                    onSelect={d => {
                      if (d) setDateRange(p => ({ from: d, to: p?.to }));
                      setIsStartOpen(false);
                    }}
                    initialFocus
                  />
                </PopoverContent>
              </Popover>

              <Popover open={isEndOpen} onOpenChange={setIsEndOpen}>
                <PopoverTrigger asChild>
                  <Button
                    variant="outline"
                    disabled={!dateRange?.from}
                    className={cn(
                      'h-10 flex-1 justify-start rounded-xl border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs font-normal',
                      !dateRange?.to && 'text-slate-500 dark:text-slate-400'
                    )}
                  >
                    <CalendarIcon className="mr-2 h-3.5 w-3.5 shrink-0 opacity-60" />
                    <span className="truncate">
                      {dateRange?.to ? format(dateRange.to, 'PP') : 'End date'}
                    </span>
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0" align="start">
                  <CustomCalendar
                    mode="single"
                    selected={dateRange?.to}
                    onSelect={d => {
                      if (d) setDateRange(p => ({ from: p?.from, to: d }));
                      setIsEndOpen(false);
                    }}
                    disabled={d => (dateRange?.from ? d < dateRange.from : false)}
                    initialFocus
                  />
                </PopoverContent>
              </Popover>
            </div>
          </div>

          <div className="space-y-2">
            <Label className="text-xs font-medium text-slate-600 dark:text-slate-300">
              Detail level
            </Label>
            <div className="inline-flex h-10 w-full rounded-xl border border-slate-200/90 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-1">
              <button
                type="button"
                onClick={() => setShowDetails(false)}
                className={cn(
                  'flex-1 rounded-lg text-xs font-medium transition-colors',
                  !showDetails
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                )}
              >
                Summary only
              </button>
              <button
                type="button"
                onClick={() => setShowDetails(true)}
                className={cn(
                  'flex-1 rounded-lg text-xs font-medium transition-colors',
                  showDetails
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                )}
              >
                Include notes
              </button>
            </div>
          </div>
        </div>
      </section>

      {isLoading ? (
        <div className="flex h-48 items-center justify-center rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900">
          <LoaderCircle className="h-6 w-6 animate-spin text-[#0c6b53] dark:text-emerald-400" />
        </div>
      ) : selectedContactId ? (
        <div ref={contentRef} className="space-y-6 print:p-0">
          {/* Print-only Header */}
          <div className="hidden print:block text-center border-b border-slate-200 pb-6 space-y-1.5">
            <h1 className="text-2xl font-bold text-slate-900">Work Activity Report</h1>
            <p className="text-sm text-slate-600 font-medium">
              Prepared for: {selectedContact?.businessName || selectedContact?.name}
            </p>
            <p className="text-xs text-slate-500">
              Period:{' '}
              {dateRange?.from
                ? `${format(dateRange.from, 'PP')} – ${dateRange.to ? format(dateRange.to, 'PP') : 'Present'}`
                : 'All time'}
            </p>
          </div>

          {/* Summary Metrics */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Total worked</p>
              <p className="mt-1 text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
                {formatTime(stats.totalSeconds)}
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Billable time</p>
              <p className="mt-1 text-2xl font-bold tabular-nums text-[#0c6b53] dark:text-emerald-400">
                {formatTime(stats.billableSeconds)}
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)] relative">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Automated rituals</p>
                <TooltipProvider>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <button
                        type="button"
                        aria-label="About automated rituals"
                        className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 transition-colors print:hidden"
                      >
                        <HelpCircle className="h-3.5 w-3.5" />
                      </button>
                    </TooltipTrigger>
                    <TooltipContent className="max-w-xs p-3">
                      <p className="text-xs font-semibold mb-1">Automated Rituals</p>
                      <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                        System-generated sessions from your <strong>Planning Rituals</strong> (such as Daily Wind-down) that keep work on schedule.
                      </p>
                    </TooltipContent>
                  </Tooltip>
                </TooltipProvider>
              </div>
              <p className="mt-1 text-2xl font-bold tabular-nums text-sky-700 dark:text-sky-400">
                {formatTime(stats.ritualSeconds)}
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Billable total</p>
              <p className="mt-1 text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
                {formatCurrency(stats.earned)}
              </p>
            </div>
          </div>

          {/* Activity Table Card */}
          <div className="rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.03)] overflow-hidden print:border-none print:shadow-none">
            <div className="flex flex-wrap items-center justify-between gap-2 bg-[#eef5f2] dark:bg-emerald-950/35 px-5 py-3.5 border-b border-slate-200/75 dark:border-slate-800 print:hidden">
              <div>
                <h2 className="text-sm font-semibold text-[#23433a] dark:text-emerald-200">
                  Work Activity Log — {selectedContact?.businessName || selectedContact?.name}
                </h2>
                <p className="text-xs text-[#23433a]/75 dark:text-emerald-200/70">
                  {activityData.length} {activityData.length === 1 ? 'session' : 'sessions'} recorded
                </p>
              </div>
            </div>

            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="bg-slate-50/70 dark:bg-slate-800/40 hover:bg-slate-50/70 dark:hover:bg-slate-800/40 border-b border-slate-200/80 dark:border-slate-800">
                    <TableHead className="w-32 text-xs font-semibold text-slate-600 dark:text-slate-300">Date</TableHead>
                    <TableHead className="text-xs font-semibold text-slate-600 dark:text-slate-300">Task / Activity</TableHead>
                    <TableHead className="text-xs font-semibold text-slate-600 dark:text-slate-300">Source</TableHead>
                    <TableHead className="text-right text-xs font-semibold text-slate-600 dark:text-slate-300">Duration</TableHead>
                    <TableHead className="text-right text-xs font-semibold text-slate-600 dark:text-slate-300">Billing</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {activityData.length > 0 ? (
                    activityData.map((a) => (
                      <React.Fragment key={a.id}>
                        <TableRow className="hover:bg-emerald-50/35 dark:hover:bg-emerald-950/20 border-b border-slate-100 dark:border-slate-800/80">
                          <TableCell className="text-xs font-medium text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap">
                            {format(a.date, 'yyyy-MM-dd')}
                          </TableCell>
                          <TableCell>
                            <div className="flex flex-col gap-0.5">
                              <div className="flex items-center gap-1.5">
                                <span className="font-medium text-sm text-slate-900 dark:text-slate-100">
                                  {a.subject}
                                </span>
                                {a.type === 'Ritual' && (
                                  <Bot className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400 shrink-0" />
                                )}
                              </div>
                              <span className="text-xs text-slate-500 dark:text-slate-400 inline-flex items-center gap-1">
                                <User className="h-3 w-3" />
                                {a.workerName}
                              </span>
                            </div>
                          </TableCell>
                          <TableCell>
                            <span
                              className={cn(
                                'inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium',
                                a.type === 'Ritual'
                                  ? 'bg-sky-50 text-sky-700 dark:bg-sky-950/50 dark:text-sky-300'
                                  : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                              )}
                            >
                              {a.source}
                            </span>
                          </TableCell>
                          <TableCell className="text-right text-sm font-medium tabular-nums text-slate-900 dark:text-slate-100 whitespace-nowrap">
                            {formatTime(a.durationSeconds)}
                          </TableCell>
                          <TableCell className="text-right whitespace-nowrap">
                            {a.scheduledOnly ? (
                              <span className="inline-flex items-center rounded-md bg-amber-50 dark:bg-amber-950/50 px-2 py-0.5 text-xs font-medium text-amber-700 dark:text-amber-300">
                                Scheduled – not yet worked
                              </span>
                            ) : a.isBillable ? (
                              <div className="flex flex-col items-end">
                                <span className="inline-flex items-center rounded-md bg-[#e6f4ee] dark:bg-emerald-950/60 px-2 py-0.5 text-xs font-medium text-[#0c6b53] dark:text-emerald-300">
                                  Billable
                                </span>
                                <span className="text-[11px] tabular-nums text-slate-500 dark:text-slate-400 mt-0.5">
                                  {formatCurrency(a.billableRate)}/hr
                                </span>
                              </div>
                            ) : (
                              <span className="text-xs text-slate-400 dark:text-slate-500">
                                Non-billable
                              </span>
                            )}
                          </TableCell>
                        </TableRow>
                        {showDetails && a.details && (
                          <TableRow className="bg-slate-50/70 dark:bg-slate-800/30 hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                            <TableCell />
                            <TableCell colSpan={4} className="py-3 pr-8">
                              <div className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed border-l-2 border-[#0c6b53]/35 pl-3 whitespace-pre-wrap">
                                {a.details}
                              </div>
                            </TableCell>
                          </TableRow>
                        )}
                      </React.Fragment>
                    ))
                  ) : (
                    <TableRow>
                      <TableCell colSpan={5} className="h-32 text-center text-sm text-slate-500 dark:text-slate-400">
                        No work activity recorded for this period.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
                {activityData.length > 0 && (
                  <TableFooter className="bg-[#eef5f2]/65 dark:bg-emerald-950/25 border-t border-slate-200/80 dark:border-slate-800">
                    <TableRow>
                      <TableCell colSpan={3} className="text-right text-sm font-semibold text-slate-700 dark:text-slate-200">
                        Total billable amount
                      </TableCell>
                      <TableCell colSpan={2} className="text-right text-base font-bold tabular-nums text-[#0c6b53] dark:text-emerald-400">
                        {formatCurrency(stats.earned)}
                      </TableCell>
                    </TableRow>
                  </TableFooter>
                )}
              </Table>
            </div>
          </div>
        </div>
      ) : (
        <div className="rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 py-16 px-6 text-center shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#eef5f2] dark:bg-emerald-950/50 text-[#0c6b53] dark:text-emerald-400 mb-4">
            <Briefcase className="h-6 w-6" />
          </div>
          <h3 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
            Select a client to generate a summary
          </h3>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
            Choose a client or contact to review their work sessions, time totals, and billable amounts.
          </p>
          <div className="mt-5 flex justify-center">
            <ContactSelector
              contacts={contacts}
              selectedContactId={selectedContactId}
              onSelectContact={setSelectedContactId}
              className="w-72"
            />
          </div>
        </div>
      )}
    </div>
  );
}
