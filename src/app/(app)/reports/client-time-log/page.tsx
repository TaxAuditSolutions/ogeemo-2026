'use client';

import React, { useState, useEffect, useMemo, useCallback, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { OgeemoIcon } from '@/components/icons/ogeemo-icons';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  TableFooter,
} from '@/components/ui/table';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  DropdownMenuSeparator,
} from '@/components/ui/dropdown-menu';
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
import { Button } from '@/components/ui/button';
import {
  LoaderCircle,
  MoreVertical,
  Edit,
  Trash2,
  Calendar as CalendarIcon,
  Plus,
  ArrowUpDown,
  ArrowUpAZ,
  ArrowDownAZ,
  ArrowUpZA,
  FileDigit,
  Clock,
  FilterX,
} from 'lucide-react';
import { format, isWithinInterval, startOfDay, endOfDay } from 'date-fns';
import { type DateRange } from 'react-day-picker';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { useAuth } from '@/context/auth-context';
import { useToast } from '@/hooks/use-toast';
import { getWorkers, type Worker } from '@/services/payroll-service';
import { getTimeLogs, deleteTimeLog } from '@/services/timelog-service';
import { getTasksForUser } from '@/services/project-service';
import { getContacts, type Contact } from '@/services/contact-service';
import { getUserProfile } from '@/core/user-profile-service';
import { formatTime, cn, formatCurrency } from '@/lib/utils';
import { isScheduledPlaceholder } from '@/lib/duration-source';
import { resolveEntryStart } from '@/lib/time-entry-date';
import { eligibleRefsForContact } from '@/lib/billing-eligibility';
import { writeInvoiceDraftHandoff } from '@/lib/invoice-handoff';
import { ReportsPageHeader } from '@/components/reports/page-header';
import { LogTimeDialog } from '@/components/reports/log-time-dialog';
import { ContactSelector } from '@/components/contacts/contact-selector';
import { Label } from '@/components/ui/label';
import { CustomCalendar } from '@/components/ui/custom-calendar';
import { errorEmitter } from '@/firebase/error-emitter';
import { FirestorePermissionError, type SecurityRuleContext } from '@/firebase/errors';

