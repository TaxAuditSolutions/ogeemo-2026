'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import {
    Clock, Play, Pause, LogIn, LogOut, Landmark, MapPin, User, LoaderCircle,
    Briefcase, CheckCircle, ExternalLink
} from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { format, isSameDay } from 'date-fns';
import { useRouter } from 'next/navigation';
import { Logo } from '../logo';
import { useAuth } from '@/context/auth-context';
import { getUserProfile, type UserProfile } from '@/core/user-profile-service';
import {
    getWorkOrders,
    getAllOrgJobVisits,
    updateWorkOrderStatus,
    updateWorkOrderFields,
    updateJobVisit,
    type WorkOrder,
    type JobVisit,
} from '@/core/accounting-service';
import { addTimeLog, getTimeLogs, type TimeLog } from '@/services/timelog-service';
import { timerElapsedSeconds } from '@/lib/timer-state';
import { getWorkers, type Worker } from '@/services/payroll-service';
import { getContactById } from '@/services/contact-service';
import { cn } from '@/lib/utils';

const formatTimeDisplay = (totalSeconds: number): string => {
    if (totalSeconds < 0) totalSeconds = 0;
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;
    return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
};

const FIELD_TIMER_KEY = 'fieldAppTimerState';

interface TimerState {
    startTime: number;
    isPaused: boolean;
    pauseTime: number | null;
    totalPausedDuration: number;
    location: string;
    workOrderId?: string | null;
    jobVisitId?: string | null;
    contactId?: string | null;
    contactName?: string | null;
    jobTitle?: string | null;
}

/** Reads the saved shift timer; anything damaged (corrupt, hand-edited) is null instead of a crash. */
function parseFieldTimer(raw: string | null): TimerState | null {
    if (!raw) return null;
    try {
        const value = JSON.parse(raw) as Partial<TimerState> | null;
        if (!value || typeof value !== 'object') return null;
        if (typeof value.startTime !== 'number' || !Number.isFinite(value.startTime)) return null;
        return {
            startTime: value.startTime,
            isPaused: value.isPaused === true,
            pauseTime: typeof value.pauseTime === 'number' && Number.isFinite(value.pauseTime) ? value.pauseTime : null,
            totalPausedDuration: typeof value.totalPausedDuration === 'number' && value.totalPausedDuration > 0 ? value.totalPausedDuration : 0,
            location: typeof value.location === 'string' ? value.location : '',
            workOrderId: typeof value.workOrderId === 'string' ? value.workOrderId : null,
            jobVisitId: typeof value.jobVisitId === 'string' ? value.jobVisitId : null,
            contactId: typeof value.contactId === 'string' ? value.contactId : null,
            contactName: typeof value.contactName === 'string' ? value.contactName : null,
            jobTitle: typeof value.jobTitle === 'string' ? value.jobTitle : null,
        };
    } catch {
        return null;
    }
}

