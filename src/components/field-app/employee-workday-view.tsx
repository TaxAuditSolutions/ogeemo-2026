'use client';

import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { format, isSameDay } from 'date-fns';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  Briefcase,
  Check,
  CheckCircle2,
  ChevronRight,
  Clock,
  ExternalLink,
  FileText,
  LoaderCircle,
  MapPin,
  Mic,
  MicOff,
  NotebookPen,
  Phone,
  Plus,
  RotateCcw,
} from 'lucide-react';
import { useAuth } from '@/context/auth-context';
import { useToast } from '@/hooks/use-toast';
import { useSpeechToText } from '@/hooks/use-speech-to-text';
import { Logo } from '@/components/logo';
import { OgeemoIcon, OgeemoInfoIcon } from '@/components/icons/ogeemo-icons';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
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
import { getUserProfile, type UserProfile } from '@/core/user-profile-service';
import {
  appendWorkOrderFieldNote,
  getAllOrgJobVisits,
  getWorkOrders,
  updateJobVisit,
  updateWorkOrderStatus,
  type JobVisit,
  type WorkOrder,
} from '@/core/accounting-service';
import { getWorkers, type Worker } from '@/services/payroll-service';
import { getContacts, type Contact } from '@/services/contact-service';
import { getTasksForUser, updateTask } from '@/services/project-service';
import type { Event as TaskEvent } from '@/types/calendar-types';
import {
  addTimeLog,
  getTimeLogs,
  updateTimeLog,
  type TimeLog,
  type TimesheetChangeEntry,
  type WorkdayIssueEntry,
  type WorkdayNoteEntry,
  type WorkdaySiteVisitEntry,
  type WorkdayTaskOutcomeEntry,
} from '@/services/timelog-service';
import {
  isWorkOrderAssignedToWorkerIds,
  resolveWorkOrderStatusSteps,
} from '@/lib/field-app-sessions';
import { formatContactAddress, formatNetWorkTime, toTimeInputValue } from '@/lib/field-app-helpers';
import { DEFAULT_BILLABLE_RATE, resolveClientBillingRate } from '@/lib/activity-manager-options';

const EMPLOYEE_WORKDAY_STORAGE_KEY = 'ogeemoEmployeeWorkdayState_v1';
const CUSTOM_SITE_OPTION = '__custom_site__';

interface ActiveWorkdayDraft {
  userId: string;
  dateKey: string;
  startedAt: string; // ISO — immutable recorded start time
  currentSiteVisitId: string;
  siteVisits: WorkdaySiteVisitEntry[];
  workNotes: WorkdayNoteEntry[];
  reportedIssues: WorkdayIssueEntry[];
}

export interface AssignedSiteItem {
  key: string;
  source: 'task' | 'visit' | 'workOrder';
  orderNumber: string;
  routeOrder: number;
  siteName: string;
  address: string;
  assignedWork: string;
  scheduledStart: Date | null;
  scheduledEnd: Date | null;
  isCompleted: boolean;
  workOrder: WorkOrder | null;
  jobVisit: JobVisit | null;
  task: TaskEvent | null;
  contact: Contact | null;
}

export interface EmployeeWorkdayViewProps {
  canSwitchToManagement?: boolean;
  onSwitchToManagement?: () => void;
}

function combineDateAndTime(baseDate: Date, timeStr: string): Date {
  const [hStr, mStr] = timeStr.split(':');
  const hours = Number(hStr);
  const minutes = Number(mStr);
  const next = new Date(baseDate);
  if (Number.isFinite(hours) && Number.isFinite(minutes)) {
    next.setHours(hours, minutes, 0, 0);
  }
  return next;
}

function makeId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

function VoiceMicButton({
  value,
  onChange,
  label = 'Voice note',
}: {
  value: string;
  onChange: (next: string) => void;
  label?: string;
}) {
  const baseTextRef = useRef('');
  const { isListening, status, startListening, stopListening, isSupported } = useSpeechToText({
    onTranscript: (transcript) => {
      const base = baseTextRef.current.trim();
      const combined = base ? `${base} ${transcript}` : transcript;
      onChange(combined);
    },
  });

  if (isSupported === false) return null;

  const handleToggle = () => {
    if (isListening || status === 'activating') {
      stopListening();
    } else {
      baseTextRef.current = value;
      startListening();
    }
  };

  return (
    <Button
      type="button"
      variant={isListening ? 'destructive' : 'outline'}
      size="sm"
      onClick={handleToggle}
      disabled={isSupported === undefined}
      className={cn(
        'min-h-[38px] gap-1.5 text-xs font-semibold',
        !isListening && 'border-[#0c6b53]/40 text-[#0c6b53] hover:bg-[#eef5f2] dark:border-emerald-700 dark:text-emerald-300',
      )}
    >
      {isListening ? (
        <>
          <MicOff className="h-3.5 w-3.5 animate-pulse" />
          Stop dictating
        </>
      ) : (
        <>
          <Mic className="h-3.5 w-3.5" />
          {label}
        </>
      )}
    </Button>
  );
}

