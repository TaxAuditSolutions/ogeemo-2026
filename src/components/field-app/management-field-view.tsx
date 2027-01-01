'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { format, isSameDay, startOfMonth, subDays } from 'date-fns';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  CalendarDays,
  Check,
  CheckCircle2,
  ClipboardList,
  Clock,
  Download,
  LoaderCircle,
  Lock,
  MapPin,
  NotebookPen,
  Pencil,
  Plus,
  Printer,
  RefreshCw,
  Search,
  Settings,
  Smartphone,
  Users,
  Wrench,
} from 'lucide-react';
import { useAuth } from '@/context/auth-context';
import { useToast } from '@/hooks/use-toast';
import { Logo } from '@/components/logo';
import { OgeemoIcon, OgeemoInfoIcon } from '@/components/icons/ogeemo-icons';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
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
import { getUsers, type UserProfile } from '@/core/user-profile-service';
import {
  createDirectWorkOrder,
  getAllOrgJobVisits,
  getWorkOrders,
  type JobVisit,
  type WorkOrder,
} from '@/core/accounting-service';
import { getWorkers, type Worker } from '@/services/payroll-service';
import { getContacts, type Contact } from '@/services/contact-service';
import {
  getTimeLogs,
  updateTimeLog,
  type TimeLog,
} from '@/services/timelog-service';
import { FieldAppView } from './field-app-view';

export interface ManagementFieldViewProps {
  onSwitchToEmployee: () => void;
}

type DateRangeFilter = 'today' | '7d' | '14d' | 'month' | 'all';

interface CrewAssigneeOption {
  key: string;
  label: string;
  subtitle?: string;
  ids: string[];
}

function formatContactAddress(contact?: Contact | null): string {
  if (!contact) return '';
  const parts = [contact.streetAddress, contact.city, contact.provinceState].filter(
    (p): p is string => Boolean(p && p.trim()),
  );
  if (parts.length > 0) return parts.join(', ');
  if (contact.homeAddress) {
    const homeParts = [
      contact.homeAddress.street,
      contact.homeAddress.city,
      contact.homeAddress.provinceState,
    ].filter((p): p is string => Boolean(p && p.trim()));
    return homeParts.join(', ');
  }
  return '';
}

function formatHoursDecimal(seconds: number): string {
  return (Math.max(0, seconds) / 3600).toFixed(2);
}

function formatHoursMinutes(seconds: number): string {
  const totalMins = Math.max(0, Math.round(seconds / 60));
  const hrs = Math.floor(totalMins / 60);
  const mins = totalMins % 60;
  if (hrs === 0) return `${mins}m`;
  if (mins === 0) return `${hrs}h`;
  return `${hrs}h ${mins}m`;
}

function toTimeInputValue(date: Date): string {
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
}

function combineDateStringAndTime(dateStr: string, timeStr: string): Date {
  const [year, month, day] = dateStr.split('-').map(Number);
  const [hours, minutes] = timeStr.split(':').map(Number);
  return new Date(year, (month || 1) - 1, day || 1, hours || 0, minutes || 0, 0, 0);
}