export function FieldAppView() {
    const { user } = useAuth();
    const { toast } = useToast();
    const router = useRouter();

    const [profile, setProfile] = useState<UserProfile | null>(null);
    const [workerRecord, setWorkerRecord] = useState<Worker | null>(null);
    const [activeJobs, setActiveJobs] = useState<WorkOrder[]>([]);
    const [jobVisits, setJobVisits] = useState<JobVisit[]>([]);
    const [selectedWorkOrderId, setSelectedWorkOrderId] = useState<string>('');
    const [isClockedIn, setIsClockedIn] = useState(false);
    const [isTimerPaused, setIsTimerPaused] = useState(false);
    const [elapsedTime, setElapsedTime] = useState(0);
    const [location, setLocation] = useState('');
    const [sessionNotes, setSessionNotes] = useState('');
    const [isBillable, setIsBillable] = useState(true);
    const [todayLogs, setTodayLogs] = useState<TimeLog[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [isSubmitting, setIsSubmitting] = useState(false);

    const timerRef = useRef<NodeJS.Timeout | null>(null);

    const loadData = useCallback(async () => {
        if (!user) return;
        setIsLoading(true);
        try {
            const [userProfile, allWorkers, logs, fetchedWorkOrders, fetchedVisits] = await Promise.all([
                getUserProfile(user.uid),
                getWorkers(user.uid),
                getTimeLogs(user.uid),
                getWorkOrders(user.uid).catch(() => []),
                getAllOrgJobVisits().catch(() => []),
            ]);
            setProfile(userProfile);
            setTodayLogs(logs.filter(l => isSameDay(new Date(l.startTime), new Date())));
            setActiveJobs(
                fetchedWorkOrders.filter(
                    (wo) => wo.status === 'scheduled' || wo.status === 'in_progress' || wo.status === 'pending',
                ),
            );
            setJobVisits(fetchedVisits);

            let match = allWorkers.find(w => w.email && user.email && w.email.toLowerCase() === user.email.toLowerCase());
            if (!match && userProfile?.contactId) {
                match = allWorkers.find(w => w.id === userProfile.contactId);
            }
            if (!match && userProfile?.contactId) {
                const contact = await getContactById(userProfile.contactId);
                if (contact) {
                    match = contact as Worker;
                }
            }
            if (match) {
                setWorkerRecord(match);
            }

            const savedTimer = localStorage.getItem(FIELD_TIMER_KEY);
            if (savedTimer) {
                const state = parseFieldTimer(savedTimer);
                if (state) {
                    setIsClockedIn(true);
                    setIsTimerPaused(state.isPaused);
                    setLocation(state.location);
                    if (state.workOrderId) setSelectedWorkOrderId(state.workOrderId);
                    setElapsedTime(timerElapsedSeconds({ ...state, eventId: 'field', notes: '', isActive: true }));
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

    useEffect(() => {
        if (isClockedIn && !isTimerPaused) {
            timerRef.current = setInterval(() => {
                setElapsedTime(prev => prev + 1);
            }, 1000);
        } else {
            if (timerRef.current) clearInterval(timerRef.current);
        }
        return () => { if (timerRef.current) clearInterval(timerRef.current); };
    }, [isClockedIn, isTimerPaused]);

    const selectedWorkOrder = activeJobs.find((wo) => wo.id === selectedWorkOrderId) || null;
    const selectedVisit = selectedWorkOrder
        ? jobVisits.find((v) => v.workOrderId === selectedWorkOrder.id && v.status !== 'cancelled') || null
        : null;

    const handleSelectJob = (wo: WorkOrder) => {
        if (isClockedIn) return;
        if (selectedWorkOrderId === wo.id) {
            setSelectedWorkOrderId('');
            return;
        }
        setSelectedWorkOrderId(wo.id);
        setLocation(wo.locationName || wo.companyName || '');
    };

    const handleClockIn = async () => {
        if (localStorage.getItem(FIELD_TIMER_KEY) && isClockedIn) return;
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
        setIsTimerPaused(false);
        setElapsedTime(0);

        if (selectedWorkOrder && user) {
            try {
                const now = new Date(startTime);
                if (selectedWorkOrder.status === 'scheduled') {
                    await updateWorkOrderStatus(selectedWorkOrder.id, 'in_progress', user.uid);
                } else {
                    await updateWorkOrderFields(selectedWorkOrder.id, { arrivedAt: now, startedAt: now });
                }
                if (selectedVisit) {
                    await updateJobVisit(selectedVisit.id, { status: 'in_progress', arrivedAt: now, startedAt: now });
                }
                void loadData();
            } catch {
                // Non-blocking: local timer already started.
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
            setIsTimerPaused(false);
            setElapsedTime(0);
            toast({ variant: 'destructive', title: 'Shift could not be saved', description: 'The saved timer was damaged. Clock in again.' });
            setIsSubmitting(false);
            return;
        }

        try {
            // A paused shift ended when the pause began; clocking out later must not add the paused time.
            const endTime = new Date(state.isPaused && state.pauseTime ? state.pauseTime : Date.now());
            const startTime = new Date(state.startTime);
            const activeWo = activeJobs.find((wo) => wo.id === state.workOrderId) || selectedWorkOrder;

            const logData: Omit<TimeLog, 'id'> = {
                workerId: workerRecord?.id || user.uid,
                workerName: workerRecord?.name || profile?.displayName || user.displayName || user.email || 'Employee',
                contactId: state.contactId || activeWo?.contactId || null,
                contactName: state.contactName || activeWo?.companyName || null,
                workOrderId: state.workOrderId || activeWo?.id || null,
                jobVisitId: state.jobVisitId || null,
                startTime,
                endTime,
                durationSeconds: Math.min(timerElapsedSeconds({ ...state, eventId: 'field', notes: '', isActive: true }), Math.max(1, Math.round((endTime.getTime() - startTime.getTime()) / 1000))),
                location: state.location,
                subject: state.jobTitle || (activeWo ? `${activeWo.workOrderNumber} - ${activeWo.title || activeWo.companyName}` : `Field Shift @ ${state.location}`),
                notes: sessionNotes.trim() || `Mobile session logged via Field App at ${state.location}.`,
                userId: user.uid,
                status: 'unprocessed',
                isBillable,
                billableRate: workerRecord?.payRate || 85,
            };

            if (logData.durationSeconds < 60) {
                localStorage.removeItem(FIELD_TIMER_KEY);
                setIsClockedIn(false);
                setIsTimerPaused(false);
                setElapsedTime(0);
                toast({ title: 'Shift too short to log', description: 'Less than a minute was worked, so nothing was saved.' });
                return;
            }
            await addTimeLog(logData);

            if (state.workOrderId) {
                try {
                    await updateWorkOrderFields(state.workOrderId, { departedAt: endTime });
                } catch {
                    // Best-effort timestamp stamp.
                }
            }

            localStorage.removeItem(FIELD_TIMER_KEY);
            setIsClockedIn(false);
            setIsTimerPaused(false);
            setElapsedTime(0);
            setLocation('');
            setSessionNotes('');
            setSelectedWorkOrderId('');

            toast({ title: "Clock Out Successful", description: "Your field time has been saved and linked." });
            loadData();
        } catch (error: any) {
            toast({ variant: 'destructive', title: "Clock Out Failed", description: error.message });
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleMarkJobCompleted = async (wo: WorkOrder) => {
        if (!user) return;
        setIsSubmitting(true);
        try {
            if (wo.status === 'scheduled') {
                await updateWorkOrderStatus(wo.id, 'in_progress', user.uid);
            }
            await updateWorkOrderStatus(wo.id, 'completed', user.uid);
            toast({ title: 'Job Completed', description: `${wo.workOrderNumber} has been marked completed.` });
            await loadData();
        } catch (error: any) {
            toast({ variant: 'destructive', title: 'Could not complete job', description: error.message });
        } finally {
            setIsSubmitting(false);
        }
    };

    if (isLoading) {
        return (
            <div className="flex h-screen w-full items-center justify-center">
                <LoaderCircle className="h-10 w-10 animate-spin text-primary" />
            </div>
        );
    }

    return (
        <div className="flex flex-col min-h-screen bg-muted/20">
            <header className="flex items-center justify-between p-4 border-b bg-background shadow-sm">
                <Logo />
                <div className="flex items-center gap-2">
                    <Button variant="outline" size="sm" onClick={() => router.push('/field-operations')}>
                        <MapPin className="mr-2 h-4 w-4" /> Field Ops Hub
                    </Button>
                    <Button variant="ghost" size="sm" onClick={() => router.push('/action-manager')}>
                        <Landmark className="mr-2 h-4 w-4" /> Hub
                    </Button>
                </div>
            </header>

            <main className="flex-1 p-4 max-w-lg mx-auto w-full space-y-6">
                <Card className="border-t-4 border-t-primary shadow-lg">
                    <CardHeader className="text-center pb-2">
                        <div className="mx-auto bg-primary/10 p-3 rounded-full w-fit mb-2">
                            <User className="h-6 w-6 text-primary" />
                        </div>
                        <CardTitle className="text-xl">{profile?.displayName || user?.displayName || 'Employee'}</CardTitle>
                        <CardDescription className="flex flex-col gap-1">
                            <span>{user?.email}</span>
                            <span className="font-bold text-primary">ID: {workerRecord?.employeeNumber || profile?.employeeNumber || 'Not Assigned'}</span>
                        </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-6 pt-4">
                        <div className="space-y-2">
                            <Label className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-muted-foreground">
                                <Briefcase className="h-3.5 w-3.5" /> Assigned / Active Jobs ({activeJobs.length})
                            </Label>
                            {activeJobs.length === 0 ? (
                                <p className="rounded-lg border border-dashed p-3 text-xs text-muted-foreground text-center">
                                    No active work orders currently scheduled. You can still clock in with a site location below.
                                </p>
                            ) : (
                                <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                                    {activeJobs.map((wo) => {
                                        const isSelected = selectedWorkOrderId === wo.id;
                                        const visit = jobVisits.find((v) => v.workOrderId === wo.id && v.status !== 'cancelled');
                                        const start = visit?.scheduledStart || wo.scheduledStart || wo.scheduledDate;
                                        return (
                                            <div
                                                key={wo.id}
                                                onClick={() => handleSelectJob(wo)}
                                                className={cn(
                                                    'rounded-lg border p-3 text-left transition cursor-pointer',
                                                    isSelected
                                                        ? 'border-primary bg-primary/5 ring-1 ring-primary'
                                                        : 'bg-background hover:border-primary/40',
                                                )}
                                            >
                                                <div className="flex items-start justify-between gap-2">
                                                    <div className="min-w-0">
                                                        <p className="font-bold text-sm truncate">
                                                            {wo.workOrderNumber}{wo.title ? ` — ${wo.title}` : ''}
                                                        </p>
                                                        <p className="text-xs text-muted-foreground truncate">{wo.companyName}</p>
                                                    </div>
                                                    <Badge variant="outline" className="text-[10px] shrink-0">
                                                        {wo.status.replace(/_/g, ' ')}
                                                    </Badge>
                                                </div>
                                                <div className="mt-2 space-y-1 text-xs text-muted-foreground">
                                                    {start && (
                                                        <p className="flex items-center gap-1">
                                                            <Clock className="h-3 w-3" />
                                                            {format(new Date(start), 'MMM d, h:mm a')}
                                                        </p>
                                                    )}
                                                    {wo.locationName && (
                                                        <p className="flex items-center gap-1">
                                                            <MapPin className="h-3 w-3" />
                                                            <span className="truncate">{wo.locationName}</span>
                                                            <a
                                                                href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(wo.locationName)}`}
                                                                target="_blank"
                                                                rel="noreferrer"
                                                                onClick={(e) => e.stopPropagation()}
                                                                className="ml-auto inline-flex items-center gap-0.5 text-primary hover:underline"
                                                            >
                                                                Map <ExternalLink className="h-2.5 w-2.5" />
                                                            </a>
                                                        </p>
                                                    )}
                                                    {visit?.accessNotes && (
                                                        <p className="rounded bg-amber-50 px-2 py-1 text-[11px] text-amber-900 border border-amber-200 mt-1">
                                                            <strong>Access:</strong> {visit.accessNotes}
                                                        </p>
                                                    )}
                                                    {wo.notes && isSelected && (
                                                        <p className="rounded bg-muted/40 px-2 py-1 text-[11px] mt-1">
                                                            <strong>Scope:</strong> {wo.notes}
                                                        </p>
                                                    )}
                                                </div>
                                                {isSelected && wo.status === 'in_progress' && (
                                                    <div className="mt-2 pt-2 border-t flex justify-end">
                                                        <Button
                                                            size="sm"
                                                            variant="outline"
                                                            className="h-7 text-xs"
                                                            disabled={isSubmitting}
                                                            onClick={(e) => {
                                                                e.stopPropagation();
                                                                void handleMarkJobCompleted(wo);
                                                            }}
                                                        >
                                                            <CheckCircle className="mr-1 h-3 w-3 text-green-600" />
                                                            Mark Job Completed
                                                        </Button>
                                                    </div>
                                                )}
                                            </div>
                                        );
                                    })}
                                </div>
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
                                        rows={2}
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
                            </div>
                        )}

                        <div className="text-center py-8 bg-muted/30 rounded-xl border border-dashed border-muted-foreground/30 relative">
                            {isClockedIn && (
                                <Badge className="absolute top-2 right-2 bg-green-500">Active</Badge>
                            )}
                            <p className="text-xs font-semibold text-muted-foreground uppercase tracking-widest mb-1">Elapsed Work Time</p>
                            <p className={cn("text-5xl font-bold font-mono", isTimerPaused ? 'text-muted-foreground' : 'text-primary')}>
                                {formatTimeDisplay(elapsedTime)}
                            </p>
                            {isClockedIn && (
                                <p className="text-xs text-muted-foreground mt-2 flex items-center justify-center gap-1">
                                    <MapPin className="h-3 w-3" /> {location}
                                </p>
                            )}
                        </div>

                        <div className="grid grid-cols-2 gap-4">
                            {!isClockedIn ? (
                                <Button size="lg" className="col-span-2 h-14 text-lg shadow-md" onClick={handleClockIn}>
                                    <LogIn className="mr-2 h-5 w-5" /> Clock In
                                </Button>
                            ) : (
                                <>
                                    <Button size="lg" variant="outline" className="h-14 border-2" onClick={handlePauseResume}>
                                        {isTimerPaused ? <Play className="mr-2 h-5 w-5" /> : <Pause className="mr-2 h-5 w-5" />}
                                        {isTimerPaused ? "Resume" : "Pause"}
                                    </Button>
                                    <Button size="lg" variant="destructive" className="h-14 shadow-md" onClick={handleClockOut} disabled={isSubmitting}>
                                        {isSubmitting ? <LoaderCircle className="mr-2 h-4 w-4 animate-spin" /> : <LogOut className="mr-2 h-4 w-4" />}
                                        Clock Out
                                    </Button>
                                </>
                            )}
                        </div>
                    </CardContent>
                </Card>

                <div className="space-y-4">
                    <h3 className="font-bold flex items-center gap-2 px-1">
                        <Clock className="h-4 w-4 text-primary" /> Today's Sessions
                    </h3>
                    {todayLogs.length > 0 ? (
                        <div className="space-y-3">
                            {todayLogs.map(log => (
                                <Card key={log.id} className="bg-background/50">
                                    <CardContent className="p-4 flex justify-between items-center">
                                        <div>
                                            <p className="font-semibold text-sm">{log.location || 'Generic Site'}</p>
                                            <p className="text-xs text-muted-foreground">{format(new Date(log.startTime), 'p')} - {format(new Date(log.endTime), 'p')}</p>
                                        </div>
                                        <div className="text-right">
                                            <p className="font-mono font-bold text-primary">{formatTimeDisplay(log.durationSeconds)}</p>
                                        </div>
                                    </CardContent>
                                </Card>
                            ))}
                        </div>
                    ) : (
                        <div className="text-center p-10 border-2 border-dashed rounded-lg bg-background/50 text-muted-foreground italic text-sm">
                            No sessions logged for today yet.
                        </div>
                    )}
                </div>
            </main>

            <footer className="p-4 text-center text-[10px] text-muted-foreground border-t bg-background">
                <p>Ogeemo v1.2 | Logged in as {user?.email}</p>
            </footer>
        </div>
    );
}