function ClientTimeLogReportContent() {
  const [workers, setWorkers] = useState<Worker[]>([]);
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [timeLogs, setTimeLogs] = useState<any[]>([]);
  const [tasks, setTasks] = useState<any[]>([]);
  const [adminName, setAdminName] = useState<string>('Admin');
  const [isLoading, setIsLoading] = useState(true);
  const { user } = useAuth();
  const { toast } = useToast();
  const router = useRouter();
  const searchParams = useSearchParams();
  const highlightedId = searchParams.get('highlight');

  const [isLogTimeDialogOpen, setIsLogTimeDialogOpen] = useState(false);
  const [entryToEdit, setEntryToEdit] = useState<any | null>(null);
  const [entryToDelete, setEntryToDelete] = useState<any | null>(null);

  const [selectedContactId, setSelectedContactId] = useState<string | null>(null);
  const [dateRange, setDateRange] = useState<DateRange | undefined>(undefined);
  const [isStartDatePickerOpen, setIsStartDatePickerOpen] = useState(false);
  const [isEndDatePickerOpen, setIsEndDatePickerOpen] = useState(false);

  const [sortConfig, setSortConfig] = useState<{ key: string; direction: 'asc' | 'desc' } | null>({
    key: 'startTime',
    direction: 'desc',
  });

  const loadData = useCallback(async () => {
    if (!user) {
      setIsLoading(false);
      return;
    }
    setIsLoading(true);
    try {
      const [fetchedWorkers, fetchedContacts, fetchedLogs, fetchedTasks, profile] = await Promise.all([
        getWorkers(user.uid).catch(err => {
          if (err.code === 'permission-denied') throw { ...err, path: 'contacts' };
          throw err;
        }),
        getContacts().catch(err => {
          if (err.code === 'permission-denied') throw { ...err, path: 'contacts' };
          throw err;
        }),
        getTimeLogs().catch(err => {
          if (err.code === 'permission-denied') throw { ...err, path: 'timeLogs' };
          throw err;
        }),
        getTasksForUser().catch(err => {
          if (err.code === 'permission-denied') throw { ...err, path: 'tasks' };
          throw err;
        }),
        getUserProfile(user.uid).catch(err => {
          if (err.code === 'permission-denied') throw { ...err, path: 'users' };
          throw err;
        }),
      ]);

      const name = profile?.displayName || user.displayName || user.email || 'Admin';
      setAdminName(name);

      setWorkers(fetchedWorkers);
      setContacts(fetchedContacts);
      setTimeLogs(fetchedLogs);
      setTasks(fetchedTasks.filter(t => (t.duration || 0) > 0));
    } catch (error: any) {
      if (error.code === 'permission-denied') {
        const permissionError = new FirestorePermissionError({
          path: error.path || 'unknown',
          operation: 'list',
        } satisfies SecurityRuleContext);
        errorEmitter.emit('permission-error', permissionError);
      }
      toast({ variant: 'destructive', title: 'Failed to load data', description: error.message });
    } finally {
      setIsLoading(false);
    }
  }, [user, toast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    if (highlightedId && !isLoading) {
      const timeoutId = setTimeout(() => {
        const rowElement = document.getElementById(`row-${highlightedId}`);
        if (rowElement) {
          rowElement.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
      }, 300);
      return () => clearTimeout(timeoutId);
    }
  }, [highlightedId, isLoading]);

  const clientEntries = useMemo(() => {
    const fromLogs = timeLogs
      .filter(tl => !!tl.contactId)
      .map(tl => {
        const worker = workers.find(w => w.id === tl.workerId);
        const contact = contacts.find(c => c.id === tl.contactId);

        return {
          ...tl,
          id: tl.id,
          workerId: tl.workerId,
          workerName: worker ? worker.name : tl.workerId === user?.uid ? adminName : tl.workerName || 'Unknown',
          contactName: contact ? contact.name : tl.contactName || 'Client',
          contactId: tl.contactId,
          startTime: new Date(tl.startTime),
          durationSeconds: tl.durationSeconds,
          source: 'log',
          isBillable: tl.isBillable || false,
          billableRate: tl.billableRate || 0,
          subject: tl.subject || '',
          details: tl.notes || '',
          scheduledOnly: false,
        };
      });

    const fromTasks = tasks
      .filter(t => !!t.contactId)
      .map(t => {
        const workerId = t.workerId || user?.uid;
        const worker = workers.find(w => w.id === workerId);
        const contact = contacts.find(c => c.id === t.contactId);

        return {
          ...t,
          id: t.id,
          workerId: workerId,
          workerName: worker ? worker.name : workerId === user?.uid ? adminName : 'Unknown',
          contactName: contact ? contact.name : 'Client',
          contactId: t.contactId,
          startTime: resolveEntryStart(t) ?? new Date(),
          durationSeconds: t.duration || 0,
          source: 'calendar',
          isBillable: t.isBillable || false,
          billableRate: t.billableRate || 0,
          subject: t.title || '',
          details: t.description || '',
          scheduledOnly: isScheduledPlaceholder(t),
        };
      });

    let combined = [...fromLogs, ...fromTasks];

    if (selectedContactId) {
      combined = combined.filter(e => e.contactId === selectedContactId);
    }

    if (dateRange?.from) {
      const rangeEnd = dateRange.to ? endOfDay(dateRange.to) : endOfDay(dateRange.from);
      combined = combined.filter(e => isWithinInterval(e.startTime, { start: startOfDay(dateRange.from!), end: rangeEnd }));
    }

    if (sortConfig) {
      combined.sort((a, b) => {
        let aValue: any;
        let bValue: any;

        if (sortConfig.key === 'startTime') {
          aValue = a.startTime.getTime();
          bValue = b.startTime.getTime();
        } else if (sortConfig.key === 'isBillable') {
          aValue = a.isBillable ? 1 : 0;
          bValue = b.isBillable ? 1 : 0;
        } else {
          aValue = String(a[sortConfig.key] || '').toLowerCase();
          bValue = String(b[sortConfig.key] || '').toLowerCase();
        }

        if (aValue < bValue) return sortConfig.direction === 'asc' ? -1 : 1;
        if (aValue > bValue) return sortConfig.direction === 'asc' ? 1 : -1;
        return 0;
      });
    }

    return combined;
  }, [timeLogs, tasks, workers, contacts, selectedContactId, dateRange, user, adminName, sortConfig]);

  const totalBillableDuration = useMemo(
    () => clientEntries.reduce((acc, e) => acc + (e.isBillable && !e.scheduledOnly ? e.durationSeconds : 0), 0),
    [clientEntries]
  );
  const totalBillableAmount = useMemo(
    () =>
      clientEntries.reduce(
        (acc, e) => acc + (e.isBillable && !e.scheduledOnly ? (e.durationSeconds / 3600) * (e.billableRate || 0) : 0),
        0
      ),
    [clientEntries]
  );

  const handleConfirmDelete = async () => {
    if (!entryToDelete) return;
    try {
      if (entryToDelete.source === 'log') {
        await deleteTimeLog(entryToDelete.id);
      } else {
        toast({
          variant: 'destructive',
          title: 'Action Restricted',
          description: 'Calendar events must be deleted from the Calendar or Task Board.',
        });
        return;
      }
      toast({ title: 'Time Log Deleted' });
      loadData();
    } catch (error: any) {
      toast({ variant: 'destructive', title: 'Delete Failed', description: error.message });
    } finally {
      setIsLoading(false);
      setEntryToDelete(null);
    }
  };

  const handleOpenLogTimeDialog = (entry: any) => {
    setEntryToEdit(entry);
    setIsLogTimeDialogOpen(true);
  };

  const handleScheduleEvent = (entry: any) => {
    const query = new URLSearchParams({
      title: entry.subject || entry.title || '',
      notes: entry.details || entry.notes || '',
      contactId: entry.contactId || '',
    });
    router.push(`/event-manager?${query.toString()}`);
  };

  const handleCreateInvoice = (contactId: string | null) => {
    if (!contactId) return;
    const entryRefs = eligibleRefsForContact(clientEntries, contactId);
    if (entryRefs.length > 0) {
      writeInvoiceDraftHandoff({ contactId, entryRefs });
    }
    router.push(`/accounting/invoices/create?contactId=${contactId}`);
  };

  const requestSort = (key: string) => {
    let direction: 'asc' | 'desc' = 'asc';
    if (sortConfig && sortConfig.key === key && sortConfig.direction === 'asc') {
      direction = 'desc';
    }
    setSortConfig({ key, direction });
  };

  const workersForSelection = useMemo(() => {
    const adminWorker: Worker = {
      id: user?.uid || '',
      name: `${adminName} (Admin)`,
      email: user?.email || '',
      workerType: 'employee',
      payType: 'salary',
      payRate: 0,
      userId: user?.uid || '',
      folderId: 'all',
    } as Worker;
    return [adminWorker, ...workers];
  }, [workers, user, adminName]);

  return (
    <>
      <div className="mx-auto w-full max-w-6xl space-y-6 px-4 py-6 sm:px-8 sm:py-8">
        <ReportsPageHeader pageTitle="Client Time Log" />

        <header className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-2 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
              <OgeemoIcon name="client-time-log-report" className="h-10 w-10" framed={false} />
            </div>
            <div className="space-y-0.5">
              <h1 className="text-2xl sm:text-3xl font-bold font-headline tracking-tight text-slate-900 dark:text-slate-100 leading-tight">
                Client Time Log
              </h1>
              <p className="text-sm sm:text-base text-slate-500 dark:text-slate-400">
                Detailed record of work performed for clients, ready for invoicing.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-4">
            <div className="hidden sm:flex items-center gap-5 pr-2 border-r border-slate-200 dark:border-slate-800">
              <div className="text-right">
                <p className="text-xs text-slate-500 dark:text-slate-400">Billable time</p>
                <p className="text-sm font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                  {formatTime(totalBillableDuration)}
                </p>
              </div>
              <div className="text-right">
                <p className="text-xs text-slate-500 dark:text-slate-400">Billable total</p>
                <p className="text-sm font-semibold tabular-nums text-[#0c6b53] dark:text-emerald-400">
                  {formatCurrency(totalBillableAmount)}
                </p>
              </div>
            </div>
            <Button
              onClick={() => setIsLogTimeDialogOpen(true)}
              className="h-10 rounded-xl bg-[#0c6b53] hover:bg-[#095542] text-white px-4 font-medium shadow-xs"
            >
              <Plus className="mr-2 h-4 w-4" />
              Log time
            </Button>
          </div>
        </header>

        <section className="rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.03)] overflow-hidden">
          <div className="p-4 sm:p-5 border-b border-slate-200/80 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/60">
            <div className="flex flex-wrap items-end gap-4">
              <div className="space-y-1.5">
                <Label className="text-xs font-medium text-slate-600 dark:text-slate-300">Client</Label>
                <ContactSelector
                  contacts={contacts}
                  selectedContactId={selectedContactId}
                  onSelectContact={setSelectedContactId}
                  className="w-64"
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-medium text-slate-600 dark:text-slate-300">Start date</Label>
                <Popover open={isStartDatePickerOpen} onOpenChange={setIsStartDatePickerOpen}>
                  <PopoverTrigger asChild>
                    <Button
                      variant="outline"
                      className={cn(
                        'h-10 w-44 justify-start text-left font-normal rounded-xl border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 text-sm',
                        !dateRange?.from && 'text-slate-500 dark:text-slate-400'
                      )}
                    >
                      <CalendarIcon className="mr-2 h-4 w-4 opacity-50 shrink-0" />
                      <span className="truncate">{dateRange?.from ? format(dateRange.from, 'PP') : 'Any start'}</span>
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-auto p-0" align="start">
                    <CustomCalendar
                      mode="single"
                      selected={dateRange?.from}
                      onSelect={date => {
                        if (date) {
                          setDateRange(prev => ({ from: date, to: prev?.to }));
                          setIsStartDatePickerOpen(false);
                        }
                      }}
                      initialFocus
                    />
                  </PopoverContent>
                </Popover>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-medium text-slate-600 dark:text-slate-300">End date</Label>
                <Popover open={isEndDatePickerOpen} onOpenChange={setIsEndDatePickerOpen}>
                  <PopoverTrigger asChild>
                    <Button
                      variant="outline"
                      className={cn(
                        'h-10 w-44 justify-start text-left font-normal rounded-xl border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 text-sm',
                        !dateRange?.to && 'text-slate-500 dark:text-slate-400'
                      )}
                    >
                      <CalendarIcon className="mr-2 h-4 w-4 opacity-50 shrink-0" />
                      <span className="truncate">{dateRange?.to ? format(dateRange.to, 'PP') : 'Any end'}</span>
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-auto p-0" align="start">
                    <CustomCalendar
                      mode="single"
                      selected={dateRange?.to}
                      onSelect={date => {
                        if (date) {
                          setDateRange(prev => ({ from: prev?.from, to: date }));
                          setIsEndDatePickerOpen(false);
                        }
                      }}
                      disabled={date => (dateRange?.from ? date < dateRange.from : false)}
                      initialFocus
                    />
                  </PopoverContent>
                </Popover>
              </div>

              {(selectedContactId || dateRange) && (
                <Button
                  variant="ghost"
                  className="h-10 rounded-xl text-slate-600 dark:text-slate-300"
                  onClick={() => {
                    setSelectedContactId(null);
                    setDateRange(undefined);
                  }}
                >
                  <FilterX className="mr-1.5 h-4 w-4" />
                  Clear
                </Button>
              )}
            </div>
          </div>

          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="bg-[#eef5f2] dark:bg-emerald-950/35 hover:bg-[#eef5f2] dark:hover:bg-emerald-950/35 border-b border-slate-200/80 dark:border-slate-800">
                  <TableHead className="p-0">
                    <Button
                      variant="ghost"
                      onClick={() => requestSort('contactName')}
                      className="h-10 w-full justify-start px-4 text-xs font-semibold text-[#23433a] dark:text-emerald-200 hover:bg-emerald-100/50 dark:hover:bg-emerald-900/30 rounded-none"
                    >
                      Client
                      {sortConfig?.key === 'contactName' ? (
                        sortConfig.direction === 'asc' ? (
                          <ArrowUpAZ className="ml-1.5 h-3.5 w-3.5" />
                        ) : (
                          <ArrowDownAZ className="ml-1.5 h-3.5 w-3.5" />
                        )
                      ) : (
                        <ArrowUpDown className="ml-1.5 h-3.5 w-3.5 opacity-40" />
                      )}
                    </Button>
                  </TableHead>
                  <TableHead className="p-0">
                    <Button
                      variant="ghost"
                      onClick={() => requestSort('workerName')}
                      className="h-10 w-full justify-start px-4 text-xs font-semibold text-[#23433a] dark:text-emerald-200 hover:bg-emerald-100/50 dark:hover:bg-emerald-900/30 rounded-none"
                    >
                      Employee
                      {sortConfig?.key === 'workerName' ? (
                        sortConfig.direction === 'asc' ? (
                          <ArrowUpAZ className="ml-1.5 h-3.5 w-3.5" />
                        ) : (
                          <ArrowDownAZ className="ml-1.5 h-3.5 w-3.5" />
                        )
                      ) : (
                        <ArrowUpDown className="ml-1.5 h-3.5 w-3.5 opacity-40" />
                      )}
                    </Button>
                  </TableHead>
                  <TableHead className="p-0">
                    <Button
                      variant="ghost"
                      onClick={() => requestSort('startTime')}
                      className="h-10 w-full justify-start px-4 text-xs font-semibold text-[#23433a] dark:text-emerald-200 hover:bg-emerald-100/50 dark:hover:bg-emerald-900/30 rounded-none"
                    >
                      Date
                      {sortConfig?.key === 'startTime' ? (
                        sortConfig.direction === 'asc' ? (
                          <ArrowUpZA className="ml-1.5 h-3.5 w-3.5" />
                        ) : (
                          <ArrowDownAZ className="ml-1.5 h-3.5 w-3.5" />
                        )
                      ) : (
                        <ArrowUpDown className="ml-1.5 h-3.5 w-3.5 opacity-40" />
                      )}
                    </Button>
                  </TableHead>
                  <TableHead className="text-xs font-semibold text-[#23433a] dark:text-emerald-200">Subject</TableHead>
                  <TableHead className="text-right text-xs font-semibold text-[#23433a] dark:text-emerald-200">Duration</TableHead>
                  <TableHead className="p-0">
                    <Button
                      variant="ghost"
                      onClick={() => requestSort('isBillable')}
                      className="h-10 w-full justify-end px-4 text-xs font-semibold text-[#23433a] dark:text-emerald-200 hover:bg-emerald-100/50 dark:hover:bg-emerald-900/30 rounded-none"
                    >
                      Billable
                      {sortConfig?.key === 'isBillable' ? (
                        sortConfig.direction === 'asc' ? (
                          <ArrowUpAZ className="ml-1.5 h-3.5 w-3.5" />
                        ) : (
                          <ArrowDownAZ className="ml-1.5 h-3.5 w-3.5" />
                        )
                      ) : (
                        <ArrowUpDown className="ml-1.5 h-3.5 w-3.5 opacity-40" />
                      )}
                    </Button>
                  </TableHead>
                  <TableHead className="w-12">
                    <span className="sr-only">Actions</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {isLoading ? (
                  <TableRow>
                    <TableCell colSpan={7} className="text-center h-28">
                      <LoaderCircle className="mx-auto h-6 w-6 animate-spin text-[#0c6b53] dark:text-emerald-400" />
                    </TableCell>
                  </TableRow>
                ) : clientEntries.length > 0 ? (
                  clientEntries.map(entry => (
                    <TableRow
                      key={entry.id}
                      id={`row-${entry.id}`}
                      className={cn(
                        'hover:bg-emerald-50/35 dark:hover:bg-emerald-950/20 border-b border-slate-100 dark:border-slate-800/80',
                        highlightedId === entry.id &&
                          'bg-[#e6f4ee] dark:bg-emerald-950/50 ring-2 ring-[#0c6b53] ring-inset'
                      )}
                    >
                      <TableCell className="font-medium text-slate-900 dark:text-slate-100">
                        {entry.contactName}
                      </TableCell>
                      <TableCell className="text-slate-700 dark:text-slate-300">{entry.workerName}</TableCell>
                      <TableCell className="tabular-nums text-slate-600 dark:text-slate-400 whitespace-nowrap">
                        {format(entry.startTime, 'yyyy-MM-dd')}
                      </TableCell>
                      <TableCell className="max-w-xs truncate text-slate-700 dark:text-slate-300">
                        <span>{entry.subject || entry.title}</span>
                        {entry.scheduledOnly && (
                          <span className="ml-2 inline-flex items-center rounded-md bg-amber-50 dark:bg-amber-950/50 px-2 py-0.5 text-[11px] font-medium text-amber-700 dark:text-amber-300">
                            Scheduled – not yet worked
                          </span>
                        )}
                      </TableCell>
                      <TableCell className="text-right font-medium tabular-nums text-slate-900 dark:text-slate-100 whitespace-nowrap">
                        {formatTime(entry.durationSeconds)}
                      </TableCell>
                      <TableCell className="text-right font-medium tabular-nums text-slate-900 dark:text-slate-100 whitespace-nowrap">
                        {entry.isBillable && !entry.scheduledOnly ? (
                          <span className="text-[#0c6b53] dark:text-emerald-400">
                            {formatCurrency((entry.durationSeconds / 3600) * (entry.billableRate || 0))}
                          </span>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </TableCell>
                      <TableCell>
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="icon" className="h-8 w-8 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-slate-100">
                              <MoreVertical className="h-4 w-4" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end" className="rounded-xl">
                            <DropdownMenuItem onSelect={() => handleScheduleEvent(entry)}>
                              <Clock className="mr-2 h-4 w-4" /> Schedule an event
                            </DropdownMenuItem>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem onSelect={() => handleCreateInvoice(entry.contactId)}>
                              <FileDigit className="mr-2 h-4 w-4" /> Create invoice
                            </DropdownMenuItem>
                            <DropdownMenuSeparator />
                            {entry.source === 'log' ? (
                              <>
                                <DropdownMenuItem onSelect={() => handleOpenLogTimeDialog(entry)}>
                                  <Edit className="mr-2 h-4 w-4" /> Edit details
                                </DropdownMenuItem>
                                <DropdownMenuItem
                                  onSelect={() => setEntryToDelete(entry)}
                                  className="text-red-600 dark:text-red-400 focus:text-red-600"
                                >
                                  <Trash2 className="mr-2 h-4 w-4" /> Delete
                                </DropdownMenuItem>
                              </>
                            ) : (
                              <DropdownMenuItem onSelect={() => router.push(`/event-manager?eventId=${entry.id}`)}>
                                <Edit className="mr-2 h-4 w-4" /> Edit details
                              </DropdownMenuItem>
                            )}
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </TableCell>
                    </TableRow>
                  ))
                ) : (
                  <TableRow>
                    <TableCell colSpan={7} className="text-center h-28 text-sm text-slate-500 dark:text-slate-400">
                      No client-attributed entries found.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
              {clientEntries.length > 0 && (
                <TableFooter className="bg-[#eef5f2]/75 dark:bg-emerald-950/30 border-t border-slate-200/80 dark:border-slate-800">
                  <TableRow>
                    <TableCell colSpan={4} className="text-right text-sm font-semibold text-[#23433a] dark:text-emerald-200">
                      Billable totals
                    </TableCell>
                    <TableCell className="text-right text-sm font-bold tabular-nums text-slate-900 dark:text-slate-100">
                      {formatTime(totalBillableDuration)}
                    </TableCell>
                    <TableCell className="text-right text-base font-bold tabular-nums text-[#0c6b53] dark:text-emerald-400">
                      {formatCurrency(totalBillableAmount)}
                    </TableCell>
                    <TableCell />
                  </TableRow>
                </TableFooter>
              )}
            </Table>
          </div>

          {selectedContactId && clientEntries.length > 0 && (
            <div className="flex justify-end border-t border-slate-200/80 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/60 px-5 py-4">
              <Button
                onClick={() => handleCreateInvoice(selectedContactId)}
                className="h-10 rounded-xl bg-[#0c6b53] hover:bg-[#095542] text-white px-4 font-medium"
              >
                <FileDigit className="mr-2 h-4 w-4" />
                Create invoice for {contacts.find(c => c.id === selectedContactId)?.name}
              </Button>
            </div>
          )}
        </section>
      </div>

      <LogTimeDialog
        isOpen={isLogTimeDialogOpen}
        onOpenChange={isOpen => {
          setIsLogTimeDialogOpen(isOpen);
          if (!isOpen) {
            setEntryToEdit(null);
          }
        }}
        workers={workersForSelection}
        onTimeLogged={loadData}
        entryToEdit={entryToEdit}
      />

      <Suspense>
        <AlertDialog open={!!entryToDelete} onOpenChange={() => setEntryToDelete(null)}>
          <AlertDialogContent className="rounded-2xl border-slate-200 dark:border-slate-800">
            <AlertDialogHeader>
              <AlertDialogTitle>Delete time entry?</AlertDialogTitle>
              <AlertDialogDescription>
                This will permanently remove this time log entry from your records.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel className="rounded-xl">Cancel</AlertDialogCancel>
              <AlertDialogAction
                onClick={handleConfirmDelete}
                className="rounded-xl bg-red-600 hover:bg-red-700 text-white"
              >
                Delete
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </Suspense>
    </>
  );
}

export default function ClientTimeLogReportPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[60vh] w-full items-center justify-center">
          <LoaderCircle className="h-8 w-8 animate-spin text-[#0c6b53] dark:text-emerald-400" />
        </div>
      }
    >
      <ClientTimeLogReportContent />
    </Suspense>
  );
}
