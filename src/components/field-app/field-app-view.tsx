'use client';

import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import {
    Clock, Play, Pause, LogIn, LogOut, Landmark, MapPin, User, LoaderCircle,
    Briefcase, Check, CheckCircle, ChevronDown, Phone, Mail, Package, Plus, Search, Users, AlertTriangle
} from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { format, isSameDay } from 'date-fns';
import { useRouter } from 'next/navigation';
import { Logo } from '../logo';
import { OgeemoIcon, OgeemoInfoIcon } from '@/components/icons/ogeemo-icons';
import { useAuth } from '@/context/auth-context';
import { getUserProfile, type UserProfile } from '@/core/user-profile-service';
import {
    getWorkOrders,
    getWorkOrderLineItems,
    appendWorkOrderLineItem,
    appendWorkOrderFieldNote,
    getAllOrgJobVisits,
    updateWorkOrderStatus,
    updateWorkOrderFields,
    updateJobVisit,
    type WorkOrder,
    type WorkOrderLineItem,
    type JobVisit,
} from '@/core/accounting-service';
import { resolveClientBillingRate, DEFAULT_BILLABLE_RATE } from '@/lib/activity-manager-options';
import { resolveDefaultExpanded, type RolePresetId } from '@/lib/progressive-disclosure';
import { addTimeLog, getTimeLogs, type TimeLog } from '@/services/timelog-service';
import {
    ACTIVITY_TIMER_STORAGE_KEY,
    FIELD_TIMER_STORAGE_KEY,
    activityTimerRunningBlock,
    fieldTimerElapsedSeconds,
    parseFieldTimerState,
    type FieldTimerLike,
} from '@/lib/timer-state';
import {
    getMySessionsToday,
    getWorkOrderSessions,
    isWorkOrderAssignedToWorkerIds,
    resolveWorkOrderStatusSteps,
} from '@/lib/field-app-sessions';
import { getWorkers, type Worker } from '@/services/payroll-service';
import { getContacts, type Contact } from '@/services/contact-service';
import { cn } from '@/lib/utils';
import { CreateWorkOrderDialog } from '@/components/accounting/create-work-order-dialog';
import { WorkOrderDetailView } from '@/components/accounting/work-order-detail-view';
import { ArticulatedShiftTimer } from './articulated-shift-timer';

const formatTimeDisplay = (totalSeconds: number): string => {
    if (totalSeconds < 0) totalSeconds = 0;
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;
    return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
};

const FIELD_TIMER_KEY = FIELD_TIMER_STORAGE_KEY;
type TimerState = FieldTimerLike;
const parseFieldTimer = parseFieldTimerState;