function csvCell(value: unknown): string {
  const str = String(value ?? '');
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function ManagementFieldView({ onSwitchToEmployee }: ManagementFieldViewProps) {
  const { user } = useAuth();
  const { toast } = useToast();
  const router = useRouter();

  const [activeTab, setActiveTab] = useState<'timesheets' | 'assign' | 'work-orders'>('timesheets');
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const [timeLogs, setTimeLogs] = useState<TimeLog[]>([]);
  const [workers, setWorkers] = useState<Worker[]>([]);
  const [orgUsers, setOrgUsers] = useState<UserProfile[]>([]);
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [workOrders, setWorkOrders] = useState<WorkOrder[]>([]);
  const [jobVisits, setJobVisits] = useState<JobVisit[]>([]);

  // Timesheet filters
  const [dateRange, setDateRange] = useState<DateRangeFilter>('14d');
  const [employeeFilter, setEmployeeFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Edit Timesheet dialog
  const [editingLog, setEditingLog] = useState<TimeLog | null>(null);
  const [editStartTime, setEditStartTime] = useState('08:00');
  const [editEndTime, setEditEndTime] = useState('16:00');
  const [editBreakMinutes, setEditBreakMinutes] = useState('0');
  const [editNotes, setEditNotes] = useState('');
  const [editStatus, setEditStatus] = useState<TimeLog['status']>('unprocessed');
  const [isSavingEdit, setIsSavingEdit] = useState(false);
  const [approvingLogId, setApprovingLogId] = useState<string | null>(null);

  // Assign Sites & Tasks form
  const [assignEmployeeKey, setAssignEmployeeKey] = useState('');
  const [assignContactId, setAssignContactId] = useState('');
  const [assignLocationAddress, setAssignLocationAddress] = useState('');
  const [assignTaskTitle, setAssignTaskTitle] = useState('');
  const [assignDate, setAssignDate] = useState(() => format(new Date(), 'yyyy-MM-dd'));
  const [assignStartTime, setAssignStartTime] = useState('07:30');
  const [assignEndTime, setAssignEndTime] = useState('09:00');
  const [assignNotes, setAssignNotes] = useState('');
  const [isAssigning, setIsAssigning] = useState(false);

  const loadData = useCallback(async (silent = false) => {
    if (!user) return;
    if (silent) setIsRefreshing(true);
    else setIsLoading(true);
    try {
      const [logsRes, workersRes, usersRes, contactsRes, woRes, visitsRes] = await Promise.all([
        getTimeLogs().catch(() => [] as TimeLog[]),
        getWorkers().catch(() => [] as Worker[]),
        getUsers().catch(() => [] as UserProfile[]),
        getContacts().catch(() => [] as Contact[]),
        getWorkOrders().catch(() => [] as WorkOrder[]),
        getAllOrgJobVisits().catch(() => [] as JobVisit[]),
      ]);
      setTimeLogs(logsRes);
      setWorkers(workersRes);
      setOrgUsers(usersRes);
      setContacts(contactsRes);
      setWorkOrders(woRes);
      setJobVisits(visitsRes);
    } catch (error) {
      console.error('ManagementFieldView load error:', error);
      toast({
        variant: 'destructive',
        title: 'Could not load Field App management data',
        description: 'Please refresh and try again.',
      });
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, [toast, user]);

  useEffect(() => {
    void loadData(false);
  }, [loadData]);

  // Unified employee list combining Payroll Workers + Org Users (deduped by email/id)
  const crewOptions = useMemo<CrewAssigneeOption[]>(() => {
    const byEmail = new Map<string, CrewAssigneeOption>();
    const standalone: CrewAssigneeOption[] = [];

    for (const w of workers) {
      const emailKey = w.email?.trim().toLowerCase();
      const ids = [w.id, w.employeeNumber].filter((v): v is string => Boolean(v));
      const option: CrewAssigneeOption = {
        key: w.id,
        label: w.name || w.email || 'Unnamed Worker',
        subtitle: w.jobRole || w.email || undefined,
        ids,
      };
      if (emailKey) {
        byEmail.set(emailKey, option);
      } else {
        standalone.push(option);
      }
    }

    for (const u of orgUsers) {
      if (u.accessLevel === 'none') continue;
      const emailKey = u.email?.trim().toLowerCase();
      const existing = emailKey ? byEmail.get(emailKey) : undefined;
      if (existing) {
        existing.ids = Array.from(new Set([...existing.ids, u.id, ...(u.employeeNumber ? [u.employeeNumber] : [])]));
      } else {
        const option: CrewAssigneeOption = {
          key: u.id,
          label: u.displayName || u.email || 'Team Member',
          subtitle: u.email || undefined,
          ids: [u.id, ...(u.employeeNumber ? [u.employeeNumber] : [])],
        };
        if (emailKey) byEmail.set(emailKey, option);
        else standalone.push(option);
      }
    }

    return [...byEmail.values(), ...standalone].sort((a, b) => a.label.localeCompare(b.label));
  }, [orgUsers, workers]);

  const contactsMap = useMemo(() => {
    const map: Record<string, Contact> = {};
    contacts.forEach((c) => {
      map[c.id] = c;
    });
    return map;
  }, [contacts]);

  // Client contacts suitable for site assignment (exclude pure worker contacts if possible, else show all)
  const assignableContacts = useMemo(() => {
    const workerIds = new Set(workers.map((w) => w.id));
    const clients = contacts.filter((c) => !workerIds.has(c.id));
    const list = clients.length > 0 ? clients : contacts;
    return [...list].sort((a, b) =>
      (a.businessName || a.name || '').localeCompare(b.businessName || b.name || ''),
    );
  }, [contacts, workers]);

  // Employee names appearing in time logs for the filter dropdown
  const employeeFilterOptions = useMemo(() => {
    const names = new Set<string>();
    timeLogs.forEach((l) => {
      if (l.workerName) names.add(l.workerName);
    });
    crewOptions.forEach((c) => names.add(c.label));
    return Array.from(names).sort((a, b) => a.localeCompare(b));
  }, [crewOptions, timeLogs]);

  // Filtered time logs for Tab 1
  const filteredLogs = useMemo(() => {
    const now = new Date();
    const cutoff =
      dateRange === 'today'
        ? new Date(now.getFullYear(), now.getMonth(), now.getDate())
        : dateRange === '7d'
          ? subDays(now, 7)
          : dateRange === '14d'
            ? subDays(now, 14)
            : dateRange === 'month'
              ? startOfMonth(now)
              : null;

    const q = searchQuery.trim().toLowerCase();

    return timeLogs.filter((log) => {
      if (!log.startTime) return false;
      const startDate = new Date(log.startTime);
      if (cutoff && startDate < cutoff) return false;
      if (employeeFilter !== 'all' && (log.workerName || '').toLowerCase() !== employeeFilter.toLowerCase()) {
        return false;
      }
      if (q) {
        const hay = [
          log.workerName,
          log.location,
          log.subject,
          log.notes,
          ...(log.siteVisits?.map((v) => `${v.siteName} ${v.address || ''}`) ?? []),
          ...(log.reportedIssues?.map((i) => `${i.siteName} ${i.summary}`) ?? []),
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [dateRange, employeeFilter, searchQuery, timeLogs]);

  const kpiStats = useMemo(() => {
    const totalSeconds = filteredLogs.reduce((acc, log) => acc + (log.durationSeconds || 0), 0);
    const totalSites = filteredLogs.reduce(
      (acc, log) => acc + (log.siteVisits?.length || (log.location ? 1 : 0)),
      0,
    );
    const totalIssues = filteredLogs.reduce(
      (acc, log) => acc + (log.reportedIssues?.length || 0),
      0,
    );
    return {
      workdaysCount: filteredLogs.length,
      totalHours: formatHoursDecimal(totalSeconds),
      totalSites,
      totalIssues,
    };
  }, [filteredLogs]);

  // Scheduled Routes for selected assignDate (grouped by employee)
  const scheduledRoutesForDate = useMemo(() => {
    const selectedDay = combineDateStringAndTime(assignDate, '12:00');
    const woById = new Map<string, WorkOrder>();
    workOrders.forEach((wo) => woById.set(wo.id, wo));

    const resolveEmployeeName = (employeeIds?: string[], fallbackName?: string): string => {
      if (employeeIds && employeeIds.length > 0) {
        const match = crewOptions.find((opt) => opt.ids.some((id) => employeeIds.includes(id)));
        if (match) return match.label;
      }
      return fallbackName?.trim() || 'Unassigned';
    };

    interface RouteStop {
      id: string;
      workOrderId: string;
      workOrderNumber: string;
      siteName: string;
      address: string;
      assignedWork: string;
      scheduledStart: Date | null;
      scheduledEnd: Date | null;
      status: string;
      employeeName: string;
    }

    const stops: RouteStop[] = [];
    const coveredWoIds = new Set<string>();

    for (const visit of jobVisits) {
      if (visit.status === 'cancelled' || !visit.scheduledStart) continue;
      const start = new Date(visit.scheduledStart);
      if (!isSameDay(start, selectedDay)) continue;
      const wo = woById.get(visit.workOrderId);
      if (!wo || wo.status === 'cancelled' || wo.status === 'archived') continue;
      const contact = wo.contactId ? contactsMap[wo.contactId] : null;
      stops.push({
        id: `visit:${visit.id}`,
        workOrderId: wo.id,
        workOrderNumber: wo.workOrderNumber,
        siteName: wo.companyName || contact?.businessName || contact?.name || wo.title,
        address: wo.locationName?.trim() || formatContactAddress(contact) || 'No address',
        assignedWork: visit.title || wo.title,
        scheduledStart: start,
        scheduledEnd: visit.scheduledEnd ? new Date(visit.scheduledEnd) : null,
        status: visit.status,
        employeeName: resolveEmployeeName(
          visit.assignedEmployeeIds?.length ? visit.assignedEmployeeIds : wo.assignedEmployeeIds,
          wo.assignedWorkerName,
        ),
      });
      coveredWoIds.add(wo.id);
    }

    for (const wo of workOrders) {
      if (coveredWoIds.has(wo.id) || wo.status === 'cancelled' || wo.status === 'archived') continue;
      if (!wo.scheduledStart) continue;
      const start = new Date(wo.scheduledStart);
      if (!isSameDay(start, selectedDay)) continue;
      const contact = wo.contactId ? contactsMap[wo.contactId] : null;
      stops.push({
        id: `wo:${wo.id}`,
        workOrderId: wo.id,
        workOrderNumber: wo.workOrderNumber,
        siteName: wo.companyName || contact?.businessName || contact?.name || wo.title,
        address: wo.locationName?.trim() || formatContactAddress(contact) || 'No address',
        assignedWork: wo.title,
        scheduledStart: start,
        scheduledEnd: wo.scheduledEnd ? new Date(wo.scheduledEnd) : null,
        status: wo.status,
        employeeName: resolveEmployeeName(wo.assignedEmployeeIds, wo.assignedWorkerName),
      });
    }

    const grouped = new Map<string, RouteStop[]>();
    for (const stop of stops) {
      const list = grouped.get(stop.employeeName) || [];
      list.push(stop);
      grouped.set(stop.employeeName, list);
    }

    return Array.from(grouped.entries())
      .map(([employeeName, routeStops]) => ({
        employeeName,
        stops: routeStops.sort(
          (a, b) =>
            (a.scheduledStart?.getTime() ?? Number.MAX_SAFE_INTEGER) -
            (b.scheduledStart?.getTime() ?? Number.MAX_SAFE_INTEGER),
        ),
      }))
      .sort((a, b) => a.employeeName.localeCompare(b.employeeName));
  }, [assignDate, contactsMap, crewOptions, jobVisits, workOrders]);

  const handleOpenEditLog = (log: TimeLog) => {
    setEditingLog(log);
    setEditStartTime(toTimeInputValue(new Date(log.startTime)));
    setEditEndTime(toTimeInputValue(new Date(log.endTime)));
    setEditBreakMinutes(String(log.breakMinutes ?? 0));
    setEditNotes(log.notes || '');
    setEditStatus(log.status || 'unprocessed');
  };

  const handleSaveEditLog = async () => {
    if (!editingLog) return;
    const baseDateStr = format(new Date(editingLog.startTime), 'yyyy-MM-dd');
    const nextStart = combineDateStringAndTime(baseDateStr, editStartTime);
    const nextEnd = combineDateStringAndTime(baseDateStr, editEndTime);
    const breakMins = Math.max(0, Math.round(Number(editBreakMinutes) || 0));
    const spanSeconds = Math.round((nextEnd.getTime() - nextStart.getTime()) / 1000);

    if (spanSeconds < 60) {
      toast({
        variant: 'destructive',
        title: 'Invalid time range',
        description: 'End time must be at least 1 minute after start time.',
      });
      return;
    }

    const durationSeconds = spanSeconds - breakMins * 60;
    if (durationSeconds < 60) {
      toast({
        variant: 'destructive',
        title: 'Break exceeds shift length',
        description: 'Net duration must be at least 1 minute after break deduction.',
      });
      return;
    }

    setIsSavingEdit(true);
    try {
      await updateTimeLog(editingLog.id, {
        startTime: nextStart,
        endTime: nextEnd,
        durationSeconds,
        breakMinutes: breakMins,
        notes: editNotes.trim(),
        status: editStatus,
      });
      setEditingLog(null);
      await loadData(true);
      toast({
        title: 'Timesheet updated',
        description: `${editingLog.workerName} updated to ${formatHoursMinutes(durationSeconds)}.`,
      });
    } catch (error: any) {
      toast({
        variant: 'destructive',
        title: 'Could not update timesheet',
        description: error?.message || 'Please check permissions and billing lock status.',
      });
    } finally {
      setIsSavingEdit(false);
    }
  };

  const handleApproveForPayroll = async (log: TimeLog) => {
    setApprovingLogId(log.id);
    try {
      await updateTimeLog(log.id, { status: 'ready-for-payroll' });
      await loadData(true);
      toast({
        title: 'Approved for payroll',
        description: `${log.workerName}'s ${format(new Date(log.startTime), 'MMM d')} timesheet is ready for payroll.`,
      });
    } catch (error: any) {
      toast({
        variant: 'destructive',
        title: 'Approval failed',
        description: error?.message || 'Could not update status.',
      });
    } finally {
      setApprovingLogId(null);
    }
  };

  const handleExportCsv = () => {
    if (filteredLogs.length === 0) {
      toast({ title: 'Nothing to export', description: 'No timesheet entries match your current filter.' });
      return;
    }
    const headers = [
      'Employee',
      'Date',
      'Start Time',
      'End Time',
      'Break (min)',
      'Net Hours',
      'Status',
      'Sites Visited',
      'Reported Issues',
      'Notes',
    ];
    const rows = filteredLogs.map((log) => [
      log.workerName,
      format(new Date(log.startTime), 'yyyy-MM-dd'),
      format(new Date(log.startTime), 'h:mm a'),
      format(new Date(log.endTime), 'h:mm a'),
      log.breakMinutes ?? 0,
      formatHoursDecimal(log.durationSeconds),
      log.status,
      log.siteVisits && log.siteVisits.length > 0
        ? log.siteVisits.map((v) => `${format(new Date(v.arrivedAt), 'h:mm a')} ${v.siteName}`).join(' | ')
        : log.location || '',
      log.reportedIssues && log.reportedIssues.length > 0
        ? log.reportedIssues.map((i) => `${i.siteName}: ${i.summary}`).join(' | ')
        : '',
      log.notes || '',
    ]);

    const csv = [headers.map(csvCell).join(','), ...rows.map((r) => r.map(csvCell).join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `ogeemo-field-timesheets-${format(new Date(), 'yyyy-MM-dd')}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleAssignContactChange = (contactId: string) => {
    setAssignContactId(contactId);
    const contact = contactsMap[contactId];
    if (contact) {
      setAssignLocationAddress(formatContactAddress(contact));
    }
  };

  const handleAssignSite = async (e: React.FormEvent) => {
    e.preventDefault();
    const selectedCrew = crewOptions.find((c) => c.key === assignEmployeeKey);
    const selectedContact = contactsMap[assignContactId];

    if (!selectedCrew) {
      toast({ variant: 'destructive', title: 'Select an employee', description: 'Choose who should receive this worksite.' });
      return;
    }
    if (!selectedContact) {
      toast({ variant: 'destructive', title: 'Select a client / worksite', description: 'Choose a client contact for this site.' });
      return;
    }
    if (!assignTaskTitle.trim()) {
      toast({ variant: 'destructive', title: 'Enter assigned work', description: 'Describe the task (e.g. Snow clearing, Site inspection).' });
      return;
    }

    const scheduledStart = combineDateStringAndTime(assignDate, assignStartTime);
    const scheduledEnd = combineDateStringAndTime(assignDate, assignEndTime);
    if (scheduledEnd <= scheduledStart) {
      toast({ variant: 'destructive', title: 'Invalid schedule window', description: 'End time must be after start time.' });
      return;
    }

    setIsAssigning(true);
    try {
      await createDirectWorkOrder({
        contactId: selectedContact.id,
        companyName: selectedContact.businessName || selectedContact.name,
        title: assignTaskTitle.trim(),
        locationName: assignLocationAddress.trim() || formatContactAddress(selectedContact),
        notes: assignNotes.trim(),
        accessNotes: assignNotes.trim() || undefined,
        scheduledStart,
        scheduledEnd,
        assignedEmployeeIds: selectedCrew.ids,
        assignedWorkerName: selectedCrew.label,
      });

      setAssignTaskTitle('');
      setAssignNotes('');
      await loadData(true);

      toast({
        title: 'Worksite assigned',
        description: `${selectedContact.businessName || selectedContact.name} (${assignTaskTitle.trim()}) assigned to ${selectedCrew.label} for ${format(scheduledStart, 'MMM d, h:mm a')}.`,
      });
    } catch (error: any) {
      toast({
        variant: 'destructive',
        title: 'Could not assign worksite',
        description: error?.message || 'Check for scheduling conflicts or missing fields.',
      });
    } finally {
      setIsAssigning(false);
    }
  };

  if (isLoading) {
    return (
      <div className="flex min-h-screen w-full items-center justify-center bg-[#f4f8f6] dark:bg-slate-950">
        <LoaderCircle className="h-9 w-9 animate-spin text-[#0c6b53]" />
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-[#f4f8f6] dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Top Workspace Header */}
      <header className="sticky top-0 z-20 border-b border-slate-200/80 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur-xs print:hidden">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <Logo />
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onSwitchToEmployee}
              className="border-[#0c6b53]/40 text-[#0c6b53] hover:bg-[#eef5f2] dark:border-emerald-700 dark:text-emerald-300 dark:hover:bg-emerald-950/50"
            >
              <Smartphone className="mr-1.5 h-4 w-4" />
              Employee View
            </Button>
            <Button variant="outline" size="sm" onClick={() => router.push('/settings')}>
              <Settings className="mr-1.5 h-4 w-4" />
              Team Settings
            </Button>
            <Button variant="outline" size="sm" onClick={() => router.push('/field-operations')}>
              <OgeemoIcon name="field-app" className="mr-1.5 h-4 w-4" />
              Field Ops Hub
            </Button>
            <Button variant="ghost" size="sm" onClick={() => router.push('/action-manager')}>
              <OgeemoIcon name="my-menu" className="mr-1.5 h-4 w-4" />
              Hub
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 space-y-6 px-4 py-6 sm:px-6">
        {/* Page Heading + Info Icon */}
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-2 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
              <OgeemoIcon name="field-app" className="h-8 w-8" framed={false} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100 leading-tight">
                  Field App — Management
                </h1>
                <Popover>
                  <PopoverTrigger asChild>
                    <button
                      type="button"
                      aria-label="About Field App Management View"
                      title="About Management View & Employee View"
                      className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition-transform hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0c6b53]/50"
                    >
                      <OgeemoInfoIcon className="h-5 w-5" />
                    </button>
                  </PopoverTrigger>
                  <PopoverContent
                    align="start"
                    className="w-96 max-w-[calc(100vw-2rem)] rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-lg space-y-3 text-sm"
                  >
                    <div className="flex items-center gap-2 border-b border-slate-100 dark:border-slate-800 pb-2.5">
                      <OgeemoInfoIcon className="h-5 w-5 shrink-0" />
                      <h2 className="font-semibold text-slate-900 dark:text-slate-100">
                        Field App — Management View
                      </h2>
                    </div>
                    <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                      Review employee workday timesheets, assign daily worksites &amp; tasks to crew members, and manage detailed work orders.
                    </p>
                    <ol className="list-decimal space-y-1.5 pl-4 text-slate-600 dark:text-slate-300 leading-relaxed">
                      <li><strong>Crew &amp; Timesheets:</strong> Review every employee&apos;s submitted workday, site-visit timeline, notes, and reported issues. Edit times, export CSV, or approve for payroll.</li>
                      <li><strong>Assign Sites &amp; Tasks:</strong> Schedule worksites and tasks for any crew member—they immediately appear in their <em>Employee View (&quot;My Workday&quot;)</em>.</li>
                      <li><strong>Work Orders &amp; Shift Timer:</strong> Use the full work-order queue, materials entry, and articulated shift timer when needed.</li>
                      <li><strong>Configure Views:</strong> Set each team member&apos;s default view (<em>Management View</em> vs. <em>Employee View</em>) in <strong>Settings &gt; Team &amp; Authority</strong>.</li>
                    </ol>
                  </PopoverContent>
                </Popover>
              </div>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                Review crew workday timesheets, assign daily worksites &amp; tasks, and track active field work orders.
              </p>
            </div>
          </div>

          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={isRefreshing}
            onClick={() => void loadData(true)}
            className="print:hidden bg-white dark:bg-slate-900"
          >
            <RefreshCw className={cn('mr-1.5 h-3.5 w-3.5', isRefreshing && 'animate-spin')} />
            Refresh
          </Button>
        </div>

        {/* 3 Focused Management Tabs */}
        <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as typeof activeTab)} className="space-y-5">
          <TabsList className="grid w-full max-w-2xl grid-cols-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 p-1 h-auto print:hidden">
            <TabsTrigger
              value="timesheets"
              className="rounded-lg py-2.5 text-xs sm:text-sm font-semibold data-[state=active]:bg-[#0c6b53] data-[state=active]:text-white"
            >
              <ClipboardList className="mr-1.5 h-4 w-4 hidden sm:inline" />
              Crew &amp; Timesheets
            </TabsTrigger>
            <TabsTrigger
              value="assign"
              className="rounded-lg py-2.5 text-xs sm:text-sm font-semibold data-[state=active]:bg-[#0c6b53] data-[state=active]:text-white"
            >
              <CalendarDays className="mr-1.5 h-4 w-4 hidden sm:inline" />
              Assign Sites &amp; Tasks
            </TabsTrigger>
            <TabsTrigger
              value="work-orders"
              className="rounded-lg py-2.5 text-xs sm:text-sm font-semibold data-[state=active]:bg-[#0c6b53] data-[state=active]:text-white"
            >
              <Wrench className="mr-1.5 h-4 w-4 hidden sm:inline" />
              Work Orders &amp; Timer
            </TabsTrigger>
          </TabsList>

          {/* TAB 1: CREW & TIMESHEETS */}
          <TabsContent value="timesheets" className="space-y-5 mt-0">
            {/* KPI Summary Row */}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <Card className="border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs">
                <CardContent className="p-4">
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Workdays Logged</p>
                  <p className="mt-1 text-2xl font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                    {kpiStats.workdaysCount}
                  </p>
                </CardContent>
              </Card>
              <Card className="border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs">
                <CardContent className="p-4">
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Total Hours</p>
                  <p className="mt-1 text-2xl font-bold text-[#0c6b53] dark:text-emerald-400 tabular-nums">
                    {kpiStats.totalHours}h
                  </p>
                </CardContent>
              </Card>
              <Card className="border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs">
                <CardContent className="p-4">
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Sites Visited</p>
                  <p className="mt-1 text-2xl font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                    {kpiStats.totalSites}
                  </p>
                </CardContent>
              </Card>
              <Card
                className={cn(
                  'border shadow-xs',
                  kpiStats.totalIssues > 0
                    ? 'border-amber-200 bg-amber-50/60 dark:border-amber-800 dark:bg-amber-950/30'
                    : 'border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900',
                )}
              >
                <CardContent className="p-4">
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Reported Issues</p>
                  <p
                    className={cn(
                      'mt-1 text-2xl font-bold tabular-nums',
                      kpiStats.totalIssues > 0
                        ? 'text-amber-700 dark:text-amber-400'
                        : 'text-slate-900 dark:text-slate-100',
                    )}
                  >
                    {kpiStats.totalIssues}
                  </p>
                </CardContent>
              </Card>
            </div>

            {/* Filter & Export Toolbar */}
            <Card className="border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs print:hidden">
              <CardContent className="p-4 flex flex-wrap items-center gap-3">
                <div className="relative flex-1 min-w-[200px]">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <Input
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search employee, site, notes, or issues…"
                    className="pl-9 h-9"
                  />
                </div>

                <Select value={dateRange} onValueChange={(v) => setDateRange(v as DateRangeFilter)}>
                  <SelectTrigger className="w-[155px] h-9">
                    <SelectValue placeholder="Date range" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="today">Today</SelectItem>
                    <SelectItem value="7d">Last 7 days</SelectItem>
                    <SelectItem value="14d">Last 14 days</SelectItem>
                    <SelectItem value="month">This month</SelectItem>
                    <SelectItem value="all">All dates</SelectItem>
                  </SelectContent>
                </Select>

                <Select value={employeeFilter} onValueChange={setEmployeeFilter}>
                  <SelectTrigger className="w-[180px] h-9">
                    <SelectValue placeholder="All employees" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All employees</SelectItem>
                    {employeeFilterOptions.map((name) => (
                      <SelectItem key={name} value={name}>
                        {name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                <div className="flex items-center gap-2 ml-auto">
                  <Button type="button" variant="outline" size="sm" onClick={handleExportCsv}>
                    <Download className="mr-1.5 h-3.5 w-3.5" />
                    Export CSV
                  </Button>
                  <Button type="button" variant="outline" size="sm" onClick={() => window.print()}>
                    <Printer className="mr-1.5 h-3.5 w-3.5" />
                    Print
                  </Button>
                </div>
              </CardContent>
            </Card>

            {/* Timesheet Entries List */}
            {filteredLogs.length === 0 ? (
              <Card className="border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900">
                <CardContent className="py-12 text-center space-y-2">
                  <Clock className="mx-auto h-9 w-9 text-slate-300 dark:text-slate-600" />
                  <p className="font-semibold text-slate-700 dark:text-slate-200">
                    No crew timesheets found for this filter
                  </p>
                  <p className="text-sm text-slate-500 dark:text-slate-400">
                    When employees submit their workday in Employee View or clock out of a shift, their timesheets appear here automatically.
                  </p>
                </CardContent>
              </Card>
            ) : (
              <div className="space-y-3">
                {filteredLogs.map((log) => {
                  const isBilled = Boolean(log.billedInvoiceId);
                  const hasIssues = Boolean(log.reportedIssues && log.reportedIssues.length > 0);
                  const statusTone =
                    log.status === 'ready-for-payroll'
                      ? 'bg-emerald-50 text-[#0c6b53] border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800'
                      : log.status === 'processed'
                        ? 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700'
                        : 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800';

                  return (
                    <Card
                      key={log.id}
                      className="border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs overflow-hidden"
                    >
                      <CardContent className="p-4 sm:p-5 space-y-3.5">
                        {/* Header row */}
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-base font-bold text-slate-900 dark:text-slate-100">
                                {log.workerName || 'Employee'}
                              </span>
                              <span className="text-sm text-slate-500 dark:text-slate-400">
                                {format(new Date(log.startTime), 'EEE, MMM d, yyyy')}
                              </span>
                              <Badge variant="outline" className={cn('text-[11px] font-semibold', statusTone)}>
                                {log.status === 'ready-for-payroll'
                                  ? 'Ready for Payroll'
                                  : log.status === 'processed'
                                    ? 'Processed'
                                    : 'Pending Review'}
                              </Badge>
                              {log.workdaySource === 'employee-workday' && (
                                <Badge variant="secondary" className="text-[11px]">
                                  My Workday
                                </Badge>
                              )}
                              {isBilled && (
                                <Badge variant="outline" className="text-[11px] gap-1 text-slate-600">
                                  <Lock className="h-3 w-3" /> Invoiced
                                </Badge>
                              )}
                            </div>

                            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-slate-600 dark:text-slate-300 tabular-nums">
                              <span className="font-medium">
                                {format(new Date(log.startTime), 'h:mm a')} – {format(new Date(log.endTime), 'h:mm a')}
                              </span>
                              {Boolean(log.breakMinutes) && (
                                <span className="text-xs text-slate-500">Break: {log.breakMinutes}m</span>
                              )}
                              <span className="font-bold text-[#0c6b53] dark:text-emerald-400">
                                {formatHoursMinutes(log.durationSeconds)} ({formatHoursDecimal(log.durationSeconds)} hrs)
                              </span>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-2 print:hidden">
                            {log.status === 'unprocessed' && (
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                disabled={approvingLogId === log.id}
                                onClick={() => void handleApproveForPayroll(log)}
                                className="h-8 border-[#0c6b53]/40 text-[#0c6b53] hover:bg-[#eef5f2] dark:border-emerald-700 dark:text-emerald-300"
                              >
                                {approvingLogId === log.id ? (
                                  <LoaderCircle className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                                ) : (
                                  <Check className="mr-1.5 h-3.5 w-3.5" />
                                )}
                                Approve for Payroll
                              </Button>
                            )}
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              disabled={isBilled}
                              title={isBilled ? 'Locked because this entry is already on an invoice' : 'Edit timesheet entry'}
                              onClick={() => handleOpenEditLog(log)}
                              className="h-8"
                            >
                              <Pencil className="mr-1.5 h-3.5 w-3.5" />
                              Edit
                            </Button>
                          </div>
                        </div>

                        {/* Site Visits Timeline */}
                        {log.siteVisits && log.siteVisits.length > 0 ? (
                          <div className="rounded-lg border border-slate-100 dark:border-slate-800 bg-[#f8fbfa] dark:bg-slate-950/50 px-3.5 py-2.5">
                            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 mb-1.5">
                              Site visits ({log.siteVisits.length})
                            </p>
                            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sm">
                              {log.siteVisits.map((visit) => (
                                <span key={visit.id} className="inline-flex items-baseline gap-1.5">
                                  <span className="font-bold text-[#0c6b53] dark:text-emerald-400 tabular-nums text-xs">
                                    {format(new Date(visit.arrivedAt), 'h:mm a')}
                                  </span>
                                  <span className="font-medium text-slate-800 dark:text-slate-200">
                                    {visit.siteName}
                                  </span>
                                </span>
                              ))}
                            </div>
                          </div>
                        ) : log.location ? (
                          <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                            <MapPin className="h-3.5 w-3.5 text-[#0c6b53]" />
                            <span>{log.location}</span>
                          </div>
                        ) : null}

                        {/* Reported Issues Highlight */}
                        {hasIssues && (
                          <div className="rounded-lg border border-amber-200 dark:border-amber-800 bg-amber-50/75 dark:bg-amber-950/35 px-3.5 py-2.5 space-y-1">
                            <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-amber-800 dark:text-amber-300">
                              <AlertTriangle className="h-3.5 w-3.5" />
                              Reported issues ({log.reportedIssues!.length})
                            </p>
                            {log.reportedIssues!.map((issue) => (
                              <p key={issue.id} className="text-sm text-amber-900 dark:text-amber-200">
                                <span className="font-semibold">
                                  {format(new Date(issue.createdAt), 'h:mm a')} · {issue.siteName}:
                                </span>{' '}
                                {issue.summary}
                              </p>
                            ))}
                          </div>
                        )}

                        {/* Work Notes */}
                        {log.workNotes && log.workNotes.length > 0 ? (
                          <div className="space-y-1 text-xs text-slate-600 dark:text-slate-300">
                            <p className="font-semibold uppercase tracking-wide text-slate-500">Work notes</p>
                            {log.workNotes.map((n) => (
                              <p key={n.id} className="flex items-start gap-1.5">
                                <NotebookPen className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#0c6b53]" />
                                <span>
                                  <strong className="text-slate-800 dark:text-slate-200">
                                    {format(new Date(n.createdAt), 'h:mm a')}
                                    {n.siteName ? ` · ${n.siteName}` : ''}:
                                  </strong>{' '}
                                  {n.text}
                                </span>
                              </p>
                            ))}
                          </div>
                        ) : log.notes ? (
                          <p className="text-xs text-slate-600 dark:text-slate-300 whitespace-pre-wrap line-clamp-3">
                            {log.notes}
                          </p>
                        ) : null}
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            )}
          </TabsContent>

          {/* TAB 2: ASSIGN SITES & TASKS */}
          <TabsContent value="assign" className="mt-0">
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              {/* Left: Assignment Form */}
              <Card className="lg:col-span-5 border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs h-fit">
                <CardHeader>
                  <CardTitle className="text-lg text-[#0c6b53] dark:text-emerald-400">
                    Assign worksite &amp; task
                  </CardTitle>
                  <CardDescription>
                    Assigned worksites appear immediately under the employee&apos;s <strong>Today&apos;s assigned sites</strong> in Employee View.
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <form onSubmit={(e) => void handleAssignSite(e)} className="space-y-4">
                    <div className="space-y-1.5">
                      <Label htmlFor="assign-employee">Employee</Label>
                      <Select value={assignEmployeeKey} onValueChange={setAssignEmployeeKey}>
                        <SelectTrigger id="assign-employee">
                          <SelectValue placeholder="Choose crew member" />
                        </SelectTrigger>
                        <SelectContent>
                          {crewOptions.map((member) => (
                            <SelectItem key={member.key} value={member.key}>
                              {member.label}
                              {member.subtitle ? ` (${member.subtitle})` : ''}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="assign-contact">Client / Worksite</Label>
                      <Select value={assignContactId} onValueChange={handleAssignContactChange}>
                        <SelectTrigger id="assign-contact">
                          <SelectValue placeholder="Choose client / property" />
                        </SelectTrigger>
                        <SelectContent>
                          {assignableContacts.map((c) => (
                            <SelectItem key={c.id} value={c.id}>
                              {c.businessName || c.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="assign-address">Site address</Label>
                      <Input
                        id="assign-address"
                        value={assignLocationAddress}
                        onChange={(e) => setAssignLocationAddress(e.target.value)}
                        placeholder="e.g. 1751 Wentworth Street"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="assign-task">Assigned work / task</Label>
                      <Input
                        id="assign-task"
                        value={assignTaskTitle}
                        onChange={(e) => setAssignTaskTitle(e.target.value)}
                        placeholder="e.g. Snow clearing, Collect salt, Site inspection"
                      />
                    </div>

                    <div className="grid grid-cols-3 gap-2.5">
                      <div className="space-y-1.5 col-span-3 sm:col-span-1">
                        <Label htmlFor="assign-date">Date</Label>
                        <Input
                          id="assign-date"
                          type="date"
                          value={assignDate}
                          onChange={(e) => setAssignDate(e.target.value)}
                          className="tabular-nums"
                        />
                      </div>
                      <div className="space-y-1.5 col-span-3 sm:col-span-1">
                        <Label htmlFor="assign-start">Start</Label>
                        <Input
                          id="assign-start"
                          type="time"
                          value={assignStartTime}
                          onChange={(e) => setAssignStartTime(e.target.value)}
                          className="tabular-nums"
                        />
                      </div>
                      <div className="space-y-1.5 col-span-3 sm:col-span-1">
                        <Label htmlFor="assign-end">End</Label>
                        <Input
                          id="assign-end"
                          type="time"
                          value={assignEndTime}
                          onChange={(e) => setAssignEndTime(e.target.value)}
                          className="tabular-nums"
                        />
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="assign-notes">Access instructions / crew notes (optional)</Label>
                      <Textarea
                        id="assign-notes"
                        rows={2}
                        value={assignNotes}
                        onChange={(e) => setAssignNotes(e.target.value)}
                        placeholder="Gate code, special materials, or on-site contact…"
                      />
                    </div>

                    <Button
                      type="submit"
                      disabled={isAssigning}
                      className="w-full h-10 bg-[#0c6b53] hover:bg-[#095541] text-white font-semibold"
                    >
                      {isAssigning ? (
                        <LoaderCircle className="mr-2 h-4 w-4 animate-spin" />
                      ) : (
                        <Plus className="mr-2 h-4 w-4" />
                      )}
                      Assign site to employee
                    </Button>
                  </form>
                </CardContent>
              </Card>

              {/* Right: Scheduled Crew Routes for Selected Date */}
              <Card className="lg:col-span-7 border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs">
                <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
                  <div>
                    <CardTitle className="text-lg text-[#0c6b53] dark:text-emerald-400">
                      Scheduled crew routes
                    </CardTitle>
                    <CardDescription>
                      {format(combineDateStringAndTime(assignDate, '12:00'), 'EEEE, MMMM d, yyyy')}
                    </CardDescription>
                  </div>
                  <Input
                    type="date"
                    value={assignDate}
                    onChange={(e) => setAssignDate(e.target.value)}
                    className="w-40 h-9 tabular-nums"
                  />
                </CardHeader>
                <CardContent className="space-y-5">
                  {scheduledRoutesForDate.length === 0 ? (
                    <div className="rounded-lg border border-dashed border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 p-8 text-center space-y-1.5">
                      <Users className="mx-auto h-8 w-8 text-slate-300 dark:text-slate-600" />
                      <p className="font-medium text-slate-700 dark:text-slate-200">
                        No worksites assigned for this date yet
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Use the form on the left to build each employee&apos;s route.
                      </p>
                    </div>
                  ) : (
                    scheduledRoutesForDate.map((group) => (
                      <div
                        key={group.employeeName}
                        className="rounded-xl border border-slate-200/80 dark:border-slate-800 overflow-hidden"
                      >
                        <div className="flex items-center justify-between bg-[#eef5f2]/80 dark:bg-emerald-950/35 px-4 py-2.5 border-b border-slate-200/70 dark:border-slate-800">
                          <span className="font-bold text-sm text-[#0c6b53] dark:text-emerald-300">
                            {group.employeeName}
                          </span>
                          <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                            {group.stops.length} {group.stops.length === 1 ? 'site' : 'sites'}
                          </span>
                        </div>
                        <div className="divide-y divide-slate-100 dark:divide-slate-800/80 px-4">
                          {group.stops.map((stop, idx) => (
                            <div
                              key={stop.id}
                              className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm"
                            >
                              <div className="flex items-start gap-3 min-w-0">
                                <span className="font-semibold text-slate-400 tabular-nums pt-0.5">
                                  {String(idx + 1).padStart(2, '0')}
                                </span>
                                <div className="min-w-0">
                                  <p className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                                    {stop.siteName}
                                  </p>
                                  <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                                    {stop.address} · <span className="text-slate-700 dark:text-slate-300">{stop.assignedWork}</span>
                                  </p>
                                </div>
                              </div>

                              <div className="flex items-center gap-3 shrink-0">
                                <span className="text-xs font-medium text-slate-600 dark:text-slate-300 tabular-nums">
                                  {stop.scheduledStart ? format(stop.scheduledStart, 'h:mm a') : 'Anytime'}
                                </span>
                                {stop.status === 'completed' ? (
                                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#0c6b53] dark:text-emerald-400">
                                    <CheckCircle2 className="h-3.5 w-3.5" />
                                    Completed
                                  </span>
                                ) : (
                                  <Badge variant="outline" className="text-[11px] capitalize">
                                    {stop.status.replace('_', ' ')}
                                  </Badge>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    ))
                  )}
                </CardContent>
              </Card>
            </div>
          </TabsContent>

          {/* TAB 3: FULL WORK ORDERS & SHIFT TIMER */}
          <TabsContent value="work-orders" className="mt-0">
            <FieldAppView embedded />
          </TabsContent>
        </Tabs>
      </main>

      {/* Edit Timesheet Dialog */}
      <Dialog open={Boolean(editingLog)} onOpenChange={(open) => !open && setEditingLog(null)}>
        <DialogContent className="sm:max-w-lg">
          {editingLog && (
            <>
              <DialogHeader>
                <DialogTitle className="text-[#0c6b53] dark:text-emerald-400">
                  Edit timesheet — {editingLog.workerName}
                </DialogTitle>
                <DialogDescription>
                  {format(new Date(editingLog.startTime), 'EEEE, MMMM d, yyyy')}
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-4">
                <div className="grid grid-cols-3 gap-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="mgmt-edit-start">Start time</Label>
                    <Input
                      id="mgmt-edit-start"
                      type="time"
                      value={editStartTime}
                      onChange={(e) => setEditStartTime(e.target.value)}
                      className="tabular-nums"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="mgmt-edit-end">End time</Label>
                    <Input
                      id="mgmt-edit-end"
                      type="time"
                      value={editEndTime}
                      onChange={(e) => setEditEndTime(e.target.value)}
                      className="tabular-nums"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="mgmt-edit-break">Break (min)</Label>
                    <Input
                      id="mgmt-edit-break"
                      type="number"
                      min={0}
                      max={480}
                      value={editBreakMinutes}
                      onChange={(e) => setEditBreakMinutes(e.target.value)}
                      className="tabular-nums"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="mgmt-edit-status">Payroll status</Label>
                  <Select value={editStatus} onValueChange={(v) => setEditStatus(v as TimeLog['status'])}>
                    <SelectTrigger id="mgmt-edit-status">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="unprocessed">Pending Review</SelectItem>
                      <SelectItem value="ready-for-payroll">Ready for Payroll</SelectItem>
                      <SelectItem value="processed">Processed</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="mgmt-edit-notes">Timesheet notes</Label>
                  <Textarea
                    id="mgmt-edit-notes"
                    rows={4}
                    value={editNotes}
                    onChange={(e) => setEditNotes(e.target.value)}
                  />
                </div>
              </div>

              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setEditingLog(null)}>
                  Cancel
                </Button>
                <Button
                  type="button"
                  disabled={isSavingEdit}
                  className="bg-[#0c6b53] hover:bg-[#095541] text-white"
                  onClick={() => void handleSaveEditLog()}
                >
                  {isSavingEdit && <LoaderCircle className="mr-1.5 h-4 w-4 animate-spin" />}
                  Save changes
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
