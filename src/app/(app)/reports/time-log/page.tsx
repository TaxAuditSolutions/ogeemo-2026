'use client';

import React, { useState, useEffect, useMemo, useCallback, Suspense } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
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
  FilterX,
  Calendar as CalendarIcon,
  Plus,
  UserPlus,
  Clock,
  Pencil,
  ArrowUpDown,
  ArrowUpAZ,
  ArrowDownAZ,
  ArrowUpZA,
  Files,
  FileDigit,
} from 'lucide-react';
import { format, isWithinInterval, startOfDay, endOfDay } from 'date-fns';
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
import { isEligibleForBilling, toEntryRef, type EntryRef } from '@/lib/billing-eligibility';
import { writeInvoiceDraftHandoff } from '@/lib/invoice-handoff';
import { ReportsPageHeader } from '@/components/reports/page-header';
import { LogTimeDialog } from '@/components/reports/log-time-dialog';
import NewWorkerDialog from '@/components/contacts/new-worker-dialog';
import { findSelfContact } from '@/lib/self-contact';
import { WorkerSelector } from '@/components/reports/WorkerSelector';
import { Label } from '@/components/ui/label';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { CustomCalendar } from '@/components/ui/custom-calendar';
import { errorEmitter } from '@/firebase/error-emitter';
import { FirestorePermissionError, type SecurityRuleContext } from '@/firebase/errors';