export function EmployeeWorkdayView({
  canSwitchToManagement = false,
  onSwitchToManagement,
}: EmployeeWorkdayViewProps) {
  const { user } = useAuth();
  const { toast } = useToast();
  const router = useRouter();

  const [today] = useState<Date>(() => new Date());
  const dateKey = useMemo(() => format(today, 'yyyy-MM-dd'), [today]);

  const [isLoading, setIsLoading] = useState(true);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [workerRecord, setWorkerRecord] = useState<Worker | null>(null);
  const [workOrders, setWorkOrders] = useState<WorkOrder[]>([]);
  const [jobVisits, setJobVisits] = useState<JobVisit[]>([]);
  const [orgTasks, setOrgTasks] = useState<TaskEvent[]>([]);
  const [contactsMap, setContactsMap] = useState<Record<string, Contact>>({});
  const [myTimeLogs, setMyTimeLogs] = useState<TimeLog[]>([]);

  // Active workday state persisted to localStorage
  const [activeWorkday, setActiveWorkday] = useState<ActiveWorkdayDraft | null>(null);

  // Pre-start controls
  const [selectedStartKey, setSelectedStartKey] = useState<string>('');
  const [customStartSiteName, setCustomStartSiteName] = useState('');
  const [customStartAddress, setCustomStartAddress] = useState('');
  const [showOtherOpenSites, setShowOtherOpenSites] = useState(false);

  // Modals
  const [inspectedSite, setInspectedSite] = useState<AssignedSiteItem | null>(null);
  const [isAddSiteOpen, setIsAddSiteOpen] = useState(false);
  const [addSiteSelection, setAddSiteSelection] = useState<string>(CUSTOM_SITE_OPTION);
  const [addCustomSiteName, setAddCustomSiteName] = useState('');
  const [addCustomSiteAddress, setAddCustomSiteAddress] = useState('');

  const [isAddNoteOpen, setIsAddNoteOpen] = useState(false);
  const [noteText, setNoteText] = useState('');
  const [isSavingNote, setIsSavingNote] = useState(false);

  const [issueSiteTarget, setIssueSiteTarget] = useState<AssignedSiteItem | null>(null);
  const [issueSummary, setIssueSummary] = useState('');
  const [isSavingIssue, setIsSavingIssue] = useState(false);

  // End Workday dialog
  const [isEndDialogOpen, setIsEndDialogOpen] = useState(false);
  const [recordedEndSnapshot, setRecordedEndSnapshot] = useState<Date | null>(null);
  const [endStartTimeStr, setEndStartTimeStr] = useState('07:30');
  const [endFinishTimeStr, setEndFinishTimeStr] = useState('16:00');
  const [endBreakMinutes, setEndBreakMinutes] = useState('0');
  const [endAdjustmentReason, setEndAdjustmentReason] = useState('');
  const [endClosingNote, setEndClosingNote] = useState('');
  const [isSubmittingWorkday, setIsSubmittingWorkday] = useState(false);
  const [updatingSiteKey, setUpdatingSiteKey] = useState<string | null>(null);

  // Returned-for-correction resubmission dialog
  const [correctingLog, setCorrectingLog] = useState<TimeLog | null>(null);
  const [fixStartTimeStr, setFixStartTimeStr] = useState('08:00');
  const [fixEndTimeStr, setFixEndTimeStr] = useState('16:00');
  const [fixBreakMinutes, setFixBreakMinutes] = useState('0');
  const [fixExplanation, setFixExplanation] = useState('');
  const [isResubmittingFix, setIsResubmittingFix] = useState(false);

  const persistDraft = useCallback((draft: ActiveWorkdayDraft | null) => {
    setActiveWorkday(draft);
    if (typeof window === 'undefined') return;
    try {
      if (draft) {
        window.localStorage.setItem(EMPLOYEE_WORKDAY_STORAGE_KEY, JSON.stringify(draft));
      } else {
        window.localStorage.removeItem(EMPLOYEE_WORKDAY_STORAGE_KEY);
      }
    } catch {
      // Ignore storage quota errors
    }
  }, []);

  const loadData = useCallback(async () => {
    if (!user) return;
    setIsLoading(true);
    try {
      const [userProf, workers, contacts, woRes, visitsRes, tasksRes, logsRes] = await Promise.all([
        getUserProfile(user.uid).catch(() => null),
        getWorkers().catch(() => [] as Worker[]),
        getContacts().catch(() => [] as Contact[]),
        getWorkOrders(user.uid).catch(() => [] as WorkOrder[]),
        getAllOrgJobVisits().catch(() => [] as JobVisit[]),
        getTasksForUser(user.uid).catch(() => [] as TaskEvent[]),
        getTimeLogs().catch(() => [] as TimeLog[]),
      ]);

      setProfile(userProf);
      const matchedWorker =
        workers.find((w) => w.email?.toLowerCase() === user.email?.toLowerCase()) ||
        workers.find((w) => w.id === user.uid) ||
        null;
      setWorkerRecord(matchedWorker);

      const cMap: Record<string, Contact> = {};
      contacts.forEach((c) => {
        cMap[c.id] = c;
      });
      setContactsMap(cMap);
      setWorkOrders(woRes);
      setJobVisits(visitsRes);
      setOrgTasks(tasksRes);

      const myWorkerIds = new Set(
        [user.uid, matchedWorker?.id, matchedWorker?.employeeNumber, userProf?.employeeNumber].filter(
          (v): v is string => typeof v === 'string' && v.trim().length > 0,
        ),
      );
      const mine = logsRes.filter((log) => {
        return (
          log.userId === user.uid ||
          myWorkerIds.has(log.workerId) ||
          (matchedWorker && log.workerName?.toLowerCase() === matchedWorker.name?.toLowerCase())
        );
      });
      setMyTimeLogs(mine);
    } catch (error) {
      console.error('EmployeeWorkdayView load error:', error);
      toast({
        variant: 'destructive',
        title: 'Could not load workday data',
        description: 'Please refresh or check your connection.',
      });
    } finally {
      setIsLoading(false);
    }
  }, [toast, user]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  // Restore any active workday draft for the signed-in user
  useEffect(() => {
    if (!user || typeof window === 'undefined') return;
    try {
      const raw = window.localStorage.getItem(EMPLOYEE_WORKDAY_STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as ActiveWorkdayDraft;
      if (parsed && parsed.userId === user.uid && parsed.startedAt && Array.isArray(parsed.siteVisits)) {
        setActiveWorkday(parsed);
      }
    } catch {
      // Ignore corrupt draft
    }
  }, [user]);

  const myIdentityIds = useMemo(() => {
    return Array.from(
      new Set(
        [user?.uid, workerRecord?.id, workerRecord?.employeeNumber, profile?.employeeNumber]
          .filter((id): id is string => typeof id === 'string' && id.trim().length > 0),
      ),
    );
  }, [profile?.employeeNumber, user?.uid, workerRecord?.employeeNumber, workerRecord?.id]);

  const todaySubmittedLogs = useMemo(
    () => myTimeLogs.filter((log) => log.startTime && isSameDay(new Date(log.startTime), today)),
    [myTimeLogs, today],
  );

  const returnedLogs = useMemo(
    () =>
      myTimeLogs
        .filter((log) => log.status === 'returned-for-correction')
        .sort((a, b) => new Date(b.startTime).getTime() - new Date(a.startTime).getTime()),
    [myTimeLogs],
  );

  // Build Today's Assigned Sites combining unified Ogeemo Tasks + legacy JobVisits + WorkOrders
  const { todaysSites, otherOpenSites } = useMemo(() => {
    const workOrderById = new Map<string, WorkOrder>();
    workOrders.forEach((wo) => workOrderById.set(wo.id, wo));

    const itemsToday: Omit<AssignedSiteItem, 'orderNumber'>[] = [];
    const otherOpen: Omit<AssignedSiteItem, 'orderNumber'>[] = [];
    const coveredWorkOrderIds = new Set<string>();
    const coveredTaskKeys = new Set<string>();

    // 1. Unified Ogeemo tasks assigned to this employee (single source of truth)
    for (const task of orgTasks) {
      const taskAssigneeIds = [
        ...(task.workerId ? [task.workerId] : []),
        ...(Array.isArray(task.assignedEmployeeIds) ? task.assignedEmployeeIds : []),
      ];
      const assignedToMe = taskAssigneeIds.some((id) => myIdentityIds.includes(id));
      if (!assignedToMe) continue;

      const wo = task.workOrderId ? workOrderById.get(task.workOrderId) ?? null : null;
      if (wo && (wo.status === 'cancelled' || wo.status === 'archived')) continue;

      const contactId = task.contactId || wo?.contactId || null;
      const contact = contactId ? contactsMap[contactId] ?? null : null;
      const isInternalWo = wo?.workType === 'internal';
      const siteName =
        task.locationName?.trim() ||
        (isInternalWo ? wo?.locationName?.trim() || 'Main yard' : '') ||
        wo?.companyName ||
        contact?.businessName ||
        contact?.name ||
        wo?.title ||
        'Field Work';
      const address =
        (wo?.locationName && wo.locationName.trim() !== siteName ? wo.locationName.trim() : '') ||
        formatContactAddress(contact) ||
        'Address not specified';

      const schedStart = task.start ? new Date(task.start) : null;
      const schedEnd = task.end ? new Date(task.end) : null;
      const entry: Omit<AssignedSiteItem, 'orderNumber'> = {
        key: `task:${task.id}`,
        source: 'task',
        routeOrder: typeof task.routeOrder === 'number' ? task.routeOrder : 9999,
        siteName,
        address,
        assignedWork: task.title || wo?.title || 'Assigned work',
        scheduledStart: schedStart,
        scheduledEnd: schedEnd,
        isCompleted: task.status === 'done',
        workOrder: wo,
        jobVisit: null,
        task,
        contact,
      };

      if (schedStart && isSameDay(schedStart, today)) {
        itemsToday.push(entry);
        coveredTaskKeys.add(task.id);
        if (wo) coveredWorkOrderIds.add(wo.id);
      } else if (task.status !== 'done' && (task.workOrderId || task.locationName)) {
        otherOpen.push(entry);
        if (wo) coveredWorkOrderIds.add(wo.id);
      }
    }

    // 2. Legacy Job visits scheduled for today assigned to this employee
    for (const visit of jobVisits) {
      if (visit.status === 'cancelled') continue;
      const wo = workOrderById.get(visit.workOrderId);
      if (!wo || wo.status === 'cancelled' || wo.status === 'archived') continue;
      if (coveredWorkOrderIds.has(wo.id)) continue;

      const assignedToMe =
        (visit.assignedEmployeeIds && visit.assignedEmployeeIds.some((id) => myIdentityIds.includes(id))) ||
        isWorkOrderAssignedToWorkerIds(wo, jobVisits, myIdentityIds);
      if (!assignedToMe) continue;

      const visitStart = visit.scheduledStart ? new Date(visit.scheduledStart) : null;
      if (visitStart && isSameDay(visitStart, today)) {
        const contact = wo.contactId ? contactsMap[wo.contactId] ?? null : null;
        const siteName =
          wo.workType === 'internal'
            ? wo.locationName?.trim() || 'Main yard'
            : wo.companyName || contact?.businessName || contact?.name || wo.title || 'Assigned Site';
        const address = wo.locationName?.trim() || formatContactAddress(contact) || 'Address not specified';
        itemsToday.push({
          key: `visit:${visit.id}`,
          source: 'visit',
          routeOrder: 9999,
          siteName,
          address,
          assignedWork: visit.title || wo.title || 'Assigned work',
          scheduledStart: visitStart,
          scheduledEnd: visit.scheduledEnd ? new Date(visit.scheduledEnd) : null,
          isCompleted: visit.status === 'completed' || wo.status === 'completed',
          workOrder: wo,
          jobVisit: visit,
          task: null,
          contact,
        });
        coveredWorkOrderIds.add(wo.id);
      }
    }

    // 3. Work orders assigned directly without separate tasks/visits already added
    for (const wo of workOrders) {
      if (wo.status === 'cancelled' || wo.status === 'archived') continue;
      if (coveredWorkOrderIds.has(wo.id)) continue;
      const assignedToMe = isWorkOrderAssignedToWorkerIds(wo, jobVisits, myIdentityIds);
      if (!assignedToMe) continue;

      const woVisits = jobVisits.filter((v) => v.workOrderId === wo.id && v.status !== 'cancelled');
      const primaryVisit = woVisits[0] ?? null;
      const schedStart = wo.scheduledStart
        ? new Date(wo.scheduledStart)
        : primaryVisit?.scheduledStart
          ? new Date(primaryVisit.scheduledStart)
          : null;
      const schedEnd = wo.scheduledEnd
        ? new Date(wo.scheduledEnd)
        : primaryVisit?.scheduledEnd
          ? new Date(primaryVisit.scheduledEnd)
          : null;
      const contact = wo.contactId ? contactsMap[wo.contactId] ?? null : null;
      const siteName =
        wo.workType === 'internal'
          ? wo.locationName?.trim() || 'Main yard'
          : wo.companyName || contact?.businessName || contact?.name || wo.title || 'Assigned Site';
      const address = wo.locationName?.trim() || formatContactAddress(contact) || 'Address not specified';

      const entry: Omit<AssignedSiteItem, 'orderNumber'> = {
        key: `wo:${wo.id}`,
        source: 'workOrder',
        routeOrder: 9999,
        siteName,
        address,
        assignedWork: wo.title || 'Assigned work',
        scheduledStart: schedStart,
        scheduledEnd: schedEnd,
        isCompleted: wo.status === 'completed',
        workOrder: wo,
        jobVisit: primaryVisit,
        task: null,
        contact,
      };

      if (schedStart && isSameDay(schedStart, today)) {
        itemsToday.push(entry);
      } else if (wo.status !== 'completed') {
        otherOpen.push(entry);
      }
    }

    const sortByRouteAndSchedule = (
      a: Omit<AssignedSiteItem, 'orderNumber'>,
      b: Omit<AssignedSiteItem, 'orderNumber'>,
    ) => {
      if (a.routeOrder !== b.routeOrder) return a.routeOrder - b.routeOrder;
      const aTime = a.scheduledStart ? a.scheduledStart.getTime() : Number.MAX_SAFE_INTEGER;
      const bTime = b.scheduledStart ? b.scheduledStart.getTime() : Number.MAX_SAFE_INTEGER;
      return aTime - bTime;
    };

    itemsToday.sort(sortByRouteAndSchedule);
    otherOpen.sort(sortByRouteAndSchedule);

    return {
      todaysSites: itemsToday.map((item, idx) => ({
        ...item,
        orderNumber: String(idx + 1).padStart(2, '0'),
      })),
      otherOpenSites: otherOpen.map((item, idx) => ({
        ...item,
        orderNumber: String(idx + 1).padStart(2, '0'),
      })),
    };
  }, [contactsMap, jobVisits, myIdentityIds, orgTasks, today, workOrders]);

  const displayedSites = useMemo(() => {
    if (todaysSites.length > 0 && !showOtherOpenSites) return todaysSites;
    if (todaysSites.length === 0 && otherOpenSites.length > 0) return otherOpenSites;
    if (showOtherOpenSites) {
      return [...todaysSites, ...otherOpenSites].map((s, idx) => ({
        ...s,
        orderNumber: String(idx + 1).padStart(2, '0'),
      }));
    }
    return todaysSites;
  }, [otherOpenSites, showOtherOpenSites, todaysSites]);

  // Default starting worksite selection
  useEffect(() => {
    if (activeWorkday) return;
    if (!selectedStartKey) {
      if (displayedSites.length > 0) {
        setSelectedStartKey(displayedSites[0].key);
      } else {
        setSelectedStartKey(CUSTOM_SITE_OPTION);
      }
    }
  }, [activeWorkday, displayedSites, selectedStartKey]);

  const currentVisitEntry = useMemo(() => {
    if (!activeWorkday) return null;
    return (
      activeWorkday.siteVisits.find((v) => v.id === activeWorkday.currentSiteVisitId) ||
      activeWorkday.siteVisits[activeWorkday.siteVisits.length - 1] ||
      null
    );
  }, [activeWorkday]);

  const completedSitesCount = useMemo(
    () => displayedSites.filter((s) => s.isCompleted).length,
    [displayedSites],
  );

  const unfinishedTodaySites = useMemo(
    () => displayedSites.filter((s) => !s.isCompleted),
    [displayedSites],
  );

  const displayName = profile?.displayName || workerRecord?.name || user?.displayName || 'Employee';

  const safelyAdvanceWorkOrder = useCallback(
    async (wo: WorkOrder, target: 'in_progress' | 'completed') => {
      if (!user) return;
      const status = (wo.status || 'pending') as 'pending' | 'scheduled' | 'in_progress' | 'completed' | 'cancelled';
      const steps = resolveWorkOrderStatusSteps(status, target);
      for (const step of steps) {
        await updateWorkOrderStatus(wo.id, step, user.uid);
      }
    },
    [user],
  );

  const handleStartWorkday = async () => {
    if (!user) return;
    let siteName = '';
    let address = '';
    let matchedSite: AssignedSiteItem | null = null;

    if (selectedStartKey === CUSTOM_SITE_OPTION) {
      siteName = customStartSiteName.trim();
      address = customStartAddress.trim();
      if (!siteName) {
        toast({
          variant: 'destructive',
          title: 'Enter a starting worksite',
          description: 'Please choose an assigned site or enter a worksite name before starting.',
        });
        return;
      }
    } else {
      matchedSite = displayedSites.find((s) => s.key === selectedStartKey) ?? null;
      if (!matchedSite) {
        toast({
          variant: 'destructive',
          title: 'Select a starting worksite',
          description: 'Choose a site from the dropdown or enter a custom location.',
        });
        return;
      }
      siteName = matchedSite.siteName;
      address = matchedSite.address !== 'Address not specified' ? matchedSite.address : '';
    }

    const nowIso = new Date().toISOString();
    const visitEntry: WorkdaySiteVisitEntry = {
      id: makeId('visit'),
      siteName,
      address: address || undefined,
      arrivedAt: nowIso,
      workOrderId: matchedSite?.workOrder?.id ?? null,
      jobVisitId: matchedSite?.jobVisit?.id ?? null,
      contactId: matchedSite?.workOrder?.contactId ?? matchedSite?.task?.contactId ?? null,
      assignedWork: matchedSite?.assignedWork,
    };

    const nextDraft: ActiveWorkdayDraft = {
      userId: user.uid,
      dateKey,
      startedAt: nowIso,
      currentSiteVisitId: visitEntry.id,
      siteVisits: [visitEntry],
      workNotes: [],
      reportedIssues: [],
    };
    persistDraft(nextDraft);

    if (matchedSite) {
      try {
        if (matchedSite.task && matchedSite.task.status === 'todo') {
          await updateTask(matchedSite.task.id, { status: 'inProgress' });
        }
        if (matchedSite.jobVisit && matchedSite.jobVisit.status === 'scheduled') {
          await updateJobVisit(matchedSite.jobVisit.id, { status: 'in_progress' });
        }
        if (matchedSite.workOrder && (matchedSite.workOrder.status === 'pending' || matchedSite.workOrder.status === 'scheduled')) {
          await safelyAdvanceWorkOrder(matchedSite.workOrder, 'in_progress');
        }
      } catch (err) {
        console.warn('Could not auto-advance site status on start workday:', err);
      }
    }

    toast({
      title: 'Workday started',
      description: `Checked in at ${siteName} at ${format(new Date(nowIso), 'h:mm a')}.`,
    });
  };

  const handleOpenAddSite = () => {
    const nextUnvisited = displayedSites.find(
      (s) =>
        !s.isCompleted &&
        !activeWorkday?.siteVisits.some(
          (v) =>
            (v.workOrderId && s.workOrder?.id && v.workOrderId === s.workOrder.id) ||
            v.siteName.toLowerCase() === s.siteName.toLowerCase(),
        ),
    );
    setAddSiteSelection(nextUnvisited ? nextUnvisited.key : CUSTOM_SITE_OPTION);
    setAddCustomSiteName('');
    setAddCustomSiteAddress('');
    setIsAddSiteOpen(true);
  };

  const handleConfirmAddSite = async () => {
    if (!activeWorkday) return;
    let siteName = '';
    let address = '';
    let matchedSite: AssignedSiteItem | null = null;

    if (addSiteSelection === CUSTOM_SITE_OPTION) {
      siteName = addCustomSiteName.trim();
      address = addCustomSiteAddress.trim();
      if (!siteName) {
        toast({
          variant: 'destructive',
          title: 'Worksite name required',
          description: 'Please enter the worksite name or select an assigned site.',
        });
        return;
      }
    } else {
      matchedSite = displayedSites.find((s) => s.key === addSiteSelection) ?? null;
      if (!matchedSite) return;
      siteName = matchedSite.siteName;
      address = matchedSite.address !== 'Address not specified' ? matchedSite.address : '';
    }

    const nowIso = new Date().toISOString();
    const newEntry: WorkdaySiteVisitEntry = {
      id: makeId('visit'),
      siteName,
      address: address || undefined,
      arrivedAt: nowIso,
      workOrderId: matchedSite?.workOrder?.id ?? null,
      jobVisitId: matchedSite?.jobVisit?.id ?? null,
      contactId: matchedSite?.workOrder?.contactId ?? matchedSite?.task?.contactId ?? null,
      assignedWork: matchedSite?.assignedWork,
    };

    persistDraft({
      ...activeWorkday,
      currentSiteVisitId: newEntry.id,
      siteVisits: [...activeWorkday.siteVisits, newEntry],
    });
    setIsAddSiteOpen(false);

    if (matchedSite) {
      try {
        if (matchedSite.task && matchedSite.task.status === 'todo') {
          await updateTask(matchedSite.task.id, { status: 'inProgress' });
        }
        if (matchedSite.jobVisit && matchedSite.jobVisit.status === 'scheduled') {
          await updateJobVisit(matchedSite.jobVisit.id, { status: 'in_progress' });
        }
        if (matchedSite.workOrder && (matchedSite.workOrder.status === 'pending' || matchedSite.workOrder.status === 'scheduled')) {
          await safelyAdvanceWorkOrder(matchedSite.workOrder, 'in_progress');
        }
      } catch (err) {
        console.warn('Could not update site status on worksite switch:', err);
      }
    }

    toast({
      title: 'Worksite logged',
      description: `Arrived at ${siteName} at ${format(new Date(nowIso), 'h:mm a')}.`,
    });
  };

  const handleMarkSiteCompleted = async (site: AssignedSiteItem) => {
    setUpdatingSiteKey(site.key);
    try {
      if (site.task) {
        await updateTask(site.task.id, { status: 'done' });
      }
      if (site.jobVisit) {
        await updateJobVisit(site.jobVisit.id, { status: 'completed' });
      }

      // If parent work order exists and all its tasks & visits are done, advance WO to completed
      if (site.workOrder && site.workOrder.status !== 'completed') {
        const siblingTasks = orgTasks.filter(
          (t) => t.workOrderId === site.workOrder!.id && t.id !== site.task?.id,
        );
        const siblingVisits = jobVisits.filter(
          (v) => v.workOrderId === site.workOrder!.id && v.status !== 'cancelled' && v.id !== site.jobVisit?.id,
        );
        const anyOpenTask = siblingTasks.some((t) => t.status !== 'done');
        const anyOpenVisit = siblingVisits.some((v) => v.status !== 'completed');
        if (!anyOpenTask && !anyOpenVisit) {
          await safelyAdvanceWorkOrder(site.workOrder, 'completed');
        }
      }

      // Record arrival in Site visits if completed directly
      if (
        activeWorkday &&
        !activeWorkday.siteVisits.some(
          (v) =>
            (v.jobVisitId && site.jobVisit?.id && v.jobVisitId === site.jobVisit.id) ||
            (v.workOrderId && site.workOrder?.id && v.workOrderId === site.workOrder.id) ||
            v.siteName.toLowerCase() === site.siteName.toLowerCase(),
        )
      ) {
        const entry: WorkdaySiteVisitEntry = {
          id: makeId('visit'),
          siteName: site.siteName,
          address: site.address !== 'Address not specified' ? site.address : undefined,
          arrivedAt: new Date().toISOString(),
          workOrderId: site.workOrder?.id ?? null,
          jobVisitId: site.jobVisit?.id ?? null,
          contactId: site.workOrder?.contactId ?? site.task?.contactId ?? null,
          assignedWork: site.assignedWork,
        };
        persistDraft({
          ...activeWorkday,
          siteVisits: [...activeWorkday.siteVisits, entry],
        });
      }

      await loadData();
      toast({
        title: 'Task completed',
        description: `${site.siteName} (${site.assignedWork}) marked complete.`,
      });
    } catch (error: any) {
      toast({
        variant: 'destructive',
        title: 'Could not mark complete',
        description: error?.message || 'Please try again.',
      });
    } finally {
      setUpdatingSiteKey(null);
    }
  };

  const handleSaveWorkNote = async () => {
    if (!activeWorkday) return;
    const trimmed = noteText.trim();
    if (!trimmed) {
      toast({
        variant: 'destructive',
        title: 'Enter a work note',
        description: 'Write or dictate a short note before saving.',
      });
      return;
    }

    setIsSavingNote(true);
    try {
      const nowIso = new Date().toISOString();
      const noteEntry: WorkdayNoteEntry = {
        id: makeId('note'),
        createdAt: nowIso,
        siteName: currentVisitEntry?.siteName,
        workOrderId: currentVisitEntry?.workOrderId ?? null,
        text: trimmed,
      };
      persistDraft({
        ...activeWorkday,
        workNotes: [...activeWorkday.workNotes, noteEntry],
      });

      if (currentVisitEntry?.workOrderId) {
        try {
          await appendWorkOrderFieldNote(
            currentVisitEntry.workOrderId,
            `[${format(new Date(nowIso), 'h:mm a')} · ${displayName}] ${trimmed}`,
          );
        } catch (err) {
          console.warn('Note saved to workday draft; could not append to work order:', err);
        }
      }

      setNoteText('');
      setIsAddNoteOpen(false);
      toast({
        title: 'Work note added',
        description: currentVisitEntry
          ? `Logged under ${currentVisitEntry.siteName}.`
          : 'Saved to your workday.',
      });
    } finally {
      setIsSavingNote(false);
    }
  };

  const handleSubmitIssue = async () => {
    if (!activeWorkday || !issueSiteTarget) return;
    const trimmed = issueSummary.trim();
    if (!trimmed) {
      toast({
        variant: 'destructive',
        title: 'Describe the issue',
        description: 'Write or dictate a short summary of the issue for management.',
      });
      return;
    }

    setIsSavingIssue(true);
    try {
      const nowIso = new Date().toISOString();
      const issueEntry: WorkdayIssueEntry = {
        id: makeId('issue'),
        createdAt: nowIso,
        siteName: issueSiteTarget.siteName,
        workOrderId: issueSiteTarget.workOrder?.id ?? null,
        jobVisitId: issueSiteTarget.jobVisit?.id ?? null,
        summary: trimmed,
      };

      persistDraft({
        ...activeWorkday,
        reportedIssues: [...activeWorkday.reportedIssues, issueEntry],
      });

      if (issueSiteTarget.task) {
        try {
          await updateTask(issueSiteTarget.task.id, { problemNote: trimmed });
        } catch (err) {
          console.warn('Could not write problemNote on task:', err);
        }
      }

      if (issueSiteTarget.workOrder) {
        try {
          await appendWorkOrderFieldNote(
            issueSiteTarget.workOrder.id,
            `[ISSUE · ${format(new Date(nowIso), 'h:mm a')} · ${displayName}] ${trimmed}`,
          );
        } catch (err) {
          console.warn('Issue logged to workday; could not append to work order:', err);
        }
      }

      setIssueSummary('');
      setIssueSiteTarget(null);
      toast({
        title: 'Issue reported to management',
        description: `Flagged on ${issueSiteTarget.siteName} and included on your timesheet.`,
      });
    } finally {
      setIsSavingIssue(false);
    }
  };

  const handleOpenEndDialog = () => {
    if (!activeWorkday) return;
    const startedDate = new Date(activeWorkday.startedAt);
    const now = new Date();
    setRecordedEndSnapshot(now);
    setEndStartTimeStr(toTimeInputValue(startedDate));
    setEndFinishTimeStr(toTimeInputValue(now));
    setEndBreakMinutes('0');
    setEndAdjustmentReason('');
    setEndClosingNote('');
    setIsEndDialogOpen(true);
  };

  const endReviewStats = useMemo(() => {
    if (!activeWorkday) {
      return { spanMinutes: 0, netMinutes: 0, valid: false, error: '', timeAdjusted: false };
    }
    const recordedStart = new Date(activeWorkday.startedAt);
    const recordedEnd = recordedEndSnapshot ?? new Date();
    const startDt = combineDateAndTime(recordedStart, endStartTimeStr);
    const endDt = combineDateAndTime(recordedStart, endFinishTimeStr);
    const spanMinutes = Math.round((endDt.getTime() - startDt.getTime()) / 60000);
    const breakMins = Math.max(0, Number(endBreakMinutes) || 0);

    const startChanged = toTimeInputValue(recordedStart) !== endStartTimeStr;
    const endChanged = toTimeInputValue(recordedEnd) !== endFinishTimeStr;
    const timeAdjusted = startChanged || endChanged;

    if (spanMinutes <= 0) {
      return {
        spanMinutes: 0,
        netMinutes: 0,
        valid: false,
        error: 'End time must be after start time.',
        timeAdjusted,
      };
    }
    const netMinutes = spanMinutes - breakMins;
    if (netMinutes < 1) {
      return {
        spanMinutes,
        netMinutes: 0,
        valid: false,
        error: 'Net workday duration must be at least 1 minute after break deduction.',
        timeAdjusted,
      };
    }
    return { spanMinutes, netMinutes, valid: true, error: '', timeAdjusted };
  }, [activeWorkday, endBreakMinutes, endFinishTimeStr, endStartTimeStr, recordedEndSnapshot]);

  const handleSubmitWorkday = async () => {
    if (!user || !activeWorkday) return;
    if (!endReviewStats.valid) {
      toast({
        variant: 'destructive',
        title: 'Check your workday times',
        description: endReviewStats.error,
      });
      return;
    }

    setIsSubmittingWorkday(true);
    try {
      const recordedStart = new Date(activeWorkday.startedAt);
      const recordedEnd = recordedEndSnapshot ?? new Date();
      const startTime = combineDateAndTime(recordedStart, endStartTimeStr);
      const endTime = combineDateAndTime(recordedStart, endFinishTimeStr);
      const breakMins = Math.max(0, Math.round(Number(endBreakMinutes) || 0));
      const spanSeconds = Math.max(60, Math.round((endTime.getTime() - startTime.getTime()) / 1000));
      const durationSeconds = Math.max(60, Math.min(spanSeconds, spanSeconds - breakMins * 60));

      const uniqueSites = activeWorkday.siteVisits.map((v) => v.siteName);
      const locationSummary =
        uniqueSites.length > 0 ? Array.from(new Set(uniqueSites)).join(' → ') : 'Field Workday';

      const firstLinkedVisit = activeWorkday.siteVisits.find((v) => v.workOrderId) || activeWorkday.siteVisits[0];
      const linkedContact = firstLinkedVisit?.contactId ? contactsMap[firstLinkedVisit.contactId] : null;
      const resolvedRate = resolveClientBillingRate(linkedContact ?? undefined, DEFAULT_BILLABLE_RATE);

      // Build structured workday activity rows for Management's Review timesheet screen
      const taskOutcomes: WorkdayTaskOutcomeEntry[] = [];
      const coveredSiteKeys = new Set<string>();

      for (const site of displayedSites) {
        const matchingNotes = activeWorkday.workNotes
          .filter(
            (n) =>
              (n.workOrderId && site.workOrder?.id && n.workOrderId === site.workOrder.id) ||
              (n.siteName && n.siteName.toLowerCase() === site.siteName.toLowerCase()),
          )
          .map((n) => n.text);
        const matchingIssues = activeWorkday.reportedIssues
          .filter(
            (i) =>
              (i.workOrderId && site.workOrder?.id && i.workOrderId === site.workOrder.id) ||
              i.siteName.toLowerCase() === site.siteName.toLowerCase(),
          )
          .map((i) => i.summary);

        const outcome: WorkdayTaskOutcomeEntry['outcome'] =
          matchingIssues.length > 0 ? 'issue' : site.isCompleted ? 'completed' : 'incomplete';

        taskOutcomes.push({
          id: makeId('out'),
          worksite: site.siteName,
          taskTitle: site.assignedWork,
          note: [...matchingNotes, ...matchingIssues].join(' · ') || undefined,
          outcome,
          taskId: site.task?.id ?? null,
          workOrderId: site.workOrder?.id ?? null,
        });
        coveredSiteKeys.add(site.siteName.toLowerCase());
      }

      // Include any extra custom sites visited that were not in displayedSites
      for (const visit of activeWorkday.siteVisits) {
        if (coveredSiteKeys.has(visit.siteName.toLowerCase())) continue;
        const matchingNotes = activeWorkday.workNotes
          .filter((n) => n.siteName?.toLowerCase() === visit.siteName.toLowerCase())
          .map((n) => n.text);
        taskOutcomes.push({
          id: makeId('out'),
          worksite: visit.siteName,
          taskTitle: visit.assignedWork || 'Field site visit',
          note: matchingNotes.join(' · ') || (visit.address ? `Arrived ${format(new Date(visit.arrivedAt), 'h:mm a')} · ${visit.address}` : `Arrived ${format(new Date(visit.arrivedAt), 'h:mm a')}`),
          outcome: 'completed',
          workOrderId: visit.workOrderId ?? null,
        });
        coveredSiteKeys.add(visit.siteName.toLowerCase());
      }

      const noteLines: string[] = [];
      if (activeWorkday.siteVisits.length > 0) {
        noteLines.push(
          'Site visits:\n' +
            activeWorkday.siteVisits
              .map(
                (v) =>
                  `• ${format(new Date(v.arrivedAt), 'h:mm a')} — ${v.siteName}${v.address ? ` (${v.address})` : ''}`,
              )
              .join('\n'),
        );
      }
      if (activeWorkday.workNotes.length > 0) {
        noteLines.push(
          'Work notes:\n' +
            activeWorkday.workNotes
              .map(
                (n) =>
                  `• [${format(new Date(n.createdAt), 'h:mm a')}${n.siteName ? ` · ${n.siteName}` : ''}] ${n.text}`,
              )
              .join('\n'),
        );
      }
      if (activeWorkday.reportedIssues.length > 0) {
        noteLines.push(
          'Reported issues:\n' +
            activeWorkday.reportedIssues
              .map(
                (i) =>
                  `• [${format(new Date(i.createdAt), 'h:mm a')} · ${i.siteName}] ${i.summary}`,
              )
              .join('\n'),
        );
      }
      if (breakMins > 0) {
        noteLines.push(`Unpaid break deducted: ${breakMins} min`);
      }
      if (endClosingNote.trim()) {
        noteLines.push(`Closing note: ${endClosingNote.trim()}`);
      }

      const changeHistory: TimesheetChangeEntry[] = [
        {
          id: makeId('chg'),
          changedAt: new Date().toISOString(),
          changedBy: displayName,
          changedByRole: 'employee',
          summary: endReviewStats.timeAdjusted
            ? `Submitted workday with adjusted times (${format(startTime, 'h:mm a')} – ${format(endTime, 'h:mm a')}, ${breakMins} min break)`
            : `Submitted workday (${format(startTime, 'h:mm a')} – ${format(endTime, 'h:mm a')}, ${breakMins} min break)`,
          reason: endAdjustmentReason.trim() || undefined,
        },
      ];

      await addTimeLog({
        workerId: workerRecord?.id || user.uid,
        workerName: displayName,
        contactId: firstLinkedVisit?.contactId ?? null,
        contactName: linkedContact?.businessName || linkedContact?.name || firstLinkedVisit?.siteName || null,
        workOrderId: firstLinkedVisit?.workOrderId ?? null,
        jobVisitId: firstLinkedVisit?.jobVisitId ?? null,
        startTime,
        endTime,
        recordedStartTime: recordedStart,
        recordedEndTime: recordedEnd,
        durationSeconds,
        location: locationSummary,
        subject: `Field Workday (${activeWorkday.siteVisits.length} ${activeWorkday.siteVisits.length === 1 ? 'site' : 'sites'})`,
        notes: noteLines.join('\n\n') || 'Employee workday timesheet.',
        userId: user.uid,
        status: 'unprocessed',
        isBillable: true,
        billableRate: resolvedRate,
        workdaySource: 'employee-workday',
        siteVisits: activeWorkday.siteVisits,
        workNotes: activeWorkday.workNotes,
        reportedIssues: activeWorkday.reportedIssues,
        breakMinutes: breakMins,
        employeeAdjustmentReason: endAdjustmentReason.trim() || undefined,
        taskOutcomes,
        changeHistory,
      });

      persistDraft(null);
      setIsEndDialogOpen(false);
      await loadData();

      toast({
        title: 'Workday submitted to management',
        description: `Saved ${formatNetWorkTime(durationSeconds)} (${format(startTime, 'h:mm a')} – ${format(endTime, 'h:mm a')}) for management review.`,
      });
    } catch (error: any) {
      console.error('Submit workday error:', error);
      toast({
        variant: 'destructive',
        title: 'Could not submit workday',
        description: error?.message || 'Please check your times and try again.',
      });
    } finally {
      setIsSubmittingWorkday(false);
    }
  };

  const handleOpenFixReturned = (log: TimeLog) => {
    setCorrectingLog(log);
    setFixStartTimeStr(toTimeInputValue(new Date(log.startTime)));
    setFixEndTimeStr(toTimeInputValue(new Date(log.endTime)));
    setFixBreakMinutes(String(log.breakMinutes ?? 0));
    setFixExplanation(log.employeeAdjustmentReason || '');
  };

  const handleResubmitReturned = async () => {
    if (!correctingLog) return;
    if (!fixExplanation.trim()) {
      toast({
        variant: 'destructive',
        title: 'Explanation required',
        description: 'Please explain the correction before resubmitting to management.',
      });
      return;
    }

    const baseDate = new Date(correctingLog.startTime);
    const nextStart = combineDateAndTime(baseDate, fixStartTimeStr);
    const nextEnd = combineDateAndTime(baseDate, fixEndTimeStr);
    const breakMins = Math.max(0, Math.round(Number(fixBreakMinutes) || 0));
    const spanSeconds = Math.round((nextEnd.getTime() - nextStart.getTime()) / 1000);
    if (spanSeconds < 60) {
      toast({
        variant: 'destructive',
        title: 'Invalid time range',
        description: 'End time must be after start time.',
      });
      return;
    }
    const durationSeconds = spanSeconds - breakMins * 60;
    if (durationSeconds < 60) {
      toast({
        variant: 'destructive',
        title: 'Break exceeds workday length',
        description: 'Net duration must be at least 1 minute.',
      });
      return;
    }

    setIsResubmittingFix(true);
    try {
      const nextHistory: TimesheetChangeEntry[] = [
        ...(correctingLog.changeHistory || []),
        {
          id: makeId('chg'),
          changedAt: new Date().toISOString(),
          changedBy: displayName,
          changedByRole: 'employee',
          summary: `Corrected & resubmitted (${format(nextStart, 'h:mm a')} – ${format(nextEnd, 'h:mm a')}, ${breakMins} min break)`,
          reason: fixExplanation.trim(),
        },
      ];

      await updateTimeLog(correctingLog.id, {
        startTime: nextStart,
        endTime: nextEnd,
        durationSeconds,
        breakMinutes: breakMins,
        status: 'unprocessed',
        employeeAdjustmentReason: fixExplanation.trim(),
        returnedReason: '',
        changeHistory: nextHistory,
      });

      setCorrectingLog(null);
      await loadData();
      toast({
        title: 'Timesheet resubmitted',
        description: 'Your corrected timesheet has been sent back to management for review.',
      });
    } catch (error: any) {
      toast({
        variant: 'destructive',
        title: 'Could not resubmit timesheet',
        description: error?.message || 'Please try again.',
      });
    } finally {
      setIsResubmittingFix(false);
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
      {/* Top Bar */}
      <header className="sticky top-0 z-20 border-b border-slate-200/80 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur-xs">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <Logo />
          </div>

          <div className="flex flex-wrap items-center gap-3 text-sm">
            <span className="text-slate-500 dark:text-slate-400 font-medium">Field App</span>
            <span className="h-4 w-px bg-slate-200 dark:bg-slate-700" aria-hidden="true" />
            <span className="font-semibold text-[#0c6b53] dark:text-emerald-400">{displayName}</span>

            {canSwitchToManagement && onSwitchToManagement && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={onSwitchToManagement}
                className="ml-1 min-h-[36px] border-[#0c6b53]/30 text-[#0c6b53] hover:bg-[#eef5f2] dark:border-emerald-700 dark:text-emerald-300 dark:hover:bg-emerald-950/50"
              >
                <Briefcase className="mr-1.5 h-3.5 w-3.5" />
                Management
              </Button>
            )}

            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => router.push('/action-manager')}
              className="min-h-[36px] text-slate-600 dark:text-slate-300"
            >
              <OgeemoIcon name="my-menu" className="mr-1.5 h-4 w-4" />
              Hub
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 space-y-5 px-4 py-6 sm:px-6 sm:py-8">
        {/* Returned-for-Correction Alert Banner */}
        {returnedLogs.length > 0 && (
          <section className="rounded-xl border border-amber-300/90 dark:border-amber-800 bg-[#fff9ec] dark:bg-amber-950/35 p-4 sm:p-5 space-y-3">
            <div className="flex items-start gap-3">
              <RotateCcw className="mt-0.5 h-5 w-5 shrink-0 text-amber-700 dark:text-amber-400" />
              <div className="min-w-0 flex-1 space-y-1">
                <h2 className="text-sm sm:text-base font-bold text-amber-900 dark:text-amber-200">
                  Timesheet returned for correction ({returnedLogs.length})
                </h2>
                <p className="text-xs sm:text-sm text-amber-800/90 dark:text-amber-300/90">
                  Management asked for an update before payroll approval. Review the note and resubmit below.
                </p>
              </div>
            </div>
            <div className="space-y-2">
              {returnedLogs.map((log) => (
                <div
                  key={log.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-200/80 dark:border-amber-800/70 bg-white dark:bg-slate-900 px-4 py-3"
                >
                  <div className="min-w-0 space-y-0.5">
                    <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {format(new Date(log.startTime), 'EEE, MMM d, yyyy')} ·{' '}
                      <span className="tabular-nums font-normal text-slate-600 dark:text-slate-300">
                        {format(new Date(log.startTime), 'h:mm a')} – {format(new Date(log.endTime), 'h:mm a')}
                      </span>
                    </p>
                    {log.returnedReason && (
                      <p className="text-xs sm:text-sm text-amber-900 dark:text-amber-300">
                        <strong>Manager note:</strong> {log.returnedReason}
                      </p>
                    )}
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => handleOpenFixReturned(log)}
                    className="min-h-[40px] bg-amber-600 hover:bg-amber-700 text-white font-semibold"
                  >
                    Fix &amp; resubmit
                  </Button>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Workday Header Row */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#0c6b53] dark:text-emerald-400">
                My Workday
              </h1>
              <Popover>
                <PopoverTrigger asChild>
                  <button
                    type="button"
                    aria-label="About Employee Field App"
                    title="How to use My Workday"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-full transition-transform hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0c6b53]/50"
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
                    <h2 className="font-semibold text-slate-900 dark:text-slate-100">About My Workday</h2>
                  </div>
                  <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                    <strong className="font-medium text-slate-800 dark:text-slate-100">My Workday</strong> is your daily field attendance and task log—no individual job timers needed.
                  </p>
                  <ol className="list-decimal space-y-1.5 pl-4 text-slate-600 dark:text-slate-300 leading-relaxed">
                    <li>Pick your starting worksite (or type a custom location) and tap <strong>Start workday</strong>.</li>
                    <li>Move between sites with <strong>+ Add worksite</strong> and dictate work notes or issues hands-free using voice-to-text.</li>
                    <li>Tap <strong>Mark complete</strong> as you finish assigned tasks—unfinished items are highlighted before you sign out.</li>
                    <li>Tap <strong>End workday</strong> to review times, enter any unpaid break, explain adjustments, and submit your timesheet to management.</li>
                  </ol>
                </PopoverContent>
              </Popover>
            </div>
            <p className="mt-1 text-sm sm:text-base text-slate-600 dark:text-slate-400">
              {format(today, 'EEEE, MMMM d, yyyy')}
            </p>
          </div>

          <div className="flex items-center gap-3.5">
            {!activeWorkday ? (
              <span className="text-sm sm:text-base font-medium text-slate-500 dark:text-slate-400">
                Not started
              </span>
            ) : (
              <>
                <span className="text-sm sm:text-base font-medium text-slate-600 dark:text-slate-300 tabular-nums">
                  Started at {format(new Date(activeWorkday.startedAt), 'h:mm a')}
                </span>
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleOpenEndDialog}
                  className="min-h-[44px] rounded-lg border-[#0c6b53] px-5 font-semibold text-[#0c6b53] hover:bg-[#eef5f2] dark:border-emerald-500 dark:text-emerald-300 dark:hover:bg-emerald-950/50"
                >
                  End workday
                </Button>
              </>
            )}
          </div>
        </div>

        {/* PRE-START: Starting Worksite Card */}
        {!activeWorkday ? (
          <section className="rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
            <div className="flex flex-col gap-4 md:flex-row md:items-start">
              <div className="md:w-44 md:pt-2.5 shrink-0">
                <Label htmlFor="starting-worksite-select" className="text-base font-semibold text-slate-800 dark:text-slate-100">
                  Starting worksite
                </Label>
              </div>

              <div className="flex-1 space-y-2">
                <Select value={selectedStartKey} onValueChange={setSelectedStartKey}>
                  <SelectTrigger
                    id="starting-worksite-select"
                    className="min-h-[44px] rounded-lg border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-base text-slate-900 dark:text-slate-100"
                  >
                    <SelectValue placeholder="Choose starting worksite" />
                  </SelectTrigger>
                  <SelectContent>
                    {displayedSites.map((site) => (
                      <SelectItem key={site.key} value={site.key}>
                        {site.siteName}
                        {site.address && site.address !== 'Address not specified' ? ` · ${site.address}` : ''}
                      </SelectItem>
                    ))}
                    <SelectItem value={CUSTOM_SITE_OPTION}>
                      Enter a custom worksite location…
                    </SelectItem>
                  </SelectContent>
                </Select>

                {selectedStartKey === CUSTOM_SITE_OPTION ? (
                  <div className="grid grid-cols-1 gap-2.5 pt-1 sm:grid-cols-2">
                    <Input
                      value={customStartSiteName}
                      onChange={(e) => setCustomStartSiteName(e.target.value)}
                      placeholder="Worksite or client name (e.g. Main yard)"
                      className="min-h-[44px]"
                    />
                    <Input
                      value={customStartAddress}
                      onChange={(e) => setCustomStartAddress(e.target.value)}
                      placeholder="Street address (optional)"
                      className="min-h-[44px]"
                    />
                  </div>
                ) : (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Change or enter a location
                  </p>
                )}
              </div>

              <div className="shrink-0">
                <Button
                  type="button"
                  onClick={() => void handleStartWorkday()}
                  className="min-h-[44px] w-full md:w-auto rounded-lg bg-[#0c6b53] px-7 text-base font-semibold text-white hover:bg-[#095541] shadow-xs"
                >
                  Start workday
                </Button>
              </div>
            </div>
          </section>
        ) : (
          /* ACTIVE: Mint Current Worksite Banner */
          <section className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#cde6dc] dark:border-emerald-800/70 bg-[#e9f5f0] dark:bg-emerald-950/35 px-5 py-3.5 shadow-[0_1px_2px_rgba(12,107,83,0.05)]">
            <div className="flex flex-wrap items-center gap-3 min-w-0">
              <span className="text-sm sm:text-base font-bold text-[#0c6b53] dark:text-emerald-400 shrink-0">
                Current worksite
              </span>
              <span className="hidden sm:inline-block h-5 w-px bg-[#b8dacd] dark:bg-emerald-800" aria-hidden="true" />
              <span className="text-sm sm:text-base font-medium text-slate-800 dark:text-slate-100 truncate">
                {currentVisitEntry
                  ? `${currentVisitEntry.siteName}${currentVisitEntry.address ? ` · ${currentVisitEntry.address}` : ''}`
                  : 'Active workday'}
              </span>
            </div>

            <Button
              type="button"
              onClick={handleOpenAddSite}
              className="min-h-[44px] rounded-lg bg-[#0c6b53] px-4 font-semibold text-white hover:bg-[#095541] shadow-xs"
            >
              <Plus className="mr-1.5 h-4 w-4" />
              Add worksite
            </Button>
          </section>
        )}

        {/* Today's Assigned Sites Card */}
        <section className="rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.04)] overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 px-5 pt-5 pb-3">
            <h2 className="text-xl font-bold tracking-tight text-[#0c6b53] dark:text-emerald-400">
              Today&apos;s assigned sites
            </h2>
            <div className="flex items-center gap-3">
              {activeWorkday && displayedSites.length > 0 && (
                <span className="text-sm font-medium text-slate-600 dark:text-slate-400 tabular-nums">
                  {completedSitesCount} of {displayedSites.length} completed
                </span>
              )}
              {todaysSites.length > 0 && otherOpenSites.length > 0 && (
                <button
                  type="button"
                  onClick={() => setShowOtherOpenSites((prev) => !prev)}
                  className="text-xs font-medium text-[#0c6b53] hover:underline dark:text-emerald-400"
                >
                  {showOtherOpenSites ? 'Show today only' : `+${otherOpenSites.length} other open`}
                </button>
              )}
            </div>
          </div>

          {displayedSites.length === 0 ? (
            <div className="px-5 pb-6 pt-2 text-sm text-slate-500 dark:text-slate-400">
              <div className="rounded-lg border border-dashed border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 p-5 text-center space-y-1.5">
                <p className="font-medium text-slate-700 dark:text-slate-200">
                  No preassigned sites scheduled for you today.
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Enter your starting worksite above and tap <strong>Start workday</strong> to log sites, notes, and hours as you go.
                </p>
              </div>
            </div>
          ) : (
            <div className="px-5 pb-4">
              {/* Column Header Row */}
              <div
                className={cn(
                  'hidden sm:grid items-center gap-4 border-b border-slate-200 dark:border-slate-800 pb-2.5 text-xs font-semibold text-slate-500 dark:text-slate-400',
                  activeWorkday
                    ? 'grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1.25fr)]'
                    : 'grid-cols-[44px_minmax(0,1.4fr)_minmax(0,1fr)_110px_24px]',
                )}
              >
                {!activeWorkday && <span />}
                <span>Site / Location</span>
                <span>Assigned work</span>
                <span>{activeWorkday ? 'Status' : 'Scheduled'}</span>
                {!activeWorkday && <span />}
              </div>

              {/* Site Rows */}
              <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {displayedSites.map((site, idx) => {
                  const isFirstSitePreStart =
                    !activeWorkday && (selectedStartKey === site.key || (!selectedStartKey && idx === 0));
                  const isCurrentActiveSite =
                    Boolean(activeWorkday) &&
                    Boolean(currentVisitEntry) &&
                    ((currentVisitEntry?.jobVisitId && site.jobVisit?.id && currentVisitEntry.jobVisitId === site.jobVisit.id) ||
                      (currentVisitEntry?.workOrderId && site.workOrder?.id && currentVisitEntry.workOrderId === site.workOrder.id) ||
                      currentVisitEntry?.siteName.toLowerCase() === site.siteName.toLowerCase());
                  const siteIssues =
                    activeWorkday?.reportedIssues.filter(
                      (i) =>
                        (i.workOrderId && site.workOrder?.id && i.workOrderId === site.workOrder.id) ||
                        i.siteName.toLowerCase() === site.siteName.toLowerCase(),
                    ) ?? [];

                  if (!activeWorkday) {
                    return (
                      <button
                        key={site.key}
                        type="button"
                        onClick={() => setInspectedSite(site)}
                        className="group relative flex w-full flex-col sm:grid sm:grid-cols-[44px_minmax(0,1.4fr)_minmax(0,1fr)_110px_24px] items-start sm:items-center gap-2 sm:gap-4 py-4 text-left transition-colors hover:bg-slate-50/70 dark:hover:bg-slate-800/30 rounded-lg px-2 -mx-2"
                      >
                        {isFirstSitePreStart && (
                          <span
                            className="absolute left-0 top-3 bottom-3 w-1 rounded-full bg-[#0c6b53] dark:bg-emerald-400"
                            aria-hidden="true"
                          />
                        )}

                        <span className="pl-2 text-base font-medium text-slate-500 dark:text-slate-400 tabular-nums">
                          {site.orderNumber}
                        </span>

                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-base font-semibold text-slate-900 dark:text-slate-100">
                              {site.siteName}
                            </span>
                            {isFirstSitePreStart && (
                              <span className="rounded-md bg-[#e9f5f0] dark:bg-emerald-950/70 px-2 py-0.5 text-xs font-semibold text-[#0c6b53] dark:text-emerald-300">
                                First site
                              </span>
                            )}
                          </div>
                          <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400 truncate">
                            {site.address}
                          </p>
                        </div>

                        <div className="text-sm sm:text-base text-slate-700 dark:text-slate-200">
                          {site.assignedWork}
                        </div>

                        <div className="text-sm sm:text-base font-medium text-slate-800 dark:text-slate-200 tabular-nums">
                          {site.scheduledStart ? format(site.scheduledStart, 'h:mm a') : 'Flexible'}
                        </div>

                        <div className="hidden sm:flex justify-end text-slate-400 group-hover:text-[#0c6b53] transition-colors">
                          <ChevronRight className="h-4 w-4" />
                        </div>
                      </button>
                    );
                  }

                  // ACTIVE WORKDAY ROW
                  return (
                    <div
                      key={site.key}
                      className="relative flex flex-col sm:grid sm:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1.25fr)] items-start sm:items-center gap-3 sm:gap-4 py-4 px-2 -mx-2"
                    >
                      {isCurrentActiveSite && (
                        <span
                          className="absolute left-0 top-3 bottom-3 w-1 rounded-full bg-[#0c6b53] dark:bg-emerald-400"
                          aria-hidden="true"
                        />
                      )}

                      <button
                        type="button"
                        onClick={() => setInspectedSite(site)}
                        className="min-w-0 pl-2 text-left hover:opacity-80 transition-opacity"
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-base font-semibold text-slate-900 dark:text-slate-100">
                            {site.siteName}
                          </span>
                          {siteIssues.length > 0 && (
                            <span className="inline-flex items-center gap-1 rounded-md bg-amber-50 dark:bg-amber-950/60 px-2 py-0.5 text-xs font-semibold text-amber-700 dark:text-amber-300 border border-amber-200/80 dark:border-amber-800">
                              <AlertTriangle className="h-3 w-3" />
                              {siteIssues.length} {siteIssues.length === 1 ? 'issue' : 'issues'}
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400 truncate">
                          {site.address}
                        </p>
                      </button>

                      <div className="pl-2 sm:pl-0 text-sm sm:text-base text-slate-700 dark:text-slate-200">
                        {site.assignedWork}
                      </div>

                      <div className="flex flex-wrap items-center gap-3 pl-2 sm:pl-0 w-full sm:w-auto sm:justify-between">
                        {site.isCompleted ? (
                          <span className="inline-flex items-center gap-1.5 text-sm sm:text-base font-semibold text-[#0c6b53] dark:text-emerald-400">
                            Completed
                            <Check className="h-4 w-4 stroke-[2.5]" />
                          </span>
                        ) : (
                          <>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              disabled={updatingSiteKey === site.key}
                              onClick={() => void handleMarkSiteCompleted(site)}
                              className="min-h-[40px] rounded-lg border-slate-300 dark:border-slate-700 px-3 text-xs font-semibold text-slate-700 hover:border-[#0c6b53] hover:bg-[#eef5f2] hover:text-[#0c6b53] dark:text-slate-200 dark:hover:bg-emerald-950/40"
                            >
                              {updatingSiteKey === site.key ? (
                                <LoaderCircle className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <CheckCircle2 className="mr-1.5 h-3.5 w-3.5 text-[#0c6b53]" />
                              )}
                              Mark complete
                            </Button>

                            <button
                              type="button"
                              onClick={() => {
                                setIssueSiteTarget(site);
                                setIssueSummary('');
                              }}
                              className="inline-flex min-h-[40px] items-center gap-0.5 text-sm font-medium text-[#0c6b53] underline underline-offset-4 hover:text-[#095541] dark:text-emerald-400"
                            >
                              Report issue
                              <ChevronRight className="h-4 w-4" />
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </section>

        {/* ACTIVE: Site Visits & Work Notes Card */}
        {activeWorkday && (
          <section className="rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.04)] overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 px-5 pt-5 pb-3 border-b border-slate-100 dark:border-slate-800">
              <h2 className="text-xl font-bold tracking-tight text-[#0c6b53] dark:text-emerald-400">
                Site visits
              </h2>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setNoteText('');
                  setIsAddNoteOpen(true);
                }}
                className="min-h-[42px] rounded-lg border-[#0c6b53] px-4 font-semibold text-[#0c6b53] hover:bg-[#eef5f2] dark:border-emerald-500 dark:text-emerald-300 dark:hover:bg-emerald-950/50"
              >
                <Plus className="mr-1.5 h-4 w-4" />
                Add work note
              </Button>
            </div>

            <div className="divide-y divide-slate-100 dark:divide-slate-800/80 px-5">
              {activeWorkday.siteVisits.map((visit) => (
                <div key={visit.id} className="flex flex-wrap items-baseline gap-4 py-3.5">
                  <span className="w-24 shrink-0 text-sm sm:text-base font-bold text-[#0c6b53] dark:text-emerald-400 tabular-nums">
                    {format(new Date(visit.arrivedAt), 'h:mm a')}
                  </span>
                  <div className="min-w-0 flex-1">
                    <span className="text-sm sm:text-base font-medium text-slate-900 dark:text-slate-100">
                      {visit.siteName}
                    </span>
                    {visit.address && (
                      <span className="ml-2 text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                        · {visit.address}
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>

            {(activeWorkday.workNotes.length > 0 || activeWorkday.reportedIssues.length > 0) && (
              <div className="border-t border-slate-100 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/40 px-5 py-4 space-y-3">
                {activeWorkday.reportedIssues.length > 0 && (
                  <div className="space-y-1.5">
                    <p className="text-xs font-semibold uppercase tracking-wide text-amber-700 dark:text-amber-400">
                      Reported issues ({activeWorkday.reportedIssues.length})
                    </p>
                    <div className="space-y-1.5">
                      {activeWorkday.reportedIssues.map((issue) => (
                        <div
                          key={issue.id}
                          className="flex items-start gap-2.5 rounded-lg border border-amber-200/80 dark:border-amber-800/70 bg-amber-50/70 dark:bg-amber-950/30 px-3 py-2 text-sm"
                        >
                          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                          <div className="min-w-0">
                            <span className="font-semibold text-amber-900 dark:text-amber-200">
                              {format(new Date(issue.createdAt), 'h:mm a')} · {issue.siteName}:
                            </span>{' '}
                            <span className="text-amber-800 dark:text-amber-300">{issue.summary}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {activeWorkday.workNotes.length > 0 && (
                  <div className="space-y-1.5">
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                      Work notes ({activeWorkday.workNotes.length})
                    </p>
                    <div className="space-y-1.5">
                      {activeWorkday.workNotes.map((note) => (
                        <div
                          key={note.id}
                          className="flex items-start gap-2.5 rounded-lg border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
                        >
                          <NotebookPen className="mt-0.5 h-4 w-4 shrink-0 text-[#0c6b53] dark:text-emerald-400" />
                          <div className="min-w-0">
                            <span className="font-semibold text-slate-800 dark:text-slate-200">
                              {format(new Date(note.createdAt), 'h:mm a')}
                              {note.siteName ? ` · ${note.siteName}` : ''}:
                            </span>{' '}
                            <span className="text-slate-600 dark:text-slate-300">{note.text}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </section>
        )}

        {/* Submitted Today Confirmation Card */}
        {!activeWorkday && todaySubmittedLogs.length > 0 && (
          <section className="rounded-xl border border-[#cde6dc] dark:border-emerald-800/70 bg-[#eef5f2]/70 dark:bg-emerald-950/25 p-5 space-y-3">
            <div className="flex items-center gap-2 text-[#0c6b53] dark:text-emerald-400">
              <CheckCircle2 className="h-5 w-5" />
              <h2 className="text-base font-bold">Submitted today ({todaySubmittedLogs.length})</h2>
            </div>
            <div className="space-y-2">
              {todaySubmittedLogs.map((log) => (
                <div
                  key={log.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-3 text-sm"
                >
                  <div>
                    <p className="font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                      {format(new Date(log.startTime), 'h:mm a')} – {format(new Date(log.endTime), 'h:mm a')}
                      {log.breakMinutes ? ` (${log.breakMinutes} min break)` : ''}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {log.location || log.subject || 'Field Workday'}
                    </p>
                  </div>
                  <div className="text-right">
                    <span className="font-bold text-[#0c6b53] dark:text-emerald-400 tabular-nums">
                      {formatNetWorkTime(log.durationSeconds)}
                    </span>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {log.status === 'ready-for-payroll' || log.status === 'processed'
                        ? 'Approved for payroll'
                        : log.status === 'returned-for-correction'
                          ? 'Returned for correction'
                          : 'Pending review'}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}
      </main>

      {/* Site Details Inspection Dialog */}
      <Dialog open={Boolean(inspectedSite)} onOpenChange={(open) => !open && setInspectedSite(null)}>
        <DialogContent className="sm:max-w-md">
          {inspectedSite && (
            <>
              <DialogHeader>
                <DialogTitle className="text-[#0c6b53] dark:text-emerald-400">
                  {inspectedSite.siteName}
                </DialogTitle>
                <DialogDescription>{inspectedSite.assignedWork}</DialogDescription>
              </DialogHeader>

              <div className="space-y-3 text-sm">
                <div className="flex items-start gap-2.5 rounded-lg bg-slate-50 dark:bg-slate-900/60 p-3 border border-slate-200/70 dark:border-slate-800">
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#0c6b53]" />
                  <div className="min-w-0 flex-1">
                    <p className="font-medium text-slate-900 dark:text-slate-100">{inspectedSite.address}</p>
                    {inspectedSite.address && inspectedSite.address !== 'Address not specified' && (
                      <a
                        href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(inspectedSite.address)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-[#0c6b53] hover:underline"
                      >
                        Open in Google Maps <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                  </div>
                </div>

                {inspectedSite.scheduledStart && (
                  <div className="flex items-center gap-2.5 text-slate-600 dark:text-slate-300">
                    <Clock className="h-4 w-4 text-slate-400" />
                    <span>
                      Scheduled: <strong>{format(inspectedSite.scheduledStart, 'h:mm a')}</strong>
                      {inspectedSite.scheduledEnd ? ` – ${format(inspectedSite.scheduledEnd, 'h:mm a')}` : ''}
                    </span>
                  </div>
                )}

                {(inspectedSite.contact?.cellPhone || inspectedSite.contact?.businessPhone) && (
                  <div className="flex items-center gap-2.5 text-slate-600 dark:text-slate-300">
                    <Phone className="h-4 w-4 text-slate-400" />
                    <a
                      href={`tel:${inspectedSite.contact.cellPhone || inspectedSite.contact.businessPhone}`}
                      className="font-medium text-[#0c6b53] hover:underline"
                    >
                      {inspectedSite.contact.cellPhone || inspectedSite.contact.businessPhone}
                    </a>
                  </div>
                )}

                {inspectedSite.workOrder?.accessNotes && (
                  <div className="rounded-lg border border-amber-200/80 bg-amber-50/70 dark:border-amber-900 dark:bg-amber-950/30 p-3">
                    <p className="text-xs font-semibold uppercase tracking-wide text-amber-800 dark:text-amber-300">
                      Site Access Notes
                    </p>
                    <p className="mt-1 text-slate-700 dark:text-slate-200 whitespace-pre-wrap">
                      {inspectedSite.workOrder.accessNotes}
                    </p>
                  </div>
                )}

                {(inspectedSite.task?.notes || inspectedSite.workOrder?.notes) && (
                  <div className="rounded-lg border border-slate-200/80 dark:border-slate-800 p-3">
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Work Instructions
                    </p>
                    <p className="mt-1 text-slate-700 dark:text-slate-200 whitespace-pre-wrap">
                      {inspectedSite.task?.notes || inspectedSite.workOrder?.notes}
                    </p>
                  </div>
                )}
              </div>

              <DialogFooter className="gap-2 sm:gap-0">
                {!activeWorkday && (
                  <Button
                    type="button"
                    className="min-h-[42px] bg-[#0c6b53] hover:bg-[#095541] text-white"
                    onClick={() => {
                      setSelectedStartKey(inspectedSite.key);
                      setInspectedSite(null);
                    }}
                  >
                    Set as starting worksite
                  </Button>
                )}
                <Button type="button" variant="outline" className="min-h-[42px]" onClick={() => setInspectedSite(null)}>
                  Close
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Add Worksite Dialog */}
      <Dialog open={isAddSiteOpen} onOpenChange={setIsAddSiteOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-[#0c6b53] dark:text-emerald-400">Add worksite</DialogTitle>
            <DialogDescription>
              Log your arrival at the next assigned site or enter a custom stop. Your arrival time is recorded automatically.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="add-worksite-select">Choose worksite</Label>
              <Select value={addSiteSelection} onValueChange={setAddSiteSelection}>
                <SelectTrigger id="add-worksite-select" className="min-h-[44px]">
                  <SelectValue placeholder="Select worksite" />
                </SelectTrigger>
                <SelectContent>
                  {displayedSites.map((site) => (
                    <SelectItem key={site.key} value={site.key}>
                      {site.siteName}
                      {site.address && site.address !== 'Address not specified' ? ` · ${site.address}` : ''}
                    </SelectItem>
                  ))}
                  <SelectItem value={CUSTOM_SITE_OPTION}>Enter custom worksite / supply stop…</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {addSiteSelection === CUSTOM_SITE_OPTION && (
              <div className="space-y-3">
                <div className="space-y-1.5">
                  <Label htmlFor="custom-site-name">Worksite or stop name</Label>
                  <Input
                    id="custom-site-name"
                    value={addCustomSiteName}
                    onChange={(e) => setAddCustomSiteName(e.target.value)}
                    placeholder="e.g. Main yard or Northgate Plaza"
                    className="min-h-[44px]"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="custom-site-address">Address (optional)</Label>
                  <Input
                    id="custom-site-address"
                    value={addCustomSiteAddress}
                    onChange={(e) => setAddCustomSiteAddress(e.target.value)}
                    placeholder="e.g. 50 Industrial Road"
                    className="min-h-[44px]"
                  />
                </div>
              </div>
            )}
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" className="min-h-[42px]" onClick={() => setIsAddSiteOpen(false)}>
              Cancel
            </Button>
            <Button
              type="button"
              className="min-h-[42px] bg-[#0c6b53] hover:bg-[#095541] text-white"
              onClick={() => void handleConfirmAddSite()}
            >
              Log arrival
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Add Work Note Dialog with Voice-to-Text */}
      <Dialog open={isAddNoteOpen} onOpenChange={setIsAddNoteOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-[#0c6b53] dark:text-emerald-400">Add work note</DialogTitle>
            <DialogDescription>
              {currentVisitEntry
                ? `Log a note for ${currentVisitEntry.siteName}. Type or dictate using voice-to-text.`
                : 'Add a note to your workday timesheet.'}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <Label htmlFor="workday-note-textarea">Work note</Label>
              <VoiceMicButton value={noteText} onChange={setNoteText} label="Dictate note" />
            </div>
            <Textarea
              id="workday-note-textarea"
              rows={4}
              value={noteText}
              onChange={(e) => setNoteText(e.target.value)}
              placeholder="e.g. Waste area cleared and entrance accessible."
            />
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" className="min-h-[42px]" onClick={() => setIsAddNoteOpen(false)}>
              Cancel
            </Button>
            <Button
              type="button"
              disabled={isSavingNote}
              className="min-h-[42px] bg-[#0c6b53] hover:bg-[#095541] text-white"
              onClick={() => void handleSaveWorkNote()}
            >
              {isSavingNote && <LoaderCircle className="mr-1.5 h-4 w-4 animate-spin" />}
              Save note
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Report Issue Dialog with Voice-to-Text */}
      <Dialog open={Boolean(issueSiteTarget)} onOpenChange={(open) => !open && setIssueSiteTarget(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-amber-700 dark:text-amber-400">
              <AlertTriangle className="h-5 w-5" />
              Report issue
            </DialogTitle>
            <DialogDescription>
              {issueSiteTarget
                ? `Flag an issue at ${issueSiteTarget.siteName} (${issueSiteTarget.assignedWork}). Management will see this immediately.`
                : ''}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <Label htmlFor="issue-summary-textarea">What happened?</Label>
              <VoiceMicButton value={issueSummary} onChange={setIssueSummary} label="Dictate issue" />
            </div>
            <Textarea
              id="issue-summary-textarea"
              rows={4}
              value={issueSummary}
              onChange={(e) => setIssueSummary(e.target.value)}
              placeholder="e.g. Gate locked on arrival, blocked loading dock, equipment problem…"
            />
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" className="min-h-[42px]" onClick={() => setIssueSiteTarget(null)}>
              Cancel
            </Button>
            <Button
              type="button"
              disabled={isSavingIssue}
              className="min-h-[42px] bg-amber-600 hover:bg-amber-700 text-white"
              onClick={() => void handleSubmitIssue()}
            >
              {isSavingIssue && <LoaderCircle className="mr-1.5 h-4 w-4 animate-spin" />}
              Submit issue
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* End Workday & Unfinished-Work Review Dialog */}
      <Dialog open={isEndDialogOpen} onOpenChange={setIsEndDialogOpen}>
        <DialogContent className="sm:max-w-lg max-h-[92vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-[#0c6b53] dark:text-emerald-400">
              End workday &amp; review timesheet
            </DialogTitle>
            <DialogDescription>
              Check any unfinished work, verify your times and unpaid break, and submit your workday to management.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            {/* Unfinished Work Check (Section 2) */}
            {unfinishedTodaySites.length > 0 && (
              <div className="rounded-lg border border-amber-200 dark:border-amber-800 bg-[#fff9ec] dark:bg-amber-950/35 p-3.5 space-y-2">
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-amber-800 dark:text-amber-300">
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  Unfinished work today ({unfinishedTodaySites.length})
                </div>
                <p className="text-xs text-amber-900/80 dark:text-amber-200/80">
                  These assigned items are not marked complete yet. Complete them now or submit so management can reschedule.
                </p>
                <div className="space-y-1.5">
                  {unfinishedTodaySites.map((site) => (
                    <div
                      key={site.key}
                      className="flex items-center justify-between gap-2 rounded-md border border-amber-200/70 dark:border-amber-800/60 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-slate-800 dark:text-slate-100 truncate">{site.siteName}</p>
                        <p className="text-slate-500 dark:text-slate-400 truncate">{site.assignedWork}</p>
                      </div>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={updatingSiteKey === site.key}
                        onClick={() => void handleMarkSiteCompleted(site)}
                        className="h-8 shrink-0 border-[#0c6b53]/40 text-[#0c6b53] hover:bg-[#eef5f2]"
                      >
                        {updatingSiteKey === site.key ? (
                          <LoaderCircle className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          'Complete'
                        )}
                      </Button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="end-start-time">Start time</Label>
                <Input
                  id="end-start-time"
                  type="time"
                  value={endStartTimeStr}
                  onChange={(e) => setEndStartTimeStr(e.target.value)}
                  className="min-h-[44px] tabular-nums"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="end-finish-time">End time</Label>
                <Input
                  id="end-finish-time"
                  type="time"
                  value={endFinishTimeStr}
                  onChange={(e) => setEndFinishTimeStr(e.target.value)}
                  className="min-h-[44px] tabular-nums"
                />
              </div>
            </div>

            {endReviewStats.timeAdjusted && (
              <div className="rounded-lg border border-amber-200 dark:border-amber-800 bg-[#fff9ec] dark:bg-amber-950/30 p-3 space-y-2">
                <Label htmlFor="end-adjustment-reason" className="text-xs font-semibold text-amber-900 dark:text-amber-200">
                  Reason for adjusted time (recommended for payroll review)
                </Label>
                <Input
                  id="end-adjustment-reason"
                  value={endAdjustmentReason}
                  onChange={(e) => setEndAdjustmentReason(e.target.value)}
                  placeholder="e.g. Forgot to sign out when leaving final site"
                  className="bg-white dark:bg-slate-900"
                />
              </div>
            )}

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label htmlFor="end-break-minutes">Unpaid breaks (minutes)</Label>
                <div className="flex items-center gap-1">
                  {[0, 15, 30, 45, 60].map((mins) => (
                    <button
                      key={mins}
                      type="button"
                      onClick={() => setEndBreakMinutes(String(mins))}
                      className={cn(
                        'rounded px-2 py-1 text-xs font-medium transition-colors',
                        Number(endBreakMinutes) === mins
                          ? 'bg-[#0c6b53] text-white'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300',
                      )}
                    >
                      {mins}m
                    </button>
                  ))}
                </div>
              </div>
              <Input
                id="end-break-minutes"
                type="number"
                min={0}
                max={480}
                value={endBreakMinutes}
                onChange={(e) => setEndBreakMinutes(e.target.value)}
                className="min-h-[44px] tabular-nums"
              />
            </div>

            {/* Live Computed Total */}
            <div
              className={cn(
                'rounded-lg border p-3.5 flex items-center justify-between',
                endReviewStats.valid
                  ? 'border-[#cde6dc] bg-[#e9f5f0]/80 dark:border-emerald-800 dark:bg-emerald-950/35'
                  : 'border-red-200 bg-red-50 dark:border-red-900 dark:bg-red-950/40',
              )}
            >
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-300">
                  Net work time
                </p>
                {!endReviewStats.valid && (
                  <p className="text-xs font-medium text-red-600 dark:text-red-400 mt-0.5">
                    {endReviewStats.error}
                  </p>
                )}
              </div>
              {endReviewStats.valid && (
                <div className="text-right">
                  <p className="text-lg font-bold text-[#0c6b53] dark:text-emerald-400 tabular-nums">
                    {formatNetWorkTime(endReviewStats.netMinutes * 60)}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    {(endReviewStats.netMinutes / 60).toFixed(2)} hrs
                  </p>
                </div>
              )}
            </div>

            {activeWorkday && (
              <div className="rounded-lg border border-slate-200/80 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/50 px-3.5 py-2.5 text-xs text-slate-600 dark:text-slate-300 flex flex-wrap gap-x-4 gap-y-1">
                <span className="inline-flex items-center gap-1">
                  <MapPin className="h-3.5 w-3.5 text-[#0c6b53]" />
                  <strong>{activeWorkday.siteVisits.length}</strong>{' '}
                  {activeWorkday.siteVisits.length === 1 ? 'site visited' : 'sites visited'}
                </span>
                <span className="inline-flex items-center gap-1">
                  <FileText className="h-3.5 w-3.5 text-[#0c6b53]" />
                  <strong>{activeWorkday.workNotes.length}</strong>{' '}
                  {activeWorkday.workNotes.length === 1 ? 'note' : 'notes'}
                </span>
                {activeWorkday.reportedIssues.length > 0 && (
                  <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-400 font-medium">
                    <AlertTriangle className="h-3.5 w-3.5" />
                    <strong>{activeWorkday.reportedIssues.length}</strong>{' '}
                    {activeWorkday.reportedIssues.length === 1 ? 'issue' : 'issues'}
                  </span>
                )}
              </div>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="end-closing-note">Closing note (optional)</Label>
              <Textarea
                id="end-closing-note"
                rows={2}
                value={endClosingNote}
                onChange={(e) => setEndClosingNote(e.target.value)}
                placeholder="Any final note for management before signing out…"
              />
            </div>
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" className="min-h-[44px]" onClick={() => setIsEndDialogOpen(false)}>
              Keep working
            </Button>
            <Button
              type="button"
              disabled={!endReviewStats.valid || isSubmittingWorkday}
              className="min-h-[44px] bg-[#0c6b53] hover:bg-[#095541] text-white font-semibold"
              onClick={() => void handleSubmitWorkday()}
            >
              {isSubmittingWorkday && <LoaderCircle className="mr-1.5 h-4 w-4 animate-spin" />}
              Submit workday
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Returned Timesheet Correction Dialog */}
      <Dialog open={Boolean(correctingLog)} onOpenChange={(open) => !open && setCorrectingLog(null)}>
        <DialogContent className="sm:max-w-md">
          {correctingLog && (
            <>
              <DialogHeader>
                <DialogTitle className="text-[#0c6b53] dark:text-emerald-400">
                  Correct &amp; resubmit timesheet
                </DialogTitle>
                <DialogDescription>
                  {format(new Date(correctingLog.startTime), 'EEEE, MMMM d, yyyy')}
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-4">
                {correctingLog.returnedReason && (
                  <div className="rounded-lg border border-amber-200 bg-[#fff9ec] dark:border-amber-800 dark:bg-amber-950/35 p-3 text-xs text-amber-900 dark:text-amber-200">
                    <strong className="block mb-0.5">Management note:</strong>
                    {correctingLog.returnedReason}
                  </div>
                )}

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="fix-start-time">Start time</Label>
                    <Input
                      id="fix-start-time"
                      type="time"
                      value={fixStartTimeStr}
                      onChange={(e) => setFixStartTimeStr(e.target.value)}
                      className="min-h-[42px] tabular-nums"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="fix-end-time">End time</Label>
                    <Input
                      id="fix-end-time"
                      type="time"
                      value={fixEndTimeStr}
                      onChange={(e) => setFixEndTimeStr(e.target.value)}
                      className="min-h-[42px] tabular-nums"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="fix-break-mins">Unpaid breaks (minutes)</Label>
                  <Input
                    id="fix-break-mins"
                    type="number"
                    min={0}
                    max={480}
                    value={fixBreakMinutes}
                    onChange={(e) => setFixBreakMinutes(e.target.value)}
                    className="min-h-[42px] tabular-nums"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="fix-explanation">Explanation for correction (required)</Label>
                  <Textarea
                    id="fix-explanation"
                    rows={3}
                    value={fixExplanation}
                    onChange={(e) => setFixExplanation(e.target.value)}
                    placeholder="Explain the corrected start/end times or break for management…"
                  />
                </div>
              </div>

              <DialogFooter>
                <Button type="button" variant="outline" className="min-h-[42px]" onClick={() => setCorrectingLog(null)}>
                  Cancel
                </Button>
                <Button
                  type="button"
                  disabled={isResubmittingFix}
                  className="min-h-[42px] bg-[#0c6b53] hover:bg-[#095541] text-white font-semibold"
                  onClick={() => void handleResubmitReturned()}
                >
                  {isResubmittingFix && <LoaderCircle className="mr-1.5 h-4 w-4 animate-spin" />}
                  Resubmit timesheet
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