export function FieldAppView({
    rolePreset = 'default',
    embedded = false,
}: { rolePreset?: RolePresetId; embedded?: boolean } = {}) {
    const { user } = useAuth();
    const { toast } = useToast();
    const router = useRouter();

    const [profile, setProfile] = useState<UserProfile | null>(null);
    const [workerRecord, setWorkerRecord] = useState<Worker | null>(null);
    const [contactsMap, setContactsMap] = useState<Record<string, Contact>>({});
    const [activeJobs, setActiveJobs] = useState<WorkOrder[]>([]);
    const [jobVisits, setJobVisits] = useState<JobVisit[]>([]);
    const [jobScopeFilter, setJobScopeFilter] = useState<'my' | 'all'>('my');
    const [dateFilter, setDateFilter] = useState<'all' | 'today'>('all');
    const [searchQuery, setSearchQuery] = useState('');
    const [isWoPickerOpen, setIsWoPickerOpen] = useState(false);
    const [isCreateWoOpen, setIsCreateWoOpen] = useState(false);
    const [selectedWorkOrderId, setSelectedWorkOrderId] = useState<string>('');
    const [viewedWorkOrderId, setViewedWorkOrderId] = useState<string>('');
    const [isReturningToJobs, setIsReturningToJobs] = useState(false);
    const [selectedVisitId, setSelectedVisitId] = useState<string>('');
    const [workOrderItems, setWorkOrderItems] = useState<WorkOrderLineItem[]>([]);
    const [showMaterials, setShowMaterials] = useState(() =>
        resolveDefaultExpanded('fieldAppMaterials', rolePreset),
    );
    const [newPartDesc, setNewPartDesc] = useState('');
    const [newPartQty, setNewPartQty] = useState('1');
    const [newPartPrice, setNewPartPrice] = useState('');
    const [isSavingPart, setIsSavingPart] = useState(false);
    const [isClockedIn, setIsClockedIn] = useState(false);
    const [timerJobTitle, setTimerJobTitle] = useState<string | null>(null);
    const [isTimerPaused, setIsTimerPaused] = useState(false);
    const [elapsedTime, setElapsedTime] = useState(0);
    const [pausedTime, setPausedTime] = useState(0);
    const [shiftStartTime, setShiftStartTime] = useState<number | null>(null);
    const [location, setLocation] = useState('');
    const [sessionNotes, setSessionNotes] = useState('');
    const [appendNotesToWorkOrder, setAppendNotesToWorkOrder] = useState(true);
    const [isBillable, setIsBillable] = useState(true);
    const [timeLogs, setTimeLogs] = useState<TimeLog[]>([]);
    const [sessionsLoadError, setSessionsLoadError] = useState(false);
    const [jobsLoadError, setJobsLoadError] = useState(false);
    const [isLoading, setIsLoading] = useState(true);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const hasInitializedScopeRef = useRef(false);

    const timerRef = useRef<NodeJS.Timeout | null>(null);

    const loadData = useCallback(async () => {
        if (!user) return;
        try {
            const [userProfile, allWorkers, logs, fetchedWorkOrders, fetchedVisits, allContacts] = await Promise.all([
                getUserProfile(user.uid).catch(() => null),
                getWorkers(user.uid).catch(() => []),
                getTimeLogs(user.uid).catch((error) => {
                    console.error('Failed to load field sessions:', error);
                    return null;
                }),
                getWorkOrders(user.uid).catch((error) => {
                    console.error('Failed to load field work orders:', error);
                    return null;
                }),
                getAllOrgJobVisits().catch((error) => {
                    console.error('Failed to load field job visits:', error);
                    return null;
                }),
                getContacts(user.uid).catch(() => []),
            ]);
            setProfile(userProfile);
            setSessionsLoadError(logs === null);
            if (logs) setTimeLogs(logs);
            setJobsLoadError(fetchedWorkOrders === null || fetchedVisits === null);
            const openJobs = (fetchedWorkOrders ?? []).filter(
                (wo) => wo.status === 'scheduled' || wo.status === 'in_progress' || wo.status === 'pending',
            );
            if (fetchedWorkOrders !== null) setActiveJobs(openJobs);
            if (fetchedVisits !== null) setJobVisits(fetchedVisits);

            const cMap: Record<string, Contact> = {};
            for (const c of allContacts) {
                cMap[c.id] = c;
            }
            setContactsMap(cMap);

            let match = allWorkers.find(w => w.email && user.email && w.email.toLowerCase() === user.email.toLowerCase());
            if (!match && userProfile?.contactId) {
                match = allWorkers.find(w => w.id === userProfile.contactId);
            }
            if (!match && userProfile?.contactId && cMap[userProfile.contactId]) {
                match = cMap[userProfile.contactId] as Worker;
            }
            if (!match && user.email) {
                const emailLower = user.email.toLowerCase();
                const contactByEmail = allContacts.find((c) => c.email && c.email.toLowerCase() === emailLower);
                if (contactByEmail) {
                    match = contactByEmail as Worker;
                }
            }
            setWorkerRecord(match || null);

            const savedTimer = localStorage.getItem(FIELD_TIMER_KEY);
            if (savedTimer) {
                const state = parseFieldTimer(savedTimer);
                if (state) {
                    const timerJob = (fetchedWorkOrders ?? []).find((wo) => wo.id === state.workOrderId);
                    setIsClockedIn(true);
                    setIsTimerPaused(state.isPaused);
                    setTimerJobTitle(state.jobTitle || (timerJob
                        ? `${timerJob.workOrderNumber}${timerJob.title ? ` — ${timerJob.title}` : ''}`
                        : state.workOrderId ? 'Work order (details unavailable)' : null));
                    setLocation(state.location);
                    if (state.notes) setSessionNotes(state.notes);
                    if (state.workOrderId) setSelectedWorkOrderId(state.workOrderId);
                    if (state.jobVisitId) setSelectedVisitId(state.jobVisitId);
                    setShiftStartTime(state.startTime);
                    setElapsedTime(fieldTimerElapsedSeconds(state));
                    const currentPause = state.isPaused && state.pauseTime ? Math.max(0, Math.floor((Date.now() - state.pauseTime) / 1000)) : 0;
                    setPausedTime(state.totalPausedDuration + currentPause);
                } else {
                    localStorage.removeItem(FIELD_TIMER_KEY);
                }
            }
        } catch (error: any) {
            toast({ variant: 'destructive', title: "Error", description: "Failed to load worker session." });
        } finally {
            setIsLoading(false);
        }
    }, [user, toast]);

    useEffect(() => {
        loadData();
    }, [loadData]);

    const syncElapsedFromStorage = useCallback(() => {
        const state = parseFieldTimer(localStorage.getItem(FIELD_TIMER_KEY));
        if (state) {
            const now = Date.now();
            const currentPause = state.isPaused && state.pauseTime ? Math.max(0, Math.floor((now - state.pauseTime) / 1000)) : 0;
            setElapsedTime(fieldTimerElapsedSeconds(state, now));
            setPausedTime(state.totalPausedDuration + currentPause);
            setShiftStartTime(state.startTime);
            setIsTimerPaused(state.isPaused);
        }
    }, []);

    useEffect(() => {
        if (isClockedIn) {
            syncElapsedFromStorage();
            timerRef.current = setInterval(syncElapsedFromStorage, 1000);
        } else {
            if (timerRef.current) clearInterval(timerRef.current);
        }
        const handleVisibility = () => {
            if (document.visibilityState === 'visible') syncElapsedFromStorage();
        };
        window.addEventListener('focus', syncElapsedFromStorage);
        document.addEventListener('visibilitychange', handleVisibility);
        return () => {
            if (timerRef.current) clearInterval(timerRef.current);
            window.removeEventListener('focus', syncElapsedFromStorage);
            document.removeEventListener('visibilitychange', handleVisibility);
        };
    }, [isClockedIn, isTimerPaused, syncElapsedFromStorage]);

    useEffect(() => {
        if (!isClockedIn) return;
        const savedTimer = localStorage.getItem(FIELD_TIMER_KEY);
        if (!savedTimer) return;
        const state = parseFieldTimer(savedTimer);
        if (!state) return;
        localStorage.setItem(FIELD_TIMER_KEY, JSON.stringify({ ...state, notes: sessionNotes }));
    }, [isClockedIn, sessionNotes]);

    useEffect(() => {
        if (!user || !selectedWorkOrderId) {
            setWorkOrderItems([]);
            return;
        }
        getWorkOrderLineItems(user.uid, selectedWorkOrderId)
            .then(setWorkOrderItems)
            .catch(() => setWorkOrderItems([]));
    }, [user, selectedWorkOrderId]);

    const isJobAssignedToMe = useCallback(
        (wo: WorkOrder): boolean =>
            isWorkOrderAssignedToWorkerIds(wo, jobVisits, [workerRecord?.id, profile?.contactId, user?.uid]),
        [workerRecord?.id, profile?.contactId, user?.uid, jobVisits],
    );

    const myJobs = useMemo(
        () => activeJobs.filter((wo) => isJobAssignedToMe(wo)),
        [activeJobs, isJobAssignedToMe],
    );

    useEffect(() => {
        if (isLoading || hasInitializedScopeRef.current) return;
        hasInitializedScopeRef.current = true;
        if (myJobs.length === 0 && activeJobs.length > 0) {
            setJobScopeFilter('all');
        }
    }, [isLoading, myJobs.length, activeJobs.length]);

    const filteredJobs = useMemo(() => {
        const base = jobScopeFilter === 'my' ? myJobs : activeJobs;
        const q = searchQuery.trim().toLowerCase();
        const now = new Date();
        return base.filter((wo) => {
            if (q) {
                const hay = `${wo.workOrderNumber} ${wo.title || ''} ${wo.companyName} ${wo.locationName || ''} ${wo.assignedWorkerName || ''}`.toLowerCase();
                if (!hay.includes(q)) return false;
            }
            if (dateFilter === 'today') {
                const woVisits = jobVisits.filter((v) => v.workOrderId === wo.id && v.status !== 'cancelled');
                const matchesVisitToday = woVisits.some((v) => isSameDay(new Date(v.scheduledStart), now));
                const start = wo.scheduledStart || wo.scheduledDate;
                const matchesWoToday = start ? isSameDay(new Date(start), now) : false;
                if (!matchesVisitToday && !matchesWoToday && wo.status !== 'in_progress') return false;
            }
            return true;
        });
    }, [jobScopeFilter, myJobs, activeJobs, searchQuery, dateFilter, jobVisits]);

    const selectedWorkOrder = activeJobs.find((wo) => wo.id === selectedWorkOrderId) || null;
    const selectedWorkOrderVisits = useMemo(
        () =>
            selectedWorkOrder
                ? jobVisits.filter((v) => v.workOrderId === selectedWorkOrder.id && v.status !== 'cancelled')
                : [],
        [selectedWorkOrder, jobVisits],
    );
    const selectedVisit = useMemo(
        () =>
            selectedWorkOrderVisits.find((v) => v.id === selectedVisitId) ||
            selectedWorkOrderVisits.find((v) => v.status !== 'completed') ||
            selectedWorkOrderVisits[0] ||
            null,
        [selectedWorkOrderVisits, selectedVisitId],
    );
    const selectedClientContact = selectedWorkOrder?.contactId ? contactsMap[selectedWorkOrder.contactId] : undefined;

    const handleBackToJobs = async () => {
        if (!user || isReturningToJobs) return;
        setIsReturningToJobs(true);
        try {
            const [orders, visits, items] = await Promise.all([
                getWorkOrders(user.uid),
                getAllOrgJobVisits(),
                selectedWorkOrderId ? getWorkOrderLineItems(user.uid, selectedWorkOrderId) : Promise.resolve(null),
            ]);
            setActiveJobs(orders.filter((wo) => wo.status === 'scheduled' || wo.status === 'in_progress' || wo.status === 'pending'));
            setJobVisits(visits);
            if (items) setWorkOrderItems(items);
            setViewedWorkOrderId('');
        } catch (error) {
            console.error('Failed to refresh field jobs:', error);
            toast({ variant: 'destructive', title: 'Could not refresh jobs', description: 'Please try Back to Jobs again.' });
        } finally {
            setIsReturningToJobs(false);
        }
    };

    const handleSelectJob = (wo: WorkOrder) => {
        if (isClockedIn) return;
        if (selectedWorkOrderId === wo.id) {
            setSelectedWorkOrderId('');
            setSelectedVisitId('');
            return;
        }
        setSelectedWorkOrderId(wo.id);
        const visits = jobVisits.filter((v) => v.workOrderId === wo.id && v.status !== 'cancelled');
        const nextVisit = visits.find((v) => v.status !== 'completed') || visits[0] || null;
        setSelectedVisitId(nextVisit?.id || '');
        setLocation(nextVisit?.locationName || wo.locationName || wo.companyName || '');
    };

    const handleChangeJob = () => {
        if (isClockedIn) return;
        setSelectedWorkOrderId('');
        setSelectedVisitId('');
        setViewedWorkOrderId('');
        setIsWoPickerOpen(true);
    };

    const handleOpenWorkOrder = (wo: WorkOrder) => {
        // Reading a job's work order makes it the shift's job, so the timer matches what the worker is reading.
        if (!isClockedIn && selectedWorkOrderId !== wo.id) handleSelectJob(wo);
        setViewedWorkOrderId(wo.id);
    };

    const handleClockIn = async () => {
        if (localStorage.getItem(FIELD_TIMER_KEY) && isClockedIn) return;
        const activityBlock = activityTimerRunningBlock(localStorage.getItem(ACTIVITY_TIMER_STORAGE_KEY));
        if (activityBlock) {
            toast({ variant: 'destructive', title: 'Activity timer is already running', description: activityBlock });
            return;
        }
        if (!selectedWorkOrder && !window.confirm('No job is selected. Clock in on a location-only shift without a work order?')) return;
        const resolvedLocation = location.trim() || selectedWorkOrder?.locationName || selectedWorkOrder?.companyName || '';
        if (!resolvedLocation) {
            toast({ variant: 'destructive', title: "Location Required", description: "Select an assigned job or enter your work location before clocking in." });
            return;
        }
        const startTime = Date.now();
        const state: TimerState = {
            startTime,
            isPaused: false,
            pauseTime: null,
            totalPausedDuration: 0,
            location: resolvedLocation,
            workOrderId: selectedWorkOrder?.id || null,
            jobVisitId: selectedVisit?.id || null,
            contactId: selectedWorkOrder?.contactId || null,
            contactName: selectedWorkOrder?.companyName || null,
            jobTitle: selectedWorkOrder ? `${selectedWorkOrder.workOrderNumber}${selectedWorkOrder.title ? ` — ${selectedWorkOrder.title}` : ''}` : null,
        };
        localStorage.setItem(FIELD_TIMER_KEY, JSON.stringify(state));
        setLocation(resolvedLocation);
        setIsClockedIn(true);
        setTimerJobTitle(state.jobTitle || null);
        setIsTimerPaused(false);
        setShiftStartTime(startTime);
        setElapsedTime(0);
        setPausedTime(0);

        if (selectedWorkOrder && user) {
            try {
                const now = new Date(startTime);
                const statusSteps = resolveWorkOrderStatusSteps(selectedWorkOrder.status, 'in_progress');
                for (const nextStatus of statusSteps) {
                    await updateWorkOrderStatus(selectedWorkOrder.id, nextStatus, user.uid);
                }
                const arrivalPatch: Partial<WorkOrder> = { startedAt: now };
                if (!selectedWorkOrder.arrivedAt) arrivalPatch.arrivedAt = now;
                await updateWorkOrderFields(selectedWorkOrder.id, arrivalPatch);

                if (selectedVisit) {
                    await updateJobVisit(selectedVisit.id, {
                        status: 'in_progress',
                        arrivedAt: selectedVisit.arrivedAt || now,
                        startedAt: selectedVisit.startedAt || now,
                    });
                }
                void loadData();
            } catch (error: any) {
                toast({
                    variant: 'destructive',
                    title: 'Shift started locally, but job status could not sync',
                    description: error?.message || 'Your timer is running; job status will sync when connection is restored.',
                });
            }
        }

        toast({
            title: "Clocked In",
            description: selectedWorkOrder
                ? `Shift started on ${selectedWorkOrder.workOrderNumber} at ${resolvedLocation}.`
                : `Shift started at ${resolvedLocation}.`,
        });
    };

    const handlePauseResume = () => {
        const savedTimer = localStorage.getItem(FIELD_TIMER_KEY);
        if (!savedTimer) return;
        const state = parseFieldTimer(savedTimer);
        if (!state) return;

        if (isTimerPaused) {
            const pausedDuration = state.pauseTime ? Math.floor((Date.now() - state.pauseTime) / 1000) : 0;
            const newState = {
                ...state,
                isPaused: false,
                pauseTime: null,
                totalPausedDuration: state.totalPausedDuration + pausedDuration
            };
            localStorage.setItem(FIELD_TIMER_KEY, JSON.stringify(newState));
            setIsTimerPaused(false);
        } else {
            const newState = {
                ...state,
                isPaused: true,
                pauseTime: Date.now()
            };
            localStorage.setItem(FIELD_TIMER_KEY, JSON.stringify(newState));
            setIsTimerPaused(true);
        }
    };

    const handleClockOut = async () => {
        if (!user || isSubmitting) return;
        setIsSubmitting(true);

        const savedTimer = localStorage.getItem(FIELD_TIMER_KEY);
        if (!savedTimer) {
            setIsSubmitting(false);
            return;
        }
        const state = parseFieldTimer(savedTimer);
        if (!state) {
            // A damaged timer cannot be turned into a log; clear it so the worker is not stuck clocked in.
            localStorage.removeItem(FIELD_TIMER_KEY);
            setIsClockedIn(false);
            setTimerJobTitle(null);
            setIsTimerPaused(false);
            setShiftStartTime(null);
            setElapsedTime(0);
            setPausedTime(0);
            toast({ variant: 'destructive', title: 'Shift could not be saved', description: 'The saved timer was damaged. Clock in again.' });
            setIsSubmitting(false);
            return;
        }

        try {
            // A paused shift ended when the pause began; clocking out later must not add the paused time.
            const endTime = new Date(state.isPaused && state.pauseTime ? state.pauseTime : Date.now());
            const startTime = new Date(state.startTime);
            const activeWo = activeJobs.find((wo) => wo.id === state.workOrderId) || selectedWorkOrder;
            const linkedContactId = state.contactId || activeWo?.contactId || null;
            const linkedContact = linkedContactId ? contactsMap[linkedContactId] : undefined;
            const resolvedBillableRate = isBillable
                ? resolveClientBillingRate(linkedContact, DEFAULT_BILLABLE_RATE)
                : 0;

            const logData: Omit<TimeLog, 'id'> = {
                workerId: workerRecord?.id || profile?.contactId || user.uid,
                workerName: workerRecord?.name || profile?.displayName || user.displayName || user.email || 'Employee',
                contactId: linkedContactId,
                contactName: state.contactName || activeWo?.companyName || null,
                workOrderId: state.workOrderId || activeWo?.id || null,
                jobVisitId: state.jobVisitId || null,
                startTime,
                endTime,
                durationSeconds: Math.min(fieldTimerElapsedSeconds(state), Math.max(1, Math.round((endTime.getTime() - startTime.getTime()) / 1000))),
                location: state.location,
                subject: state.jobTitle || (activeWo ? `${activeWo.workOrderNumber} - ${activeWo.title || activeWo.companyName}` : `Field Shift @ ${state.location}`),
                notes: sessionNotes.trim() || `Mobile session logged via Field App at ${state.location}.`,
                userId: user.uid,
                status: 'unprocessed',
                isBillable,
                billableRate: resolvedBillableRate,
            };

            if (logData.durationSeconds < 60) {
                localStorage.removeItem(FIELD_TIMER_KEY);
                setIsClockedIn(false);
                setTimerJobTitle(null);
                setIsTimerPaused(false);
                setShiftStartTime(null);
                setElapsedTime(0);
                setPausedTime(0);
                toast({ title: 'Shift too short to log', description: 'Less than a minute was worked, so nothing was saved.' });
                return;
            }
            await addTimeLog(logData);

            if (state.workOrderId) {
                try {
                    const stamp =
                        appendNotesToWorkOrder && sessionNotes.trim()
                            ? `[${format(endTime, 'MMM d, h:mm a')} — ${logData.workerName}]: ${sessionNotes.trim()}`
                            : '';
                    await appendWorkOrderFieldNote(state.workOrderId, stamp, endTime);
                } catch {
                    // Best-effort timestamp and note stamp.
                }
            }

            localStorage.removeItem(FIELD_TIMER_KEY);
            setIsClockedIn(false);
            setTimerJobTitle(null);
            setIsTimerPaused(false);
            setShiftStartTime(null);
            setElapsedTime(0);
            setPausedTime(0);
            setLocation('');
            setSessionNotes('');
            setSelectedWorkOrderId('');
            setSelectedVisitId('');

            toast({ title: "Clock Out Successful", description: "Your field time has been saved and linked." });
            loadData();
        } catch (error: any) {
            toast({ variant: 'destructive', title: "Clock Out Failed", description: error.message });
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleAddFieldMaterial = async () => {
        if (!user || !selectedWorkOrder) return;
        if (!newPartDesc.trim()) {
            toast({ variant: 'destructive', title: 'Description required', description: 'Enter the material, part, or extra service used.' });
            return;
        }
        const qty = Number(newPartQty) > 0 ? Number(newPartQty) : 1;
        const price = Number(newPartPrice) >= 0 ? Number(newPartPrice) : 0;
        setIsSavingPart(true);
        try {
            const refreshed = await appendWorkOrderLineItem(
                selectedWorkOrder.id,
                {
                    description: `Materials — ${newPartDesc.trim()}`,
                    quantity: qty,
                    price,
                    totalAmount: qty * price,
                    preTaxAmount: qty * price,
                    taxAmount: 0,
                    itemType: 'product' as const,
                },
                user.uid,
            );
            setWorkOrderItems(refreshed);
            setNewPartDesc('');
            setNewPartQty('1');
            setNewPartPrice('');
            toast({ title: 'Material Logged', description: 'Added to the work order line items.' });
        } catch (error: any) {
            toast({ variant: 'destructive', title: 'Could not log material', description: error.message });
        } finally {
            setIsSavingPart(false);
        }
    };

    const handleMarkVisitCompleted = async (visit: JobVisit) => {
        if (!user) return;
        if (!window.confirm(`Mark "${visit.title}" as completed?`)) return;
        setIsSubmitting(true);
        try {
            const now = new Date();
            await updateJobVisit(visit.id, { status: 'completed', completedAt: now, departedAt: now });
            const remainingOpenVisits = selectedWorkOrderVisits.filter(
                (v) => v.id !== visit.id && v.status !== 'completed' && v.status !== 'cancelled',
            );
            toast({ title: 'Visit Completed', description: `${visit.title} marked completed.` });
            await loadData();
            if (
                remainingOpenVisits.length === 0 &&
                selectedWorkOrder &&
                selectedWorkOrder.status !== 'completed' &&
                window.confirm(`All scheduled visits for ${selectedWorkOrder.workOrderNumber} are now done. Mark the entire work order completed too?`)
            ) {
                await handleMarkJobCompleted(selectedWorkOrder, true);
            }
        } catch (error: any) {
            toast({ variant: 'destructive', title: 'Could not complete visit', description: error.message });
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleMarkJobCompleted = async (wo: WorkOrder, skipConfirm: boolean = false) => {
        if (!user) return;
        const activeTimer = parseFieldTimer(localStorage.getItem(FIELD_TIMER_KEY));
        const clockedIntoThisJob = isClockedIn && activeTimer?.workOrderId === wo.id;
        if (!skipConfirm) {
            const promptMessage = clockedIntoThisJob
                ? `You are still clocked in on ${wo.workOrderNumber}. Clock out now and mark the entire work order completed? (Completed is final.)`
                : `Mark ${wo.workOrderNumber} (${wo.title || wo.companyName}) as completed? Completed work orders are final and ready for invoicing.`;
            if (!window.confirm(promptMessage)) return;
        }
        if (clockedIntoThisJob) {
            await handleClockOut();
        }
        setIsSubmitting(true);
        try {
            const steps = resolveWorkOrderStatusSteps(wo.status, 'completed');
            for (const step of steps) {
                await updateWorkOrderStatus(wo.id, step, user.uid);
            }
            toast({ title: 'Job Completed', description: `${wo.workOrderNumber} has been marked completed.` });
            await loadData();
        } catch (error: any) {
            toast({ variant: 'destructive', title: 'Could not complete job', description: error.message });
        } finally {
            setIsSubmitting(false);
        }
    };

    const todayKey = format(new Date(), 'yyyy-MM-dd');
    const mySessionsToday = useMemo(
        () => getMySessionsToday(timeLogs, [user?.uid, workerRecord?.id, profile?.contactId], new Date()),
        [timeLogs, user?.uid, workerRecord?.id, profile?.contactId, todayKey],
    );
    const jobSecondsToday = selectedWorkOrderId
        ? getWorkOrderSessions(mySessionsToday, selectedWorkOrderId).reduce((sum, log) => sum + (log.durationSeconds || 0), 0)
        : 0;
    const selectedJobLabel = selectedWorkOrder
        ? `${selectedWorkOrder.workOrderNumber}${selectedWorkOrder.title ? ` — ${selectedWorkOrder.title}` : ''}`
        : timerJobTitle || 'Selected work order';
    const resolvedDisplayRate = resolveClientBillingRate(selectedClientContact, DEFAULT_BILLABLE_RATE);
    const scheduledVisitDurationSeconds =
        selectedVisit?.scheduledStart && selectedVisit?.scheduledEnd
            ? Math.max(
                0,
                Math.round(
                    (new Date(selectedVisit.scheduledEnd).getTime() - new Date(selectedVisit.scheduledStart).getTime()) / 1000,
                ),
            )
            : null;
    const handleStampFieldNote = (milestone: string) => {
        const line = `[${format(new Date(), 'h:mm a')}] ${milestone}`;
        setSessionNotes((prev) => (prev.trim() ? `${prev.trimEnd()}\n${line}` : line));
    };

    if (isLoading) {
        return (
            <div className={cn('flex w-full items-center justify-center', embedded ? 'py-20' : 'h-screen')}>
                <LoaderCircle className="h-10 w-10 animate-spin text-primary" />
            </div>
        );
    }

    return (
        <div className={cn('flex flex-col', embedded ? 'min-h-0' : 'min-h-screen bg-muted/20')}>
            {!embedded && (
                <header className="flex flex-wrap items-center justify-between gap-2 p-4 border-b bg-background shadow-sm">
                    <Logo />
                    <div className="flex flex-wrap items-center gap-2">
                        <Button size="sm" onClick={() => setIsCreateWoOpen(true)}>
                            <Plus className="mr-1.5 h-4 w-4" /> Create Work Order
                        </Button>
                        <Button variant="outline" size="sm" onClick={() => router.push('/field-operations')}>
                            <OgeemoIcon name="field-app" className="mr-2 h-4 w-4" /> Field Ops Hub
                        </Button>
                        <Button variant="ghost" size="sm" onClick={() => router.push('/action-manager')}>
                            <OgeemoIcon name="my-menu" className="mr-2 h-4 w-4" /> Hub
                        </Button>
                    </div>
                </header>
            )}

            <main className={cn('flex-1 w-full space-y-6', embedded ? 'p-0' : 'p-4 sm:p-6 max-w-6xl mx-auto')}>
                {embedded ? (
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <p className="text-sm text-slate-600 dark:text-slate-400">
                            Full work order execution queue, on-site materials &amp; parts entry, and articulated shift chronometer.
                        </p>
                        <Button size="sm" className="bg-[#0c6b53] hover:bg-[#095541] text-white" onClick={() => setIsCreateWoOpen(true)}>
                            <Plus className="mr-1.5 h-4 w-4" /> Create Work Order
                        </Button>
                    </div>
                ) : (
                <div className="flex items-start gap-3.5">
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-2 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
                        <OgeemoIcon name="field-app" className="h-8 w-8" framed={false} />
                    </div>
                    <div className="min-w-0">
                        <div className="flex items-center gap-2">
                            <h1 className="text-2xl sm:text-3xl font-bold font-headline tracking-tight text-slate-900 dark:text-slate-100 leading-tight">
                                Field App
                            </h1>
                            <Popover>
                                <PopoverTrigger asChild>
                                    <button
                                        type="button"
                                        aria-label="What is the Field App and how to use it"
                                        title="About Field App & how to use this page"
                                        className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition-transform hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0c6b53]/50"
                                    >
                                        <OgeemoInfoIcon className="h-5 w-5" />
                                    </button>
                                </PopoverTrigger>
                                <PopoverContent
                                    align="start"
                                    className="w-96 max-w-[calc(100vw-2rem)] rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-lg space-y-3.5 text-sm"
                                >
                                    <div className="flex items-center gap-2.5 border-b border-slate-100 dark:border-slate-800 pb-2.5">
                                        <OgeemoInfoIcon className="h-5 w-5 shrink-0" />
                                        <h2 className="font-semibold text-slate-900 dark:text-slate-100">
                                            About Field App
                                        </h2>
                                    </div>

                                    <div className="space-y-1">
                                        <p className="text-xs font-semibold uppercase tracking-wide text-[#0c6b53] dark:text-emerald-400">
                                            What this page is
                                        </p>
                                        <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                                            The Field App is your mobile-friendly workspace for{' '}
                                            <strong className="font-medium text-slate-800 dark:text-slate-100">on-site job execution and shift time logging</strong>.
                                            Time, field notes, and materials recorded here link directly to your{' '}
                                            <strong className="font-medium text-slate-800 dark:text-slate-100">Work Orders</strong>,{' '}
                                            <strong className="font-medium text-slate-800 dark:text-slate-100">Time Log &amp; Work Activity reports</strong>,{' '}
                                            <strong className="font-medium text-slate-800 dark:text-slate-100">Payroll</strong>, and{' '}
                                            <strong className="font-medium text-slate-800 dark:text-slate-100">Invoicing</strong>.
                                        </p>
                                    </div>

                                    <div className="space-y-1.5">
                                        <p className="text-xs font-semibold uppercase tracking-wide text-[#0c6b53] dark:text-emerald-400">
                                            How to use it
                                        </p>
                                        <ol className="list-decimal space-y-1.5 pl-4 text-slate-600 dark:text-slate-300 leading-relaxed">
                                            <li>
                                                <strong className="font-medium text-slate-800 dark:text-slate-100">Select a Work Order:</strong>{' '}
                                                Choose an assigned job from <em>My Jobs</em> (or switch to <em>All Jobs</em>, search by WO #, or tap <em>Create Work Order</em>). Selecting a job loads its site address, client contact actions, access instructions, and scheduled visits.
                                            </li>
                                            <li>
                                                <strong className="font-medium text-slate-800 dark:text-slate-100">Clock In &amp; Track Time:</strong>{' '}
                                                Tap <em>Clock In</em> to start the shift timer and automatically move the work order to <em>In Progress</em>. Use <em>Pause</em> for breaks—your timer stays saved even if you reload the page.
                                            </li>
                                            <li>
                                                <strong className="font-medium text-slate-800 dark:text-slate-100">Log Notes &amp; Materials:</strong>{' '}
                                                While clocked in, enter work performed, choose whether the labor is billable, append notes to the work order, and add any parts or materials used on site.
                                            </li>
                                            <li>
                                                <strong className="font-medium text-slate-800 dark:text-slate-100">Clock Out &amp; Complete:</strong>{' '}
                                                Tap <em>Clock Out</em> to save your time log (shifts under 1 minute are not saved). Mark individual visits done, then mark the entire work order completed when it is ready for invoicing.
                                            </li>
                                        </ol>
                                    </div>
                                </PopoverContent>
                            </Popover>
                        </div>
                        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                            Select an active work order, clock in on site, log field notes and materials, and complete jobs ready for invoicing.
                        </p>
                    </div>
                </div>
                )}

                <Card className="border-t-4 border-t-primary shadow-md">
                    <CardContent className="p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
                        <div className="flex items-center gap-3">
                            <div className="rounded-xl border bg-white p-1.5 shadow-xs">
                                <OgeemoIcon name="employees" className="h-8 w-8" framed={false} />
                            </div>
                            <div>
                                <div className="flex items-center gap-2">
                                    <h2 className="text-lg font-bold text-foreground">
                                        {profile?.displayName || user?.displayName || 'Employee'}
                                    </h2>
                                    <Badge variant="secondary" className="text-xs">
                                        ID: {workerRecord?.employeeNumber || profile?.employeeNumber || 'Unassigned'}
                                    </Badge>
                                </div>
                                <p className="text-xs text-muted-foreground">{user?.email}</p>
                            </div>
                        </div>

                        <div className="grid grid-cols-3 gap-3 w-full sm:w-auto">
                            <div className="rounded-lg border bg-muted/20 px-3 py-2 text-left">
                                <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">My Jobs</p>
                                <p className="text-lg font-bold text-primary">{myJobs.length}</p>
                            </div>
                            <div className="rounded-lg border bg-muted/20 px-3 py-2 text-left">
                                <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">All Open</p>
                                <p className="text-lg font-bold text-foreground">{activeJobs.length}</p>
                            </div>
                            <div className="rounded-lg border bg-muted/20 px-3 py-2 text-left">
                                <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Shift Status</p>
                                <p className={cn("text-sm font-bold mt-0.5", isClockedIn ? "text-green-600" : "text-muted-foreground")}>
                                    {isClockedIn ? (isTimerPaused ? 'Paused' : 'Clocked In') : 'Ready'}
                                </p>
                            </div>
                        </div>
                    </CardContent>
                </Card>
                <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
                  <div className="space-y-6 lg:col-span-6">
                    {viewedWorkOrderId ? (
                      <WorkOrderDetailView
                        key={viewedWorkOrderId}
                        workOrderId={viewedWorkOrderId}
                        onBack={() => void handleBackToJobs()}
                        onBackDisabled={isReturningToJobs}
                      />
                    ) : (
                    <Card className="shadow-md">
                      <CardHeader className="pb-3 border-b bg-muted/15 space-y-3">
                        <div>
                          <CardTitle className="text-base flex items-center gap-2">
                            <OgeemoIcon name="work-orders" className="h-5 w-5" />
                            1. Select Work Order ({filteredJobs.length})
                          </CardTitle>
                          <CardDescription className="text-xs mt-0.5">
                            Pick a work order below or click Select WO # to load it into the timer.
                          </CardDescription>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="inline-flex rounded-lg border bg-background p-0.5">
                            <Button
                              type="button"
                              size="sm"
                              variant={jobScopeFilter === 'my' ? 'default' : 'ghost'}
                              className="h-8 px-3 text-xs"
                              onClick={() => setJobScopeFilter('my')}
                            >
                              <User className="mr-1 h-3.5 w-3.5" /> My Jobs ({myJobs.length})
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant={jobScopeFilter === 'all' ? 'default' : 'ghost'}
                              className="h-8 px-3 text-xs"
                              onClick={() => setJobScopeFilter('all')}
                            >
                              <Users className="mr-1 h-3.5 w-3.5" /> All Jobs ({activeJobs.length})
                            </Button>
                          </div>

                          <Popover open={isWoPickerOpen} onOpenChange={setIsWoPickerOpen}>
                              <PopoverTrigger asChild>
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="default"
                                  disabled={isClockedIn}
                                  className="h-8 px-3 text-xs font-semibold shadow-sm"
                                >
                                  <Briefcase className="mr-1.5 h-3.5 w-3.5" />
                                  {selectedWorkOrder
                                    ? `Select WO #: ${selectedWorkOrder.workOrderNumber}`
                                    : 'Select WO #'}
                                  <ChevronDown className="ml-1.5 h-3.5 w-3.5 opacity-80" />
                                </Button>
                              </PopoverTrigger>
                              <PopoverContent className="w-80 p-0" align="end">
                                <Command>
                                  <CommandInput placeholder="Type WO #, client, or job title..." />
                                  <CommandList>
                                    <CommandEmpty>No open work orders found.</CommandEmpty>
                                    <CommandGroup heading="Open Work Orders">
                                      {activeJobs.map((wo) => (
                                        <CommandItem
                                          key={wo.id}
                                          value={`${wo.workOrderNumber} ${wo.title || ''} ${wo.companyName}`}
                                          onSelect={() => {
                                            setIsWoPickerOpen(false);
                                            handleOpenWorkOrder(wo);
                                          }}
                                        >
                                          <Check
                                            className={cn(
                                              'mr-2 h-4 w-4 shrink-0 text-primary',
                                              selectedWorkOrderId === wo.id ? 'opacity-100' : 'opacity-0',
                                            )}
                                          />
                                          <div className="min-w-0 flex-1">
                                            <span className="font-bold text-xs block">{wo.workOrderNumber}</span>
                                            <span className="truncate text-xs text-muted-foreground block">
                                              {wo.title ? `${wo.title} — ` : ''}{wo.companyName}
                                            </span>
                                          </div>
                                        </CommandItem>
                                      ))}
                                    </CommandGroup>
                                  </CommandList>
                                </Command>
                              </PopoverContent>
                            </Popover>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <div className="relative flex-1 min-w-[180px]">
                            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
                            <Input
                              value={searchQuery}
                              onChange={(e) => setSearchQuery(e.target.value)}
                              placeholder="Search WO #, client, title, or address..."
                              className="h-8 pl-8 text-xs bg-background"
                            />
                          </div>
                          <div className="inline-flex rounded-lg border bg-background p-0.5">
                            <Button
                              type="button"
                              size="sm"
                              variant={dateFilter === 'all' ? 'secondary' : 'ghost'}
                              className="h-7 px-2.5 text-xs"
                              onClick={() => setDateFilter('all')}
                            >
                              All Dates
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant={dateFilter === 'today' ? 'secondary' : 'ghost'}
                              className="h-7 px-2.5 text-xs"
                              onClick={() => setDateFilter('today')}
                            >
                              Today
                            </Button>
                          </div>
                        </div>
                      </CardHeader>
                      <CardContent className="pt-4">
                        <div className="space-y-2">
                        {jobsLoadError && (
                          <div className="flex items-center justify-between gap-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900">
                            <span className="flex items-center gap-1.5">
                              <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
                              Could not load the latest job queue. Check your connection and retry.
                            </span>
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              className="h-7 text-xs shrink-0"
                              onClick={() => void loadData()}
                            >
                              Retry
                            </Button>
                          </div>
                        )}
                        {filteredJobs.length === 0 ? (
                          <div className="rounded-lg border border-dashed p-5 text-xs text-muted-foreground text-center space-y-2">
                            <p>
                              {jobScopeFilter === 'my'
                                ? 'No open work orders are currently assigned to you under this filter.'
                                : 'No matching active work orders found.'}
                            </p>
                            {jobScopeFilter === 'my' && activeJobs.length > 0 && (
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                className="h-7 text-xs"
                                onClick={() => setJobScopeFilter('all')}
                              >
                                View All Team Jobs ({activeJobs.length})
                              </Button>
                            )}
                          </div>
                        ) : (
                          <div className="space-y-2.5 max-h-[34rem] overflow-y-auto pr-1">
                            {filteredJobs.map((wo) => {
                              const isSelected = selectedWorkOrderId === wo.id;
                              const assignedToMe = isJobAssignedToMe(wo);
                              const visitsForWo = jobVisits.filter((v) => v.workOrderId === wo.id && v.status !== 'cancelled');
                              const nextVisit = visitsForWo.find((v) => v.status !== 'completed') || visitsForWo[0];
                              const start = nextVisit?.scheduledStart || wo.scheduledStart || wo.scheduledDate;
                              return (
                                <div
                                  key={wo.id}
                                  onClick={() => handleSelectJob(wo)}
                                  className={cn(
                                    'rounded-xl border p-3.5 text-left transition cursor-pointer',
                                    isSelected
                                      ? 'border-primary bg-primary/5 ring-1 ring-primary'
                                      : 'bg-background hover:border-primary/40',
                                  )}
                                >
                                  <div className="flex items-start justify-between gap-2">
                                    <div className="min-w-0">
                                      <div className="flex flex-wrap items-center gap-1.5">
                                        <button
                                          type="button"
                                          onClick={(event) => {
                                            event.stopPropagation();
                                            handleOpenWorkOrder(wo);
                                          }}
                                          className="font-bold text-sm truncate text-primary underline underline-offset-2"
                                        >
                                          {wo.workOrderNumber}{wo.title ? ` — ${wo.title}` : ''}
                                        </button>
                                        {assignedToMe && (
                                          <Badge variant="secondary" className="text-[10px] px-1.5 py-0">
                                            Assigned to Me
                                          </Badge>
                                        )}
                                        {visitsForWo.length > 1 && (
                                          <Badge variant="outline" className="text-[10px] px-1.5 py-0">
                                            {visitsForWo.length} Visits
                                          </Badge>
                                        )}
                                      </div>
                                      <p className="text-xs text-muted-foreground truncate mt-0.5">{wo.companyName}</p>
                                    </div>
                                    <div className="flex items-center gap-1.5 shrink-0">
                                      <Badge variant="outline" className="text-[10px] capitalize">
                                        {wo.status.replace(/_/g, ' ')}
                                      </Badge>
                                      <Button
                                        type="button"
                                        size="sm"
                                        variant={isSelected ? 'default' : 'outline'}
                                        disabled={isClockedIn && !isSelected}
                                        className="h-7 px-2.5 text-xs"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          handleOpenWorkOrder(wo);
                                        }}
                                      >
                                        {isSelected ? (
                                          <>
                                            <Check className="mr-1 h-3 w-3" /> Open WO
                                          </>
                                        ) : (
                                          'Select WO'
                                        )}
                                      </Button>
                                    </div>
                                  </div>
                                  <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                                    {start && (
                                      <span className="inline-flex items-center gap-1">
                                        <Clock className="h-3 w-3 text-primary" />
                                        {format(new Date(start), 'MMM d, h:mm a')}
                                      </span>
                                    )}
                                    {wo.locationName && (
                                      <span className="inline-flex items-center gap-1 truncate">
                                        <MapPin className="h-3 w-3 text-primary" />
                                        <span className="truncate">{wo.locationName}</span>
                                      </span>
                                    )}
                                    {wo.assignedWorkerName && (
                                      <span className="inline-flex items-center gap-1 truncate">
                                        <User className="h-3 w-3" />
                                        <span className="truncate">{wo.assignedWorkerName}</span>
                                      </span>
                                    )}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                        </div>
                      </CardContent>
                    </Card>
                    )}
                  </div>

                  <div className="space-y-6 lg:col-span-6">
                    <Card className="shadow-md">
                      <CardHeader className="pb-3 border-b bg-muted/15">
                        <CardTitle className="text-base flex items-center gap-2">
                          <Clock className="h-4 w-4 text-primary" />
                          2. Shift Timer & Field Log
                        </CardTitle>
                      </CardHeader>
                      <CardContent className="space-y-5 pt-4">
                        <div className="rounded-lg border bg-primary/5 p-3 space-y-1">
                          <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                            {isClockedIn ? 'Timing job' : 'Job for this shift'}
                          </p>
                          {selectedWorkOrderId ? (
                            <>
                              <p className="text-sm font-bold">{isClockedIn ? timerJobTitle || selectedJobLabel : selectedJobLabel}</p>
                              {selectedWorkOrder?.companyName && (
                                <p className="text-xs text-muted-foreground">{selectedWorkOrder.companyName}</p>
                              )}
                              <p className="text-xs text-muted-foreground">
                                {sessionsLoadError
                                  ? 'Logged time unavailable'
                                  : `Logged today on this job: ${formatTimeDisplay(jobSecondsToday)}`}
                              </p>
                            </>
                          ) : (
                            <p className="text-sm text-muted-foreground">No job selected: location-only shift</p>
                          )}
                          {!isClockedIn && (
                            <Button type="button" variant="link" size="sm" className="h-auto p-0 text-xs" onClick={handleChangeJob}>
                              {selectedWorkOrderId ? 'Change job' : 'Choose a job'}
                            </Button>
                          )}
                        </div>
                        {!isClockedIn && (
                          <div className="space-y-2 animate-in fade-in slide-in-from-top-2">
                            <Label htmlFor="location">Work Location / Site Name</Label>
                                <div className="relative">
                                    <MapPin className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                                    <Input 
                                        id="location" 
                                        placeholder="Where are you working today?" 
                                        className="pl-10"
                                        value={location}
                                        onChange={(e) => setLocation(e.target.value)}
                                    />
                                </div>
                            </div>
                        )}

                        {isClockedIn && (
                          <div className="space-y-3 rounded-lg border bg-muted/15 p-3">
                            <div className="space-y-1.5">
                              <Label htmlFor="field-notes" className="text-xs font-bold">Work Performed / Field Notes</Label>
                              <Textarea
                                id="field-notes"
                                rows={3}
                                placeholder="Describe work completed, parts used, or site observations..."
                                value={sessionNotes}
                                onChange={(e) => setSessionNotes(e.target.value)}
                              />
                            </div>
                            <label className="flex items-center gap-2 text-xs font-medium cursor-pointer">
                              <Checkbox
                                checked={isBillable}
                                onCheckedChange={(checked) => setIsBillable(checked === true)}
                              />
                              <span>Mark session as billable client labor</span>
                            </label>
                            {selectedWorkOrder && (
                              <label className="flex items-center gap-2 text-xs font-medium cursor-pointer">
                                <Checkbox
                                  checked={appendNotesToWorkOrder}
                                  onCheckedChange={(checked) => setAppendNotesToWorkOrder(checked === true)}
                                />
                                <span>Also append field notes to {selectedWorkOrder.workOrderNumber}</span>
                              </label>
                            )}
                          </div>
                        )}

                        <ArticulatedShiftTimer
                            isClockedIn={isClockedIn}
                            isTimerPaused={isTimerPaused}
                            elapsedSeconds={elapsedTime}
                            pausedSeconds={pausedTime}
                            shiftStartTime={shiftStartTime}
                            location={location}
                            isBillable={isBillable}
                            billableRate={resolvedDisplayRate}
                            scheduledDurationSeconds={scheduledVisitDurationSeconds}
                            isSubmitting={isSubmitting}
                            onClockIn={() => void handleClockIn()}
                            onPauseResume={handlePauseResume}
                            onClockOut={() => void handleClockOut()}
                            onStampNote={handleStampFieldNote}
                        />
                    </CardContent>
                </Card>

                    {!viewedWorkOrderId && selectedWorkOrder && (
                      <Card className="border-primary/30 shadow-md">
                        <CardHeader className="pb-3 border-b bg-primary/5">
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div>
                              <CardTitle className="text-base text-primary">
                                {selectedWorkOrder.workOrderNumber} — {selectedWorkOrder.title || selectedWorkOrder.companyName}
                              </CardTitle>
                              <CardDescription className="text-xs font-medium text-foreground mt-0.5">
                                Client: {selectedWorkOrder.companyName}
                              </CardDescription>
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5">
                              {(selectedClientContact?.businessPhone || selectedClientContact?.cellPhone) && (
                                <Button asChild variant="outline" size="sm" className="h-7 px-2 text-xs">
                                  <a href={`tel:${selectedClientContact.businessPhone || selectedClientContact.cellPhone}`}>
                                    <Phone className="mr-1 h-3 w-3 text-primary" /> Call Client
                                  </a>
                                </Button>
                              )}
                              {selectedClientContact?.email && (
                                <Button asChild variant="outline" size="sm" className="h-7 px-2 text-xs">
                                  <a href={`mailto:${selectedClientContact.email}`}>
                                    <Mail className="mr-1 h-3 w-3 text-primary" /> Email
                                  </a>
                                </Button>
                              )}
                              {selectedWorkOrder.locationName && (
                                <Button asChild variant="outline" size="sm" className="h-7 px-2 text-xs">
                                  <a
                                    href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(selectedWorkOrder.locationName)}`}
                                    target="_blank"
                                    rel="noreferrer"
                                  >
                                    <MapPin className="mr-1 h-3 w-3 text-primary" /> Directions
                                  </a>
                                </Button>
                              )}
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                className="h-7 px-2 text-xs"
                                onClick={() => setViewedWorkOrderId(selectedWorkOrder.id)}
                              >
                                View Work Order
                              </Button>
                            </div>
                          </div>
                        </CardHeader>
                        <CardContent className="pt-4 space-y-4">
                          {selectedVisit?.accessNotes && (
                            <div className="rounded-lg bg-amber-50 p-3 text-xs text-amber-900 border border-amber-200">
                              <p className="font-bold uppercase tracking-wider text-[10px] mb-0.5">Site Access & Entry Instructions</p>
                              <p>{selectedVisit.accessNotes}</p>
                            </div>
                          )}

                          {selectedWorkOrder.notes && (
                            <div className="rounded-lg bg-muted/30 p-3 text-xs border">
                              <p className="font-bold uppercase tracking-wider text-[10px] text-muted-foreground mb-1">
                                Scope of Work & Technician Instructions
                              </p>
                              <p className="whitespace-pre-wrap leading-relaxed">{selectedWorkOrder.notes}</p>
                            </div>
                          )}

                          {selectedWorkOrderVisits.length > 0 && (
                            <div className="space-y-1.5">
                              <Label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                                Scheduled Visits ({selectedWorkOrderVisits.length})
                              </Label>
                              <div className="grid gap-2 sm:grid-cols-2">
                                {selectedWorkOrderVisits.map((v, idx) => {
                                  const isCurrentVisit = selectedVisit?.id === v.id;
                                  return (
                                    <div
                                      key={v.id}
                                      onClick={() => {
                                        if (!isClockedIn) {
                                          setSelectedVisitId(v.id);
                                          if (v.locationName) setLocation(v.locationName);
                                        }
                                      }}
                                      className={cn(
                                        'rounded-lg border p-2.5 text-xs cursor-pointer transition',
                                        isCurrentVisit ? 'border-primary bg-primary/5' : 'hover:bg-muted/40',
                                      )}
                                    >
                                      <div className="flex items-center justify-between gap-1">
                                        <span className="font-bold text-primary">Visit #{idx + 1}</span>
                                        <Badge variant="outline" className="text-[10px] capitalize">
                                          {v.status.replace(/_/g, ' ')}
                                        </Badge>
                                      </div>
                                      <p className="mt-1 font-medium truncate">{v.title}</p>
                                      <p className="text-muted-foreground">
                                        {format(new Date(v.scheduledStart), 'MMM d, h:mm a')} – {format(new Date(v.scheduledEnd), 'h:mm a')}
                                      </p>
                                      {v.status !== 'completed' && (
                                        <Button
                                          type="button"
                                          variant="outline"
                                          size="sm"
                                          className="mt-2 h-6 w-full text-[11px]"
                                          disabled={isSubmitting}
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            void handleMarkVisitCompleted(v);
                                          }}
                                        >
                                          <CheckCircle className="mr-1 h-3 w-3 text-green-600" /> Mark Visit #{idx + 1} Done
                                        </Button>
                                      )}
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          )}

                          {!showMaterials ? (
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              className="w-full justify-between border-dashed text-xs font-medium"
                              onClick={() => setShowMaterials(true)}
                            >
                              <span className="inline-flex items-center gap-1.5">
                                <Package className="h-3.5 w-3.5 text-primary" />
                                + Log Materials / Parts Used on Job
                              </span>
                              <span className="text-muted-foreground">
                                {workOrderItems.length > 0 ? `${workOrderItems.length} item(s)` : 'Optional'}
                              </span>
                            </Button>
                          ) : (
                            <div className="rounded-lg border bg-muted/15 p-3 space-y-2.5">
                              <div className="flex items-center justify-between">
                                <Label className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-muted-foreground">
                                  <Package className="h-3.5 w-3.5 text-primary" />
                                  Materials & Line Items on Job ({workOrderItems.length})
                                </Label>
                                <button
                                  type="button"
                                  onClick={() => setShowMaterials(false)}
                                  className="text-xs text-muted-foreground hover:text-foreground underline"
                                >
                                  Collapse
                                </button>
                              </div>
                              {workOrderItems.length > 0 && (
                                <div className="space-y-1 max-h-28 overflow-y-auto text-xs border-b pb-2">
                                  {workOrderItems.map((item, idx) => (
                                    <div key={item.id || idx} className="flex items-center justify-between gap-2">
                                      <span className="truncate">{item.description} (x{item.quantity})</span>
                                      <span className="font-mono font-medium">${(item.quantity * item.price).toFixed(2)}</span>
                                    </div>
                                  ))}
                                </div>
                              )}
                              <div className="grid gap-2 sm:grid-cols-12">
                                <Input
                                  placeholder="Add material / part used on site..."
                                  value={newPartDesc}
                                  onChange={(e) => setNewPartDesc(e.target.value)}
                                  className="h-8 text-xs sm:col-span-6 bg-background"
                                />
                                <Input
                                  type="number"
                                  min="1"
                                  step="1"
                                  placeholder="Qty"
                                  value={newPartQty}
                                  onChange={(e) => setNewPartQty(e.target.value)}
                                  className="h-8 text-xs sm:col-span-2 bg-background"
                                />
                                <Input
                                  type="number"
                                  min="0"
                                  step="0.01"
                                  placeholder="Price ($)"
                                  value={newPartPrice}
                                  onChange={(e) => setNewPartPrice(e.target.value)}
                                  className="h-8 text-xs sm:col-span-2 bg-background"
                                />
                                <Button
                                  type="button"
                                  size="sm"
                                  className="h-8 text-xs sm:col-span-2"
                                  onClick={handleAddFieldMaterial}
                                  disabled={isSavingPart}
                                >
                                  {isSavingPart ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
                                </Button>
                              </div>
                            </div>
                          )}

                          {selectedWorkOrder.status !== 'completed' && (
                            <div className="flex justify-end pt-1">
                              <Button
                                size="sm"
                                variant="outline"
                                className="text-xs border-green-200 text-green-700 hover:bg-green-50"
                                disabled={isSubmitting}
                                onClick={() => void handleMarkJobCompleted(selectedWorkOrder)}
                              >
                                <CheckCircle className="mr-1.5 h-3.5 w-3.5 text-green-600" />
                                Mark Entire Work Order Completed
                              </Button>
                            </div>
                          )}
                        </CardContent>
                      </Card>
                    )}
                  </div>
                </div>
            </main>

            {!embedded && (
                <footer className="p-4 text-center text-[10px] text-muted-foreground border-t bg-background">
                    <p>Ogeemo v1.2 | Logged in as {user?.email}</p>
                </footer>
            )}

            <CreateWorkOrderDialog
                open={isCreateWoOpen}
                onOpenChange={setIsCreateWoOpen}
                rolePreset={rolePreset}
                onCreated={async (newWorkOrderId) => {
                    await loadData();
                    if (!isClockedIn) {
                        setSelectedWorkOrderId(newWorkOrderId);
                    }
                }}
            />
        </div>
    );
}
