'use client';

import React, { useMemo, useState } from 'react';
import { endOfDay, format, startOfDay } from 'date-fns';
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  History,
  LoaderCircle,
  Lock,
  Printer,
  Search,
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
import {
  updateTimeLog,
  type TimeLog,
  type TimesheetChangeEntry,
  type WorkdayTaskOutcomeEntry,
} from '@/services/timelog-service';
import {
  analyzeTimesheetAdjustment,
  combineDateStringAndTime,
  formatHoursDecimal,
  formatNetWorkTime,
  getWeeklyPayPeriod,
  shiftWeeklyPayPeriod,
  toTimeInputValue,
  type CrewMemberOption,
} from '@/lib/field-app-helpers';

export interface CrewTimesheetsTabProps {
  timeLogs: TimeLog[];
  crewOptions: CrewMemberOption[];
  managerDisplayName: string;
  onRefresh: () => Promise<void>;
  onOpenWorkOrder?: (workOrderId: string) => void;
}

type PeriodMode = 'weekly' | 'custom' | 'all';
type StatusFilter = 'all' | 'pending' | 'incomplete' | 'returned' | 'approved';

function csvCell(value: unknown): string {
  const str = String(value ?? '');
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function isLogIncomplete(log: TimeLog): boolean {
  if (!log.startTime || !log.endTime) return true;
  const startMs = new Date(log.startTime).getTime();
  const endMs = new Date(log.endTime).getTime();
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) return true;
  if (!log.durationSeconds || log.durationSeconds < 60) return true;
  return false;
}

function buildWorkdayActivityRows(log: TimeLog): WorkdayTaskOutcomeEntry[] {
  if (Array.isArray(log.taskOutcomes) && log.taskOutcomes.length > 0) {
    return log.taskOutcomes;
  }

  const rows: WorkdayTaskOutcomeEntry[] = [];
  if (Array.isArray(log.siteVisits) && log.siteVisits.length > 0) {
    for (const visit of log.siteVisits) {
      const notes = (log.workNotes || [])
        .filter((n) => n.siteName?.toLowerCase() === visit.siteName.toLowerCase())
        .map((n) => n.text);
      const issues = (log.reportedIssues || [])
        .filter((i) => i.siteName.toLowerCase() === visit.siteName.toLowerCase())
        .map((i) => i.summary);
      rows.push({
        id: visit.id,
        worksite: visit.siteName,
        taskTitle: visit.assignedWork || 'Field site visit',
        note: [...notes, ...issues].join(' · ') || visit.address || `Arrived ${format(new Date(visit.arrivedAt), 'h:mm a')}`,
        outcome: issues.length > 0 ? 'issue' : 'completed',
        workOrderId: visit.workOrderId ?? null,
      });
    }
    return rows;
  }

  if (log.location || log.subject || log.notes) {
    rows.push({
      id: `fallback_${log.id}`,
      worksite: log.location || log.contactName || 'Field workday',
      taskTitle: log.subject || 'Recorded field work',
      note: log.notes || undefined,
      outcome: isLogIncomplete(log) ? 'incomplete' : 'completed',
      workOrderId: log.workOrderId ?? null,
    });
  }
  return rows;
}

function makeId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