function WorkerTimeLogReportContent() {
  const [workers, setWorkers] = useState<Worker[]>([]);
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [timeLogs, setTimeLogs] = useState<any[]>([]);
  const [tasks, setTasks] = useState<any[]>([]);
  const [adminName, setAdminName] = useState<string>('Admin');
  const [isLoading, setIsLoading] = useState(true);
  const { user } = useAuth();
  const { toast } = useToast();
  const router = useRouter();

  const [isLogTimeDialogOpen, setIsLogTimeDialogOpen] = useState(false);
  const [isWorkerFormOpen, setIsWorkerFormOpen] = useState(false);
  const [entryToEdit, setEntryToEdit] = useState<any | null>(null);
  const [entryToDelete, setEntryToDelete] = useState<any | null>(null);
  const [preselectedWorkerId, setPreselectedWorkerId] = useState<string | null>(null);

  const [selectedWorkerId, setSelectedWorkerId] = useState<string | null>(null);
  const [startDate, setStartDate] = useState<Date | undefined>(undefined);
  const [endDate, setEndDate] = useState<Date | undefined>(undefined);
  const [isStartFilterOpen, setIsStartFilterOpen] = useState(false);
  const [isEndFilterOpen, setIsEndFilterOpen] = useState(false);

  const [sortConfig, setSortConfig] = useState<{ key: string; direction: 'asc' | 'desc' } | null>({
    key: 'startTime',
    direction: 'desc',
  });

  const handleWorkerSaved = () => {
    toast({
      title: 'Employee added',
      description: 'The new employee is now available in the employee selector.',
    });
    loadData();
  };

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

  const allMergedEntries = useMemo(() => {
    const fromLogs = timeLogs.map(tl => {
      const worker = workers.find(w => w.id === tl.workerId);
      const contact = contacts.find(c => c.id === tl.contactId);

      return {
        ...tl,
        id: tl.id,
        workerId: tl.workerId,
        workerName: worker ? worker.name : tl.workerId === user?.uid ? adminName : tl.workerName || 'Unknown',
        contactName: contact ? contact.name : 'Internal',
        startTime: new Date(tl.startTime),
        durationSeconds: tl.durationSeconds,
        source: 'log',
        isBillable: tl.isBillable || false,
        billableRate: tl.billableRate || 0,
        notes: tl.notes || tl.description || tl.subject || '',
        documentFolderId: worker?.documentFolderId,
        scheduledOnly: false,
      };
    });

    const fromTasks = tasks.map(t => {
      const workerId = t.workerId || user?.uid;
      const worker = workers.find(w => w.id === workerId);
      const contact = contacts.find(c => c.id === t.contactId);

      return {
        ...t,
        id: t.id,
        workerId: workerId,
        workerName: worker ? worker.name : workerId === user?.uid ? adminName : 'Unknown',
        contactName: contact ? contact.name : 'Internal',
        startTime: resolveEntryStart(t) ?? new Date(),
        durationSeconds: t.duration || 0,
        source: 'calendar',
        isBillable: t.isBillable || false,
        billableRate: t.billableRate || 0,
        notes: t.description || t.title || '',
        documentFolderId: worker?.documentFolderId,
        scheduledOnly: isScheduledPlaceholder(t),
      };
    });

    let combined = [...fromLogs, ...fromTasks];

    if (selectedWorkerId) {
      combined = combined.filter(e => e.workerId === selectedWorkerId);
    }

    if (startDate) {
      const rangeEnd = endDate ? endOfDay(endDate) : endOfDay(startDate);
      combined = combined.filter(e => isWithinInterval(e.startTime, { start: startOfDay(startDate), end: rangeEnd }));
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
  }, [timeLogs, tasks, workers, contacts, selectedWorkerId, startDate, endDate, user, adminName, sortConfig]);

  const actualDurationSeconds = useMemo(
    () => allMergedEntries.reduce((acc, e) => acc + (e.scheduledOnly ? 0 : e.durationSeconds), 0),
    [allMergedEntries]
  );
  const scheduledDurationSeconds = useMemo(
    () => allMergedEntries.reduce((acc, e) => acc + (e.scheduledOnly ? e.durationSeconds : 0), 0),
    [allMergedEntries]
  );
  const billableDurationSeconds = useMemo(
    () => allMergedEntries.reduce((acc, e) => acc + (e.isBillable && !e.scheduledOnly ? e.durationSeconds : 0), 0),
    [allMergedEntries]
  );
  const totalBillableAmount = useMemo(
    () =>
      allMergedEntries.reduce(
        (acc, e) => acc + (e.isBillable && !e.scheduledOnly ? (e.durationSeconds / 3600) * (e.billableRate || 0) : 0),
        0
      ),
    [allMergedEntries]
  );

  const requestSort = (key: string) => {
    let direction: 'asc' | 'desc' = 'asc';
    if (sortConfig && sortConfig.key === key && sortConfig.direction === 'asc') {
      direction = 'desc';
    }
    setSortConfig({ key, direction });
  };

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
      title: entry.title || entry.subject || '',
      notes: entry.notes || entry.details || entry.description || '',
      contactId: entry.contactId || '',
    });
    router.push(`/event-manager?${query.toString()}`);
  };

  const eligibleEntries = useMemo(
    () => allMergedEntries.filter(e => isEligibleForBilling(e)),
    [allMergedEntries]
  );

  const eligibleByContact = useMemo(() => {
    const groups = new Map<string, { entries: typeof eligibleEntries; amount: number }>();
    eligibleEntries.forEach(e => {
      if (!e.contactId) return;
      const group = groups.get(e.contactId) || { entries: [], amount: 0 };
      group.entries.push(e);
      group.amount += (e.durationSeconds / 3600) * (e.billableRate || 0);
      groups.set(e.contactId, group);
    });
    return groups;
  }, [eligibleEntries]);

  const handleCreateInvoice = (contactId: string) => {
    const group = eligibleByContact.get(contactId);
    if (!group || group.entries.length === 0) return;
    const entryRefs: EntryRef[] = group.entries.map(toEntryRef);
    writeInvoiceDraftHandoff({ contactId, entryRefs });
    router.push(`/accounting/invoices/create?contactId=${contactId}`);
  };

  const handleAddEntryToInvoice = (entry: any) => {
    if (!entry.contactId || !isEligibleForBilling(entry)) return;
    writeInvoiceDraftHandoff({
      contactId: entry.contactId,
      entryRefs: [toEntryRef(entry)],
    });
    router.push(`/accounting/invoices/create?contactId=${entry.contactId}`);
  };

  const workersForSelection = useMemo(() => {
    const adminContact = findSelfContact(contacts, user);

    const adminWorker: Worker = adminContact
      ? { ...adminContact, name: `${adminContact.name} (Admin)` }
      : ({
          id: user?.uid || '',
          name: `${adminName} (Admin)`,
          email: user?.email || '',
          workerType: 'employee',
          payType: 'salary',
          payRate: 0,
          userId: user?.uid || '',
          folderId: 'all',
        } as Worker);

    const seen = new Set([adminWorker.id]);
    const filteredWorkers = workers.filter(w => {
      if (seen.has(w.id)) return false;
      seen.add(w.id);
      return true;
    });
    return [adminWorker, ...filteredWorkers];
  }, [workers, contacts, user, adminName]);

  const selectedWorkerDocFolderId = workersForSelection.find(w => w.id === selectedWorkerId)?.documentFolderId;

  return (
    <>
      <div className="mx-auto w-full max-w-6xl space-y-6 px-4 py-6 sm:px-8 sm:py-8">
        <ReportsPageHeader pageTitle="Employee Time Logs" hubPath="/hr-manager" hubLabel="HR Hub" />

        <header className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-2 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
              <OgeemoIcon name="employee-time-log-report" className="h-10 w-10" framed={false} />
            </div>
            <div className="space-y-0.5">
              <h1 className="text-2xl sm:text-3xl font-bold font-headline tracking-tight text-slate-900 dark:text-slate-100 leading-tight">
                Employee Time Logs
              </h1>
              <p className="text-sm sm:text-base text-slate-500 dark:text-slate-400">
                Review and manage work sessions by team member and client.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Button
              variant="outline"
              onClick={() => setIsWorkerFormOpen(true)}
              className="h-10 rounded-xl border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <UserPlus className="mr-2 h-4 w-4" />
              Add employee
            </Button>
            <Button
              onClick={() => setIsLogTimeDialogOpen(true)}
              className="h-10 rounded-xl bg-[#0c6b53] hover:bg-[#095542] text-white px-4 font-medium shadow-xs"
            >
              <Plus className="mr-2 h-4 w-4" />
              Log time
            </Button>
          </div>
        </header>

        {/* Summary Metrics Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Actual worked</p>
            <p className="mt-1 text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
              {formatTime(actualDurationSeconds)}
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Scheduled</p>
            <p className="mt-1 text-2xl font-bold tabular-nums text-slate-500 dark:text-slate-400">
              {formatTime(scheduledDurationSeconds)}
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Billable hours</p>
            <p className="mt-1 text-2xl font-bold tabular-nums text-[#0c6b53] dark:text-emerald-400">
              {formatTime(billableDurationSeconds)}
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Billable total</p>
            <p className="mt-1 text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
              {formatCurrency(totalBillableAmount)}
            </p>
          </div>
        </div>

        {/* Main Filter + Table Card */}
        <section className="rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.03)] overflow-hidden">
          <div className="p-4 sm:p-5 border-b border-slate-200/80 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/60">
            <div className="flex flex-wrap items-end gap-4">
              <div className="space-y-1.5">
                <Label className="text-xs font-medium text-slate-600 dark:text-slate-300">Employee</Label>
                <div className="flex items-center gap-2">
                  <WorkerSelector
                    workers={workersForSelection}
                    selectedWorkerId={selectedWorkerId}
                    onSelect={setSelectedWorkerId}
                    isLoading={isLoading}
                  />
                  {selectedWorkerDocFolderId && (
                    <Button
                      variant="outline"
                      size="sm"
                      asChild
                      className="h-10 rounded-xl border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900"
                    >
                      <Link href={`/document-manager?highlight=${selectedWorkerDocFolderId}`}>
                        <Files className="mr-1.5 h-4 w-4" />
                        Documents
                      </Link>
                    </Button>
                  )}
                </div>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-medium text-slate-600 dark:text-slate-300">Start date</Label>
                <Popover open={isStartFilterOpen} onOpenChange={setIsStartFilterOpen}>
                  <PopoverTrigger asChild>
                    <Button
                      variant="outline"
                      className={cn(
                        'h-10 w-44 justify-start text-left font-normal rounded-xl border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 text-sm',
                        !startDate && 'text-slate-500 dark:text-slate-400'
                      )}
                    >
                      <CalendarIcon className="mr-2 h-4 w-4 opacity-50 shrink-0" />
                      <span className="truncate">{startDate ? format(startDate, 'PP') : 'Any start'}</span>
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-auto p-0" align="start">
                    <CustomCalendar
                      mode="single"
                      selected={startDate}
                      onSelect={d => {
                        if (d) {
                          setStartDate(d);
                          setIsStartFilterOpen(false);
                        }
                      }}
                      initialFocus
                    />
                  </PopoverContent>
                </Popover>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-medium text-slate-600 dark:text-slate-300">End date</Label>
                <Popover open={isEndFilterOpen} onOpenChange={setIsEndFilterOpen}>
                  <PopoverTrigger asChild>
                    <Button
                      variant="outline"
                      className={cn(
                        'h-10 w-44 justify-start text-left font-normal rounded-xl border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 text-sm',
                        !endDate && 'text-slate-500 dark:text-slate-400'
                      )}
                    >
                      <CalendarIcon className="mr-2 h-4 w-4 opacity-50 shrink-0" />
                      <span className="truncate">{endDate ? format(endDate, 'PP') : 'Any end'}</span>
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-auto p-0" align="start">
                    <CustomCalendar
                      mode="single"
                      selected={endDate}
                      onSelect={d => {
                        if (d) {
                          setEndDate(d);
                          setIsEndFilterOpen(false);
                        }
                      }}
                      initialFocus
                      disabled={date => (startDate ? date < startDate : false)}
                    />
                  </PopoverContent>
                </Popover>
              </div>

              {(selectedWorkerId || startDate || endDate) && (
                <Button
                  variant="ghost"
                  className="h-10 rounded-xl text-slate-600 dark:text-slate-300"
                  onClick={() => {
                    setSelectedWorkerId(null);
                    setStartDate(undefined);
                    setEndDate(undefined);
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
                  <TableHead className="p-0">
                    <Button
                      variant="ghost"
                      onClick={() => requestSort('isBillable')}
                      className="h-10 w-full justify-start px-4 text-xs font-semibold text-[#23433a] dark:text-emerald-200 hover:bg-emerald-100/50 dark:hover:bg-emerald-900/30 rounded-none"
                    >
                      Billing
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
                  <TableHead className="text-xs font-semibold text-[#23433a] dark:text-emerald-200">Notes</TableHead>
                  <TableHead className="text-right text-xs font-semibold text-[#23433a] dark:text-emerald-200">Duration</TableHead>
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
                ) : allMergedEntries.length > 0 ? (
                  allMergedEntries.map(entry => (
                    <TableRow
                      key={entry.id}
                      className="hover:bg-emerald-50/35 dark:hover:bg-emerald-950/20 border-b border-slate-100 dark:border-slate-800/80"
                    >
                      <TableCell className="font-medium text-slate-900 dark:text-slate-100">
                        <button
                          type="button"
                          onClick={() => setSelectedWorkerId(entry.workerId)}
                          title={`Show only ${entry.workerName}'s entries`}
                          className="max-w-full truncate cursor-pointer text-left underline decoration-dotted decoration-slate-300 dark:decoration-slate-600 underline-offset-4 hover:text-[#0c6b53] dark:hover:text-emerald-400"
                        >
                          {entry.workerName}
                        </button>
                      </TableCell>
                      <TableCell className="text-slate-700 dark:text-slate-300">{entry.contactName}</TableCell>
                      <TableCell className="tabular-nums text-slate-600 dark:text-slate-400 whitespace-nowrap">
                        {format(entry.startTime, 'yyyy-MM-dd')}
                      </TableCell>
                      <TableCell className="whitespace-nowrap">
                        {entry.scheduledOnly ? (
                          <span className="inline-flex items-center rounded-md bg-amber-50 dark:bg-amber-950/50 px-2 py-0.5 text-xs font-medium text-amber-700 dark:text-amber-300">
                            Scheduled – not yet worked
                          </span>
                        ) : entry.billedInvoiceId ? (
                          <span className="inline-flex items-center rounded-md bg-sky-50 dark:bg-sky-950/50 px-2 py-0.5 text-xs font-medium text-sky-700 dark:text-sky-300">
                            Invoiced
                          </span>
                        ) : entry.isBillable ? (
                          <span className="inline-flex items-center rounded-md bg-[#e6f4ee] dark:bg-emerald-950/60 px-2 py-0.5 text-xs font-medium text-[#0c6b53] dark:text-emerald-300 tabular-nums">
                            Billable ({formatCurrency(entry.billableRate)}/hr)
                          </span>
                        ) : (
                          <span className="inline-flex items-center rounded-md bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-xs font-medium text-slate-500 dark:text-slate-400">
                            Non-billable
                          </span>
                        )}
                      </TableCell>
                      <TableCell className="max-w-xs truncate text-slate-600 dark:text-slate-400">
                        {entry.notes}
                      </TableCell>
                      <TableCell className="text-right font-medium tabular-nums text-slate-900 dark:text-slate-100 whitespace-nowrap">
                        {formatTime(entry.durationSeconds)}
                      </TableCell>
                      <TableCell>
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="icon" className="h-8 w-8 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-slate-100">
                              <MoreVertical className="h-4 w-4" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end" className="rounded-xl">
                            <DropdownMenuItem
                              onSelect={() => handleAddEntryToInvoice(entry)}
                              disabled={!entry.contactId || !isEligibleForBilling(entry)}
                            >
                              <FileDigit className="mr-2 h-4 w-4" /> Add to invoice
                            </DropdownMenuItem>
                            <DropdownMenuItem onSelect={() => handleScheduleEvent(entry)}>
                              <Clock className="mr-2 h-4 w-4" /> Schedule an event
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              onSelect={() => router.push(`/document-manager?highlight=${entry.documentFolderId}`)}
                              disabled={!entry.documentFolderId}
                            >
                              <Files className="mr-2 h-4 w-4" /> View employee documents
                            </DropdownMenuItem>
                            <DropdownMenuSeparator />
                            {entry.source === 'log' ? (
                              <>
                                <DropdownMenuItem onSelect={() => handleOpenLogTimeDialog(entry)}>
                                  <Pencil className="mr-2 h-4 w-4" /> Edit details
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
                                <Edit className="mr-2 h-4 w-4" /> Edit activity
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
                      No time entries found for the current filters.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
              {allMergedEntries.length > 0 && (
                <TableFooter className="bg-slate-50/80 dark:bg-slate-900/80 border-t border-slate-200/80 dark:border-slate-800">
                  <TableRow>
                    <TableCell colSpan={5} className="text-right text-sm font-medium text-slate-700 dark:text-slate-300">
                      Total hours (actual worked)
                    </TableCell>
                    <TableCell className="text-right text-sm font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                      {formatTime(actualDurationSeconds)}
                    </TableCell>
                    <TableCell />
                  </TableRow>
                  <TableRow>
                    <TableCell colSpan={5} className="text-right text-xs text-slate-500 dark:text-slate-400">
                      Scheduled (not yet worked)
                    </TableCell>
                    <TableCell className="text-right text-xs tabular-nums text-slate-500 dark:text-slate-400">
                      {formatTime(scheduledDurationSeconds)}
                    </TableCell>
                    <TableCell />
                  </TableRow>
                  <TableRow>
                    <TableCell colSpan={5} className="text-right text-sm font-medium text-slate-700 dark:text-slate-300">
                      Billable hours
                    </TableCell>
                    <TableCell className="text-right text-sm font-semibold tabular-nums text-[#0c6b53] dark:text-emerald-400">
                      {formatTime(billableDurationSeconds)}
                    </TableCell>
                    <TableCell />
                  </TableRow>
                  <TableRow className="bg-[#eef5f2]/75 dark:bg-emerald-950/30">
                    <TableCell colSpan={5} className="text-right text-sm font-semibold text-[#23433a] dark:text-emerald-200">
                      Total billable amount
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

          {eligibleEntries.length > 0 && (
            <div className="flex justify-end border-t border-slate-200/80 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/60 px-5 py-4">
              {eligibleByContact.size === 1 ? (
                <Button
                  onClick={() => handleCreateInvoice([...eligibleByContact.keys()][0])}
                  className="h-10 rounded-xl bg-[#0c6b53] hover:bg-[#095542] text-white px-4 font-medium"
                >
                  <FileDigit className="mr-2 h-4 w-4" />
                  Create invoice ({eligibleEntries.length} billable {eligibleEntries.length === 1 ? 'entry' : 'entries'})
                </Button>
              ) : (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button className="h-10 rounded-xl bg-[#0c6b53] hover:bg-[#095542] text-white px-4 font-medium">
                      <FileDigit className="mr-2 h-4 w-4" />
                      Create invoice
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-72 rounded-xl">
                    {[...eligibleByContact.entries()].map(([contactId, group]) => (
                      <DropdownMenuItem key={contactId} onSelect={() => handleCreateInvoice(contactId)}>
                        <div className="flex flex-col">
                          <span className="font-medium">
                            {contacts.find(c => c.id === contactId)?.name || 'Unknown client'}
                          </span>
                          <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                            {group.entries.length} billable {group.entries.length === 1 ? 'entry' : 'entries'} ·{' '}
                            {formatCurrency(group.amount)}
                          </span>
                        </div>
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuContent>
                </DropdownMenu>
              )}
            </div>
          )}
        </section>
      </div>

      <NewWorkerDialog
        isOpen={isWorkerFormOpen}
        onOpenChange={setIsWorkerFormOpen}
        onSaved={handleWorkerSaved}
      />
      <LogTimeDialog
        isOpen={isLogTimeDialogOpen}
        onOpenChange={isOpen => {
          setIsLogTimeDialogOpen(isOpen);
          if (!isOpen) {
            setEntryToEdit(null);
            setPreselectedWorkerId(null);
          }
        }}
        workers={workersForSelection}
        onTimeLogged={loadData}
        entryToEdit={entryToEdit}
        preselectedWorkerId={preselectedWorkerId}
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

export default function WorkerTimeLogReportPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[60vh] w-full items-center justify-center">
          <LoaderCircle className="h-8 w-8 animate-spin text-[#0c6b53] dark:text-emerald-400" />
        </div>
      }
    >
      <WorkerTimeLogReportContent />
    </Suspense>
  );
}