export function CrewTimesheetsTab({
  timeLogs,
  crewOptions,
  managerDisplayName,
  onRefresh,
  onOpenWorkOrder,
}: CrewTimesheetsTabProps) {
  const { toast } = useToast();

  // Period filter (Default: Weekly pay periods + custom date range)
  const [periodMode, setPeriodMode] = useState<PeriodMode>('weekly');
  const [weekAnchor, setWeekAnchor] = useState<Date>(() => new Date());
  const [customStartStr, setCustomStartStr] = useState<string>(() =>
    format(getWeeklyPayPeriod(new Date()).start, 'yyyy-MM-dd'),
  );
  const [customEndStr, setCustomEndStr] = useState<string>(() =>
    format(getWeeklyPayPeriod(new Date()).end, 'yyyy-MM-dd'),
  );

  // Search & filters
  const [searchQuery, setSearchQuery] = useState('');
  const [employeeFilter, setEmployeeFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');

  // Review screen state
  const [reviewingLogId, setReviewingLogId] = useState<string | null>(null);
  const [managerNote, setManagerNote] = useState('');
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [inspectedActivity, setInspectedActivity] = useState<WorkdayTaskOutcomeEntry | null>(null);

  // Edit Timesheet dialog (on Review screen)
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [editStartTime, setEditStartTime] = useState('08:00');
  const [editEndTime, setEditEndTime] = useState('16:00');
  const [editBreakMinutes, setEditBreakMinutes] = useState('0');
  const [editReason, setEditReason] = useState('');
  const [isSavingAction, setIsSavingAction] = useState(false);

  const weeklyPeriod = useMemo(() => getWeeklyPayPeriod(weekAnchor), [weekAnchor]);

  const employeeFilterOptions = useMemo(() => {
    const names = new Set<string>();
    timeLogs.forEach((l) => {
      if (l.workerName) names.add(l.workerName);
    });
    crewOptions.forEach((c) => names.add(c.label));
    return Array.from(names).sort((a, b) => a.localeCompare(b));
  }, [crewOptions, timeLogs]);

  const filteredLogs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const rangeStart =
      periodMode === 'weekly'
        ? startOfDay(weeklyPeriod.start)
        : periodMode === 'custom'
          ? startOfDay(combineDateStringAndTime(customStartStr, '00:00'))
          : null;
    const rangeEnd =
      periodMode === 'weekly'
        ? endOfDay(weeklyPeriod.end)
        : periodMode === 'custom'
          ? endOfDay(combineDateStringAndTime(customEndStr, '23:59'))
          : null;

    return timeLogs
      .filter((log) => {
        if (!log.startTime) return false;
        const startDate = new Date(log.startTime);
        if (rangeStart && startDate < rangeStart) return false;
        if (rangeEnd && startDate > rangeEnd) return false;

        if (employeeFilter !== 'all' && (log.workerName || '').toLowerCase() !== employeeFilter.toLowerCase()) {
          return false;
        }

        const incomplete = isLogIncomplete(log);
        if (statusFilter === 'incomplete' && !incomplete) return false;
        if (statusFilter === 'pending' && (incomplete || log.status !== 'unprocessed')) return false;
        if (statusFilter === 'returned' && log.status !== 'returned-for-correction') return false;
        if (statusFilter === 'approved' && log.status !== 'ready-for-payroll' && log.status !== 'processed') {
          return false;
        }

        if (q) {
          const hay = [
            log.workerName,
            log.location,
            log.subject,
            log.notes,
            ...(log.siteVisits?.map((v) => `${v.siteName} ${v.address || ''}`) ?? []),
            ...(log.taskOutcomes?.map((t) => `${t.worksite} ${t.taskTitle} ${t.note || ''}`) ?? []),
            ...(log.reportedIssues?.map((i) => `${i.siteName} ${i.summary}`) ?? []),
          ]
            .filter(Boolean)
            .join(' ')
            .toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => new Date(b.startTime).getTime() - new Date(a.startTime).getTime());
  }, [customEndStr, customStartStr, employeeFilter, periodMode, searchQuery, statusFilter, timeLogs, weeklyPeriod]);

  const summaryStats = useMemo(() => {
    let totalSeconds = 0;
    let pendingCount = 0;
    let approvedCount = 0;
    let flaggedCount = 0;
    for (const log of filteredLogs) {
      totalSeconds += log.durationSeconds || 0;
      const incomplete = isLogIncomplete(log);
      const adj = analyzeTimesheetAdjustment(log);
      if (incomplete || adj.anyAdjusted || (log.reportedIssues?.length ?? 0) > 0) flaggedCount += 1;
      if (log.status === 'ready-for-payroll' || log.status === 'processed') approvedCount += 1;
      else if (log.status === 'unprocessed') pendingCount += 1;
    }
    return {
      count: filteredLogs.length,
      totalHours: formatHoursDecimal(totalSeconds),
      pendingCount,
      approvedCount,
      flaggedCount,
    };
  }, [filteredLogs]);

  const reviewingLog = useMemo(
    () => timeLogs.find((l) => l.id === reviewingLogId) ?? null,
    [reviewingLogId, timeLogs],
  );

  const handleOpenReview = (log: TimeLog) => {
    setReviewingLogId(log.id);
    setManagerNote(log.managerVerificationNote || log.returnedReason || '');
    setIsHistoryOpen(false);
    setInspectedActivity(null);
  };

  const handleOpenEditDialog = (log: TimeLog) => {
    setEditStartTime(toTimeInputValue(new Date(log.startTime)));
    setEditEndTime(toTimeInputValue(new Date(log.endTime)));
    setEditBreakMinutes(String(log.breakMinutes ?? 0));
    setEditReason('');
    setIsEditOpen(true);
  };

  const handleSaveManagerEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewingLog) return;
    if (!editReason.trim()) {
      toast({
        variant: 'destructive',
        title: 'Explanation required',
        description: 'Record a brief reason whenever management edits a timesheet.',
      });
      return;
    }

    const baseDateStr = format(new Date(reviewingLog.startTime), 'yyyy-MM-dd');
    const nextStart = combineDateStringAndTime(baseDateStr, editStartTime);
    const nextEnd = combineDateStringAndTime(baseDateStr, editEndTime);
    const breakMins = Math.max(0, Math.round(Number(editBreakMinutes) || 0));
    const spanSeconds = Math.round((nextEnd.getTime() - nextStart.getTime()) / 1000);
    if (spanSeconds < 60) {
      toast({ variant: 'destructive', title: 'Invalid time range', description: 'End time must be after start time.' });
      return;
    }
    const durationSeconds = spanSeconds - breakMins * 60;
    if (durationSeconds < 60) {
      toast({ variant: 'destructive', title: 'Break exceeds workday length', description: 'Net time must be at least 1 minute.' });
      return;
    }

    setIsSavingAction(true);
    try {
      const prevSummary = `${format(new Date(reviewingLog.startTime), 'h:mm a')}–${format(new Date(reviewingLog.endTime), 'h:mm a')} (${reviewingLog.breakMinutes ?? 0}m break)`;
      const nextSummary = `${format(nextStart, 'h:mm a')}–${format(nextEnd, 'h:mm a')} (${breakMins}m break)`;
      const entry: TimesheetChangeEntry = {
        id: makeId('chg'),
        changedAt: new Date().toISOString(),
        changedBy: managerDisplayName,
        changedByRole: 'manager',
        summary: `Manager edited timesheet: ${prevSummary} → ${nextSummary}`,
        reason: editReason.trim(),
      };

      await updateTimeLog(reviewingLog.id, {
        startTime: nextStart,
        endTime: nextEnd,
        durationSeconds,
        breakMinutes: breakMins,
        recordedStartTime: reviewingLog.recordedStartTime ?? new Date(reviewingLog.startTime),
        recordedEndTime: reviewingLog.recordedEndTime ?? new Date(reviewingLog.endTime),
        managerVerificationNote: managerNote.trim() || editReason.trim(),
        changeHistory: [...(reviewingLog.changeHistory || []), entry],
      });

      if (!managerNote.trim()) {
        setManagerNote(editReason.trim());
      }
      setIsEditOpen(false);
      await onRefresh();
      toast({
        title: 'Timesheet updated',
        description: `Updated to ${formatNetWorkTime(durationSeconds)} and recorded in change history.`,
      });
    } catch (error: any) {
      toast({
        variant: 'destructive',
        title: 'Could not update timesheet',
        description: error?.message || 'Check permissions and billing lock status.',
      });
    } finally {
      setIsSavingAction(false);
    }
  };

  const handleReturnForCorrection = async () => {
    if (!reviewingLog) return;
    if (!managerNote.trim()) {
      toast({
        variant: 'destructive',
        title: 'Manager note required',
        description: 'Explain what the employee needs to check or correct before returning the timesheet.',
      });
      return;
    }

    setIsSavingAction(true);
    try {
      const entry: TimesheetChangeEntry = {
        id: makeId('chg'),
        changedAt: new Date().toISOString(),
        changedBy: managerDisplayName,
        changedByRole: 'manager',
        summary: 'Returned timesheet to employee for correction',
        reason: managerNote.trim(),
      };

      await updateTimeLog(reviewingLog.id, {
        status: 'returned-for-correction',
        returnedReason: managerNote.trim(),
        managerVerificationNote: managerNote.trim(),
        changeHistory: [...(reviewingLog.changeHistory || []), entry],
      });

      await onRefresh();
      toast({
        title: 'Returned for correction',
        description: `${reviewingLog.workerName} will see your note in My Workday to fix and resubmit.`,
      });
    } catch (error: any) {
      toast({
        variant: 'destructive',
        title: 'Could not return timesheet',
        description: error?.message || 'Please try again.',
      });
    } finally {
      setIsSavingAction(false);
    }
  };

  const handleApproveForPayroll = async () => {
    if (!reviewingLog) return;
    const adj = analyzeTimesheetAdjustment(reviewingLog);
    const needsNote = adj.anyAdjusted && !adj.hasEmployeeExplanation && !managerNote.trim();
    if (needsNote) {
      toast({
        variant: 'destructive',
        title: 'Verification note required',
        description: 'Record how this unexplained time adjustment was verified before approving for payroll.',
      });
      return;
    }

    setIsSavingAction(true);
    try {
      const entry: TimesheetChangeEntry = {
        id: makeId('chg'),
        changedAt: new Date().toISOString(),
        changedBy: managerDisplayName,
        changedByRole: 'manager',
        summary: 'Approved timesheet for payroll',
        reason: managerNote.trim() || undefined,
      };

      await updateTimeLog(reviewingLog.id, {
        status: 'ready-for-payroll',
        managerVerificationNote: managerNote.trim() || reviewingLog.managerVerificationNote || undefined,
        returnedReason: '',
        changeHistory: [...(reviewingLog.changeHistory || []), entry],
      });

      await onRefresh();
      toast({
        title: 'Approved for payroll',
        description: `${reviewingLog.workerName}'s ${format(new Date(reviewingLog.startTime), 'MMM d')} timesheet is ready for payroll.`,
      });
    } catch (error: any) {
      toast({
        variant: 'destructive',
        title: 'Approval failed',
        description: error?.message || 'Could not update status.',
      });
    } finally {
      setIsSavingAction(false);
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
      'Unpaid Breaks (min)',
      'Net Hours',
      'Time Adjusted',
      'Status',
      'Adjustment / Manager Note',
      'Sites / Activity',
    ];
    const rows = filteredLogs.map((log) => {
      const adj = analyzeTimesheetAdjustment(log);
      const activities = buildWorkdayActivityRows(log)
        .map((a) => `${a.worksite}: ${a.taskTitle} (${a.outcome})`)
        .join(' | ');
      return [
        log.workerName,
        format(new Date(log.startTime), 'yyyy-MM-dd'),
        format(new Date(log.startTime), 'h:mm a'),
        format(new Date(log.endTime), 'h:mm a'),
        log.breakMinutes ?? 0,
        formatHoursDecimal(log.durationSeconds),
        adj.anyAdjusted ? adj.deltaSummary : 'No',
        log.status,
        [log.employeeAdjustmentReason, log.managerVerificationNote].filter(Boolean).join(' · '),
        activities || log.location || '',
      ];
    });

    const csv = [headers.map(csvCell).join(','), ...rows.map((r) => r.map(csvCell).join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `ogeemo-crew-timesheets-${format(new Date(), 'yyyy-MM-dd')}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  // =========================================================================
  // VIEW B: INDIVIDUAL TIMESHEET REVIEW (Faithful to attached mockup)
  // =========================================================================
  if (reviewingLog) {
    const adj = analyzeTimesheetAdjustment(reviewingLog);
    const activityRows = buildWorkdayActivityRows(reviewingLog);
    const isBilled = Boolean(reviewingLog.billedInvoiceId);
    const isApproved = reviewingLog.status === 'ready-for-payroll' || reviewingLog.status === 'processed';
    const isReturned = reviewingLog.status === 'returned-for-correction';
    const needsUnexplainedNote = adj.anyAdjusted && !adj.hasEmployeeExplanation;
    const approveBlockedByNote = needsUnexplainedNote && !managerNote.trim();

    const statusBadgeClass = isApproved
      ? 'bg-[#e5f3ec] text-[#0c6b53] dark:bg-emerald-950/60 dark:text-emerald-300'
      : isReturned
        ? 'bg-[#fde9d9] text-[#9a4a16] dark:bg-orange-950/60 dark:text-orange-300'
        : 'bg-[#fbf2dc] text-[#8f6724] dark:bg-amber-950/50 dark:text-amber-300';

    const statusLabel = isApproved
      ? reviewingLog.status === 'processed'
        ? 'Processed'
        : 'Approved for payroll'
      : isReturned
        ? 'Returned for correction'
        : 'Pending review';

    return (
      <div className="space-y-5 max-w-4xl">
        {/* Breadcrumb */}
        <nav className="flex items-center gap-2 text-sm text-slate-500 dark:text-slate-400">
          <button
            type="button"
            onClick={() => setReviewingLogId(null)}
            className="font-medium text-[#0c6b53] hover:underline dark:text-emerald-400"
          >
            Crew &amp; Timesheets
          </button>
          <ChevronRight className="h-4 w-4 text-slate-400" />
          <span className="text-slate-600 dark:text-slate-300">Review timesheet</span>
        </nav>

        {/* Employee Header Row */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <OgeemoIcon name="employees" className="h-11 w-11 shrink-0" framed={false} />
            <div>
              <h2 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100 leading-tight">
                {reviewingLog.workerName || 'Employee'}
              </h2>
              <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
                {format(new Date(reviewingLog.startTime), 'EEEE, MMMM d, yyyy')}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {isBilled && (
              <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1 text-xs font-medium text-slate-600 dark:text-slate-300">
                <Lock className="h-3 w-3" /> Invoiced
              </span>
            )}
            <span className={cn('rounded-full px-4 py-1.5 text-xs font-semibold', statusBadgeClass)}>
              {statusLabel}
            </span>
          </div>
        </div>

        {/* Submitted Workday Card (4-Column Tabular Layout) */}
        <section className="rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 shadow-[0_1px_2px_rgba(15,23,42,0.03)] space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">Submitted workday</h3>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isBilled}
              title={isBilled ? 'Locked because this entry is already on an invoice' : 'Edit submitted timesheet'}
              onClick={() => handleOpenEditDialog(reviewingLog)}
              className="h-9 rounded-lg border-slate-200 dark:border-slate-700 px-4 font-semibold text-[#0c6b53] hover:bg-[#eef5f2] dark:text-emerald-300"
            >
              Edit timesheet
            </Button>
          </div>

          <div className="grid grid-cols-2 gap-y-4 sm:grid-cols-4 sm:divide-x divide-slate-200/80 dark:divide-slate-800">
            <div className="sm:pr-5">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Start time</p>
              <p className="mt-1.5 text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                {format(new Date(reviewingLog.startTime), 'h:mm a')}
              </p>
            </div>

            <div className="sm:px-5">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">End time</p>
              <p className="mt-1.5 text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                {format(new Date(reviewingLog.endTime), 'h:mm a')}
              </p>
            </div>

            <div className="sm:px-5">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Unpaid breaks</p>
              <p className="mt-1.5 text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                {reviewingLog.breakMinutes ?? 0} min
              </p>
            </div>

            <div className="sm:pl-5">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Net work time</p>
              <p className="mt-1.5 text-xl sm:text-2xl font-bold text-[#0c6b53] dark:text-emerald-400 tabular-nums">
                {formatNetWorkTime(reviewingLog.durationSeconds)}
              </p>
            </div>
          </div>
        </section>

        {/* Warm Amber Time Adjusted Alert Banner (Shown when submitted differs from recorded) */}
        {adj.anyAdjusted ? (
          <section className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#ebd7ad] dark:border-amber-800/80 bg-[#fdf6e7] dark:bg-amber-950/35 px-5 py-3.5">
            <div className="space-y-1 text-sm">
              <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
                <span className="font-bold text-[#8a5b14] dark:text-amber-300">Time adjusted</span>
                <span className="text-slate-700 dark:text-slate-200 tabular-nums">{adj.deltaSummary}</span>
              </div>
              <p className="text-xs sm:text-sm text-[#7e5e2b] dark:text-amber-200/90">
                Employee adjustment reason:{' '}
                <span className="font-medium">
                  {adj.hasEmployeeExplanation ? reviewingLog.employeeAdjustmentReason : 'Not provided.'}
                </span>
              </p>
            </div>

            <button
              type="button"
              onClick={() => setIsHistoryOpen(true)}
              className="shrink-0 text-sm font-semibold text-[#7a5216] hover:underline dark:text-amber-300"
            >
              View change history
            </button>
          </section>
        ) : (reviewingLog.changeHistory && reviewingLog.changeHistory.length > 0) ? (
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => setIsHistoryOpen(true)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-[#0c6b53]"
            >
              <History className="h-3.5 w-3.5" />
              View change history ({reviewingLog.changeHistory.length})
            </button>
          </div>
        ) : null}

        {/* Workday Activity Table Card */}
        <section className="rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.03)] overflow-hidden">
          <div className="px-5 sm:px-6 pt-5 pb-3.5">
            <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">Workday activity</h3>
          </div>

          {activityRows.length === 0 ? (
            <p className="px-6 pb-6 text-sm text-slate-500 dark:text-slate-400">
              No individual site visits or task notes were logged for this workday.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#edf2ef]/80 dark:bg-slate-950/60 border-y border-slate-200/70 dark:border-slate-800 text-xs font-semibold text-slate-600 dark:text-slate-400">
                    <th className="py-2.5 pl-5 sm:pl-6 pr-4 w-[32%]">Worksite</th>
                    <th className="py-2.5 px-4">Task / Note</th>
                    <th className="py-2.5 pl-4 pr-5 sm:pr-6 text-right w-[180px]">Outcome</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                  {activityRows.map((row) => {
                    const outcomePill =
                      row.outcome === 'completed'
                        ? 'bg-[#e5f3ec] text-[#0c6b53] dark:bg-emerald-950/60 dark:text-emerald-300'
                        : row.outcome === 'issue'
                          ? 'bg-[#fde9d9] text-[#9a4a16] dark:bg-orange-950/60 dark:text-orange-300'
                          : 'bg-[#fbf2dc] text-[#8f6724] dark:bg-amber-950/60 dark:text-amber-300';
                    const outcomeText =
                      row.outcome === 'completed'
                        ? 'Completed'
                        : row.outcome === 'issue'
                          ? 'Issue reported'
                          : 'Incomplete';

                    return (
                      <tr
                        key={row.id}
                        onClick={() => setInspectedActivity(row)}
                        className="group cursor-pointer hover:bg-slate-50/70 dark:hover:bg-slate-800/35 transition-colors"
                      >
                        <td className="py-3.5 pl-5 sm:pl-6 pr-4 align-middle">
                          <div className="flex items-center gap-2.5">
                            <OgeemoIcon name="field-app" className="h-5 w-5 shrink-0" framed={false} />
                            <span className="font-semibold text-slate-900 dark:text-slate-100">
                              {row.worksite}
                            </span>
                          </div>
                        </td>

                        <td className="py-3.5 px-4 align-middle">
                          <p className="font-semibold text-slate-900 dark:text-slate-100">{row.taskTitle}</p>
                          {row.note && (
                            <p className="mt-0.5 text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                              {row.note}
                            </p>
                          )}
                        </td>

                        <td className="py-3.5 pl-4 pr-5 sm:pr-6 align-middle text-right">
                          <div className="inline-flex items-center gap-3">
                            <span className={cn('inline-flex rounded-full px-3.5 py-1 text-xs font-semibold', outcomePill)}>
                              {outcomeText}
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

        {/* Manager Note Field */}
        <section className="space-y-2">
          <Label htmlFor="review-manager-note" className="text-sm font-medium text-slate-700 dark:text-slate-200">
            {needsUnexplainedNote
              ? 'Manager note (required for this unexplained adjustment)'
              : 'Manager note (optional for approval, required to return for correction)'}
          </Label>
          <Textarea
            id="review-manager-note"
            rows={2}
            value={managerNote}
            onChange={(e) => setManagerNote(e.target.value)}
            placeholder="Record how the adjusted time was verified..."
            className="rounded-xl border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 text-sm shadow-[0_1px_2px_rgba(15,23,42,0.02)]"
          />
          {approveBlockedByNote && !isApproved && (
            <p className="text-xs text-[#8a5b14] dark:text-amber-400">
              Enter a brief verification note above (or return for correction) before approving this unexplained time adjustment.
            </p>
          )}
        </section>

        {/* Bottom Action Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <Button
            type="button"
            variant="outline"
            onClick={() => setReviewingLogId(null)}
            className="h-10 rounded-lg border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-6 font-medium text-slate-700 dark:text-slate-200"
          >
            Back
          </Button>

          <div className="flex flex-wrap items-center gap-3">
            {!isApproved && (
              <Button
                type="button"
                variant="outline"
                disabled={isSavingAction || isBilled}
                onClick={() => void handleReturnForCorrection()}
                className="h-10 rounded-lg border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-5 font-medium text-slate-700 dark:text-slate-200 hover:border-amber-400 hover:text-amber-800"
              >
                Return for correction
              </Button>
            )}

            <Button
              type="button"
              disabled={isSavingAction || isApproved || approveBlockedByNote}
              onClick={() => void handleApproveForPayroll()}
              className="h-10 rounded-lg bg-[#0c6b53] hover:bg-[#095541] px-6 font-semibold text-white shadow-xs disabled:opacity-60"
            >
              {isSavingAction && <LoaderCircle className="mr-1.5 h-4 w-4 animate-spin" />}
              {isApproved ? 'Approved for payroll' : 'Approve for payroll'}
            </Button>
          </div>
        </div>

        {/* Manager Edit Timesheet Dialog (Requires Explanation) */}
        <Dialog open={isEditOpen} onOpenChange={setIsEditOpen}>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle>Edit timesheet</DialogTitle>
              <DialogDescription>
                {reviewingLog.workerName} · {format(new Date(reviewingLog.startTime), 'EEEE, MMM d, yyyy')}
              </DialogDescription>
            </DialogHeader>
            <form onSubmit={(e) => void handleSaveManagerEdit(e)} className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="mgr-edit-start">Start time</Label>
                  <Input
                    id="mgr-edit-start"
                    type="time"
                    value={editStartTime}
                    onChange={(e) => setEditStartTime(e.target.value)}
                    className="tabular-nums"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="mgr-edit-end">End time</Label>
                  <Input
                    id="mgr-edit-end"
                    type="time"
                    value={editEndTime}
                    onChange={(e) => setEditEndTime(e.target.value)}
                    className="tabular-nums"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="mgr-edit-break">Unpaid breaks (minutes)</Label>
                <Input
                  id="mgr-edit-break"
                  type="number"
                  min={0}
                  max={480}
                  value={editBreakMinutes}
                  onChange={(e) => setEditBreakMinutes(e.target.value)}
                  className="tabular-nums"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="mgr-edit-reason">Explanation for adjustment (required)</Label>
                <Textarea
                  id="mgr-edit-reason"
                  rows={3}
                  value={editReason}
                  onChange={(e) => setEditReason(e.target.value)}
                  placeholder="e.g. Confirmed 6:42 PM yard return with site foreman"
                  required
                />
              </div>

              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setIsEditOpen(false)}>
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={isSavingAction}
                  className="bg-[#0c6b53] hover:bg-[#095541] text-white font-semibold"
                >
                  {isSavingAction && <LoaderCircle className="mr-1.5 h-4 w-4 animate-spin" />}
                  Save adjustment
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>

        {/* Change History Modal */}
        <Dialog open={isHistoryOpen} onOpenChange={setIsHistoryOpen}>
          <DialogContent className="sm:max-w-lg">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <History className="h-4 w-4 text-[#0c6b53]" />
                Timesheet change history
              </DialogTitle>
              <DialogDescription>
                Original recorded timestamps and every subsequent edit or review action.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-3 max-h-[60vh] overflow-y-auto text-sm">
              {(reviewingLog.recordedStartTime || reviewingLog.recordedEndTime) && (
                <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 p-3 text-xs space-y-1">
                  <p className="font-semibold text-slate-700 dark:text-slate-200">Original recorded clock times</p>
                  <p className="text-slate-600 dark:text-slate-300 tabular-nums">
                    Start: {reviewingLog.recordedStartTime ? format(new Date(reviewingLog.recordedStartTime), 'h:mm a') : format(new Date(reviewingLog.startTime), 'h:mm a')} · End:{' '}
                    {reviewingLog.recordedEndTime ? format(new Date(reviewingLog.recordedEndTime), 'h:mm a') : format(new Date(reviewingLog.endTime), 'h:mm a')}
                  </p>
                </div>
              )}

              {reviewingLog.changeHistory && reviewingLog.changeHistory.length > 0 ? (
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {reviewingLog.changeHistory.map((entry) => (
                    <div key={entry.id} className="py-2.5 space-y-0.5">
                      <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                        <span className="font-semibold text-slate-800 dark:text-slate-200">
                          {entry.changedBy} ({entry.changedByRole})
                        </span>
                        <span className="tabular-nums">
                          {format(new Date(entry.changedAt), 'MMM d, h:mm a')}
                        </span>
                      </div>
                      <p className="text-slate-700 dark:text-slate-300">{entry.summary}</p>
                      {entry.reason && (
                        <p className="text-xs text-slate-500 dark:text-slate-400">Reason: {entry.reason}</p>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <p className="py-4 text-center text-xs text-slate-500">
                  No additional edits recorded beyond the initial submission.
                </p>
              )}
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setIsHistoryOpen(false)}>
                Close
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Activity Row Detail Dialog */}
        <Dialog open={Boolean(inspectedActivity)} onOpenChange={(open) => !open && setInspectedActivity(null)}>
          <DialogContent className="sm:max-w-md">
            {inspectedActivity && (
              <>
                <DialogHeader>
                  <DialogTitle>{inspectedActivity.worksite}</DialogTitle>
                  <DialogDescription>{inspectedActivity.taskTitle}</DialogDescription>
                </DialogHeader>
                <div className="space-y-3 text-sm">
                  <p className="text-slate-700 dark:text-slate-200 whitespace-pre-wrap">
                    {inspectedActivity.note || 'No additional notes recorded for this site.'}
                  </p>
                  <p className="text-xs text-slate-500">
                    Outcome:{' '}
                    <strong className="capitalize text-slate-800 dark:text-slate-200">
                      {inspectedActivity.outcome}
                    </strong>
                  </p>
                </div>
                <DialogFooter>
                  {inspectedActivity.workOrderId && onOpenWorkOrder && (
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => {
                        const woId = inspectedActivity.workOrderId!;
                        setInspectedActivity(null);
                        onOpenWorkOrder(woId);
                      }}
                    >
                      Open work order
                    </Button>
                  )}
                  <Button type="button" variant="outline" onClick={() => setInspectedActivity(null)}>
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

  // =========================================================================
  // VIEW A: CREW & TIMESHEETS LANDING PAGE
  // =========================================================================
  return (
    <div className="space-y-5">
      {/* Pay-Period + Filter Toolbar */}
      <div className="rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)] space-y-3 print:hidden">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Weekly Pay Period vs Custom Range */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center rounded-lg bg-slate-100/80 dark:bg-slate-950 p-0.5 text-xs font-semibold">
              {(
                [
                  ['weekly', 'Weekly pay period'],
                  ['custom', 'Custom range'],
                  ['all', 'All dates'],
                ] as const
              ).map(([mode, label]) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setPeriodMode(mode)}
                  className={cn(
                    'rounded-md px-3 py-1.5 transition-colors',
                    periodMode === mode
                      ? 'bg-white dark:bg-slate-800 text-[#0c6b53] dark:text-emerald-300 shadow-2xs'
                      : 'text-slate-500 hover:text-slate-800 dark:text-slate-400',
                  )}
                >
                  {label}
                </button>
              ))}
            </div>

            {periodMode === 'weekly' && (
              <div className="inline-flex items-center rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950 px-1 py-0.5">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={() => setWeekAnchor((prev) => shiftWeeklyPayPeriod(prev, -1))}
                  className="h-7 w-7"
                  aria-label="Previous pay period"
                >
                  <ChevronLeft className="h-4 w-4" />
                </Button>
                <span className="px-2.5 text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-200 tabular-nums">
                  {weeklyPeriod.label}
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={() => setWeekAnchor((prev) => shiftWeeklyPayPeriod(prev, 1))}
                  className="h-7 w-7"
                  aria-label="Next pay period"
                >
                  <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
            )}

            {periodMode === 'custom' && (
              <div className="flex items-center gap-2">
                <Input
                  type="date"
                  value={customStartStr}
                  onChange={(e) => e.target.value && setCustomStartStr(e.target.value)}
                  className="h-8 w-[142px] text-xs tabular-nums"
                />
                <span className="text-xs text-slate-400">to</span>
                <Input
                  type="date"
                  value={customEndStr}
                  onChange={(e) => e.target.value && setCustomEndStr(e.target.value)}
                  className="h-8 w-[142px] text-xs tabular-nums"
                />
              </div>
            )}
          </div>

          <div className="flex items-center gap-2">
            <Button type="button" variant="outline" size="sm" onClick={handleExportCsv}>
              <Download className="mr-1.5 h-3.5 w-3.5" />
              Export CSV
            </Button>
            <Button type="button" variant="outline" size="sm" onClick={() => window.print()}>
              <Printer className="mr-1.5 h-3.5 w-3.5" />
              Print
            </Button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search employee, worksite, notes, or issues…"
              className="h-9 pl-9"
            />
          </div>

          <Select value={employeeFilter} onValueChange={setEmployeeFilter}>
            <SelectTrigger className="h-9 w-[175px] text-sm">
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

          <Select value={statusFilter} onValueChange={(v) => setStatusFilter(v as StatusFilter)}>
            <SelectTrigger className="h-9 w-[165px] text-sm">
              <SelectValue placeholder="All statuses" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All statuses</SelectItem>
              <SelectItem value="pending">Pending review</SelectItem>
              <SelectItem value="incomplete">Incomplete</SelectItem>
              <SelectItem value="returned">Returned</SelectItem>
              <SelectItem value="approved">Approved</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Single-Elevation Summary Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-200/80 dark:divide-slate-800 rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
        <div className="px-4 py-3.5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Workdays</p>
          <p className="mt-1 text-xl font-bold text-slate-900 dark:text-slate-100 tabular-nums">{summaryStats.count}</p>
        </div>
        <div className="px-4 py-3.5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Net hours</p>
          <p className="mt-1 text-xl font-bold text-[#0c6b53] dark:text-emerald-400 tabular-nums">
            {summaryStats.totalHours} h
          </p>
        </div>
        <div className="px-4 py-3.5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Pending review</p>
          <p className="mt-1 text-xl font-bold text-slate-900 dark:text-slate-100 tabular-nums">
            {summaryStats.pendingCount}
          </p>
        </div>
        <div className="px-4 py-3.5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Adjusted / flagged</p>
          <p
            className={cn(
              'mt-1 text-xl font-bold tabular-nums',
              summaryStats.flaggedCount > 0 ? 'text-[#8a5b14] dark:text-amber-400' : 'text-slate-900 dark:text-slate-100',
            )}
          >
            {summaryStats.flaggedCount}
          </p>
        </div>
      </div>

      {/* Timesheets Table */}
      <section className="rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.03)] overflow-hidden">
        {filteredLogs.length === 0 ? (
          <div className="px-6 py-12 text-center space-y-2">
            <Clock className="mx-auto h-9 w-9 text-slate-300 dark:text-slate-600" />
            <p className="text-base font-semibold text-slate-800 dark:text-slate-100">
              No timesheets found for this period
            </p>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Switch pay periods or wait for crew members to submit their workdays from My Workday.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200/80 dark:border-slate-800 bg-[#edf3f0]/70 dark:bg-slate-950/60 text-xs font-semibold text-slate-600 dark:text-slate-400">
                  <th className="py-3 pl-5 pr-3">Employee</th>
                  <th className="py-3 px-3">Date</th>
                  <th className="py-3 px-3">Start</th>
                  <th className="py-3 px-3">End</th>
                  <th className="py-3 px-3">Breaks</th>
                  <th className="py-3 px-3">Net hours</th>
                  <th className="py-3 px-3">Flags</th>
                  <th className="py-3 pl-3 pr-5 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                {filteredLogs.map((log) => {
                  const incomplete = isLogIncomplete(log);
                  const adj = analyzeTimesheetAdjustment(log);
                  const hasIssues = Boolean(log.reportedIssues && log.reportedIssues.length > 0);
                  const isApproved = log.status === 'ready-for-payroll' || log.status === 'processed';
                  const isReturned = log.status === 'returned-for-correction';

                  const pillClass = incomplete
                    ? 'bg-red-50 text-red-700 dark:bg-red-950/50 dark:text-red-300'
                    : isApproved
                      ? 'bg-[#e5f3ec] text-[#0c6b53] dark:bg-emerald-950/60 dark:text-emerald-300'
                      : isReturned
                        ? 'bg-[#fde9d9] text-[#9a4a16] dark:bg-orange-950/60 dark:text-orange-300'
                        : 'bg-[#fbf2dc] text-[#8f6724] dark:bg-amber-950/60 dark:text-amber-300';

                  const pillText = incomplete
                    ? 'Incomplete'
                    : isApproved
                      ? 'Approved'
                      : isReturned
                        ? 'Returned'
                        : 'Pending review';

                  return (
                    <tr
                      key={log.id}
                      onClick={() => handleOpenReview(log)}
                      className="group cursor-pointer hover:bg-slate-50/80 dark:hover:bg-slate-800/35 transition-colors"
                    >
                      <td className="py-3.5 pl-5 pr-3 font-semibold text-slate-900 dark:text-slate-100 group-hover:text-[#0c6b53]">
                        {log.workerName || 'Employee'}
                      </td>
                      <td className="py-3.5 px-3 text-slate-600 dark:text-slate-300 tabular-nums whitespace-nowrap">
                        {format(new Date(log.startTime), 'EEE, MMM d')}
                      </td>
                      <td className="py-3.5 px-3 text-slate-700 dark:text-slate-200 tabular-nums whitespace-nowrap">
                        {format(new Date(log.startTime), 'h:mm a')}
                      </td>
                      <td className="py-3.5 px-3 text-slate-700 dark:text-slate-200 tabular-nums whitespace-nowrap">
                        {log.endTime ? format(new Date(log.endTime), 'h:mm a') : 'Missing'}
                      </td>
                      <td className="py-3.5 px-3 text-slate-600 dark:text-slate-300 tabular-nums whitespace-nowrap">
                        {log.breakMinutes ?? 0} min
                      </td>
                      <td className="py-3.5 px-3 font-bold text-[#0c6b53] dark:text-emerald-400 tabular-nums whitespace-nowrap">
                        {formatNetWorkTime(log.durationSeconds)}
                      </td>
                      <td className="py-3.5 px-3">
                        <div className="flex flex-wrap items-center gap-1.5 text-xs">
                          {adj.anyAdjusted && (
                            <span className="inline-flex items-center gap-1 rounded bg-[#fdf6e7] border border-[#ebd7ad] px-2 py-0.5 font-medium text-[#8a5b14] dark:bg-amber-950/40 dark:border-amber-800 dark:text-amber-300">
                              Time adjusted
                            </span>
                          )}
                          {incomplete && (
                            <span className="inline-flex items-center gap-1 rounded bg-red-50 border border-red-200 px-2 py-0.5 font-medium text-red-700">
                              Missing time
                            </span>
                          )}
                          {hasIssues && (
                            <span className="inline-flex items-center gap-1 rounded bg-amber-50 border border-amber-200 px-2 py-0.5 font-medium text-amber-800">
                              <AlertTriangle className="h-3 w-3" /> Issue
                            </span>
                          )}
                          {!adj.anyAdjusted && !incomplete && !hasIssues && (
                            <span className="text-slate-400">—</span>
                          )}
                        </div>
                      </td>
                      <td className="py-3.5 pl-3 pr-5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          <span className={cn('inline-flex rounded-full px-3 py-0.5 text-xs font-semibold', pillClass)}>
                            {pillText}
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
    </div>
  );
}
