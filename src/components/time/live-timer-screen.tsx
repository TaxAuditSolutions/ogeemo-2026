'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { ChevronLeft, LoaderCircle, Pause, Play, RotateCcw, Save, Square } from 'lucide-react';
import { OgeemoIcon } from '@/components/icons/ogeemo-icons';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Textarea } from '@/components/ui/textarea';
import { ClientPickerField, ProjectPickerField } from '@/components/time/activity-entity-pickers';
import { useAuth } from '@/context/auth-context';
import { useToast } from '@/hooks/use-toast';
import { type ActivityReferenceData } from '@/hooks/use-activity-reference-data';
import { DEFAULT_BILLABLE_RATE, resolveClientBillingRate } from '@/lib/activity-manager-options';
import { FIELD_TIMER_STORAGE_KEY, fieldTimerRunningBlock, parseTimerState, sessionEndMs, startTimerBlock, timerElapsedSeconds } from '@/lib/timer-state';
import { cn, formatTime } from '@/lib/utils';
import { addTask, getTaskById, updateTask } from '@/services/project-service';
import { type Contact } from '@/services/contact-service';
import { type Event as TaskEvent, type StoredTimerState, type TimeSession } from '@/types/calendar-types';

const TIMER_STORAGE_KEY = 'activeTimeManagerEntry';

type TimerWindow = Window & {
  __ogeemoTimerState?: StoredTimerState | null;
};

function broadcastTimerState(nextState: StoredTimerState | null) {
  const timerWindow = window as TimerWindow;
  if (nextState) {
    localStorage.setItem(TIMER_STORAGE_KEY, JSON.stringify(nextState));
    timerWindow.__ogeemoTimerState = nextState;
  } else {
    localStorage.removeItem(TIMER_STORAGE_KEY);
    timerWindow.__ogeemoTimerState = null;
  }
  window.dispatchEvent(new CustomEvent('timer-state-changed', { detail: nextState }));
}

interface LiveTimerScreenProps {
  data: ActivityReferenceData;
  initialEvent?: TaskEvent | null;
  initialTitle?: string;
  autoStart?: boolean;
  onBack: () => void;
  onSaved: () => void;
}

export function LiveTimerScreen({
  data,
  initialEvent = null,
  initialTitle = '',
  autoStart = false,
  onBack,
  onSaved,
}: LiveTimerScreenProps) {
  const { user } = useAuth();
  const { toast } = useToast();

  const [subject, setSubject] = useState(initialEvent?.title || initialTitle || '');
  const [selectedContactId, setSelectedContactId] = useState<string | null>(initialEvent?.contactId || null);
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(initialEvent?.projectId || null);
  const [description, setDescription] = useState(initialEvent?.description || '');
  const [isBillable, setIsBillable] = useState(initialEvent ? Boolean(initialEvent.isBillable) : true);
  const [billableRate, setBillableRate] = useState<number | ''>(
    typeof initialEvent?.billableRate === 'number' && initialEvent.billableRate > 0
      ? initialEvent.billableRate
      : DEFAULT_BILLABLE_RATE,
  );

  const [activeEvent, setActiveEvent] = useState<TaskEvent | null>(initialEvent);
  const [timerState, setTimerState] = useState<StoredTimerState | null>(null);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (initialEvent) {
      setActiveEvent(initialEvent);
      setSubject(initialEvent.title || '');
      setDescription(initialEvent.description || '');
      setSelectedContactId(initialEvent.contactId || null);
      setSelectedProjectId(initialEvent.projectId || null);
      setIsBillable(Boolean(initialEvent.isBillable));
      if (typeof initialEvent.billableRate === 'number' && initialEvent.billableRate > 0) {
        setBillableRate(initialEvent.billableRate);
      }
      if (autoStart) {
        const fieldBlock = fieldTimerRunningBlock(localStorage.getItem(FIELD_TIMER_STORAGE_KEY));
        const running = parseTimerState(localStorage.getItem(TIMER_STORAGE_KEY));
        const block = fieldBlock || startTimerBlock(running, initialEvent.id);
        if (!block) {
          const nextState: StoredTimerState = {
            eventId: initialEvent.id,
            notes: initialEvent.title,
            isActive: true,
            isPaused: false,
            startTime: Date.now(),
            pauseTime: null,
            totalPausedDuration: 0,
          };
          broadcastTimerState(nextState);
          setTimerState(nextState);
        }
      }
      return;
    }
    const saved = parseTimerState(localStorage.getItem(TIMER_STORAGE_KEY));
    if (!saved?.isActive) return;
    const initialElapsed = timerElapsedSeconds(saved);
    // Single sessions cannot exceed 24 hours; clear any stale timer left behind in localStorage from a past day.
    if (initialElapsed > 24 * 3600) {
      broadcastTimerState(null);
      setTimerState(null);
      setElapsedSeconds(0);
      return;
    }
    void getTaskById(saved.eventId)
      .then((ev) => {
        if (!ev) {
          broadcastTimerState(null);
          setTimerState(null);
          setElapsedSeconds(0);
          return;
        }
        setActiveEvent(ev);
        setTimerState(saved);
        setElapsedSeconds(timerElapsedSeconds(saved));
        setSubject(ev.title || '');
        setDescription(ev.description || '');
        setSelectedContactId(ev.contactId || null);
        setSelectedProjectId(ev.projectId || null);
        setIsBillable(Boolean(ev.isBillable));
        if (typeof ev.billableRate === 'number' && ev.billableRate > 0) {
          setBillableRate(ev.billableRate);
        }
      })
      .catch(() => {
        broadcastTimerState(null);
        setTimerState(null);
        setElapsedSeconds(0);
      });
  }, [initialEvent, autoStart]);

  const syncTimer = useCallback(() => {
    const saved = parseTimerState(localStorage.getItem(TIMER_STORAGE_KEY));
    if (saved?.isActive && activeEvent && saved.eventId === activeEvent.id) {
      setTimerState(saved);
      setElapsedSeconds(timerElapsedSeconds(saved));
    } else if (!saved?.isActive) {
      setTimerState(null);
      setElapsedSeconds(0);
    }
  }, [activeEvent]);

  useEffect(() => {
    syncTimer();
    window.addEventListener('storage', syncTimer);
    const interval = setInterval(syncTimer, 1000);
    return () => {
      window.removeEventListener('storage', syncTimer);
      clearInterval(interval);
    };
  }, [syncTimer]);

  const handleSelectContact = (contactId: string | null, contact?: Contact) => {
    setSelectedContactId(contactId);
    if (contactId) {
      const found = contact ?? data.contacts.find((c) => c.id === contactId);
      setBillableRate(resolveClientBillingRate(found, Number(billableRate) || DEFAULT_BILLABLE_RATE));
    }
  };


  const ensureEventForTimer = async (): Promise<TaskEvent | null> => {
    if (!user) return null;
    if (activeEvent) return activeEvent;
    const title = subject.trim() || 'Untitled Session';
    try {
      const created = await addTask({
        title,
        description: description.trim(),
        status: 'inProgress',
        position: 0,
        projectId: selectedProjectId,
        contactId: selectedContactId,
        workerId: user.uid,
        isBillable,
        billableRate: isBillable ? Number(billableRate) || 0 : 0,
        activityType: 'task',
        userId: user.uid,
      });
      setActiveEvent(created);
      if (!subject.trim()) setSubject(title);
      await data.reloadEvents();
      return created;
    } catch (error: any) {
      toast({ variant: 'destructive', title: 'Failed to start timer', description: error.message });
      return null;
    }
  };

  const handleStartTimer = async () => {
    if (!subject.trim()) {
      toast({ variant: 'destructive', title: 'What are you working on?', description: 'Enter a subject before starting the timer.' });
      return;
    }
    const fieldBlock = fieldTimerRunningBlock(localStorage.getItem(FIELD_TIMER_STORAGE_KEY));
    if (fieldBlock) {
      toast({ variant: 'destructive', title: 'Field shift timer is running', description: fieldBlock });
      return;
    }
    const running = parseTimerState(localStorage.getItem(TIMER_STORAGE_KEY));
    const block = startTimerBlock(running, activeEvent?.id ?? '');
    if (block && running && (!activeEvent || running.eventId !== activeEvent.id)) {
      toast({ variant: 'destructive', title: 'A timer is already running', description: block });
      return;
    }
    const ev = await ensureEventForTimer();
    if (!ev) return;

    const nextState: StoredTimerState = {
      eventId: ev.id,
      notes: subject.trim() || ev.title,
      isActive: true,
      isPaused: false,
      startTime: Date.now(),
      pauseTime: null,
      totalPausedDuration: 0,
    };
    broadcastTimerState(nextState);
    setTimerState(nextState);
    toast({ title: 'Timer Started', description: `Tracking time for "${nextState.notes}".` });
  };

  const handlePauseOrResume = () => {
    const saved = parseTimerState(localStorage.getItem(TIMER_STORAGE_KEY));
    if (!saved?.isActive) return;
    if (!saved.isPaused) {
      const paused: StoredTimerState = { ...saved, isPaused: true, pauseTime: Date.now() };
      broadcastTimerState(paused);
      setTimerState(paused);
    } else {
      const addPaused = Math.floor((Date.now() - (saved.pauseTime ?? Date.now())) / 1000);
      const resumed: StoredTimerState = {
        ...saved,
        isPaused: false,
        pauseTime: null,
        totalPausedDuration: saved.totalPausedDuration + Math.max(0, addPaused),
      };
      broadcastTimerState(resumed);
      setTimerState(resumed);
    }
  };

  const handleResetTimer = () => {
    broadcastTimerState(null);
    setTimerState(null);
    setElapsedSeconds(0);
  };

  const handleSave = async () => {
    if (!user || isSaving) return;
    if (!subject.trim()) {
      toast({ variant: 'destructive', title: 'Missing Information', description: 'Enter what you are working on before saving.' });
      return;
    }

    setIsSaving(true);
    try {
      const running = parseTimerState(localStorage.getItem(TIMER_STORAGE_KEY));
      const elapsed = running?.isActive ? timerElapsedSeconds(running) : elapsedSeconds;
      const existingSessions = activeEvent?.sessions || [];
      let nextSessions: TimeSession[] = [...existingSessions];

      if (running?.isActive && elapsed > 0) {
        const session: TimeSession = {
          id: `session_${Date.now()}`,
          startTime: new Date(running.startTime),
          endTime: new Date(sessionEndMs(running)),
          durationSeconds: elapsed,
          notes: description.trim(),
        };
        nextSessions = [...existingSessions, session];
      }

      const totalSeconds = nextSessions.reduce((acc, s) => acc + (Number(s.durationSeconds) || 0), 0);
      const payload = {
        title: subject.trim(),
        description: description.trim(),
        contactId: selectedContactId,
        projectId: selectedProjectId,
        workerId: user.uid,
        isBillable,
        billableRate: isBillable ? Number(billableRate) || 0 : 0,
        sessions: nextSessions,
        duration: totalSeconds,
        durationSource: nextSessions.length > 0 ? ('sessions' as const) : null,
        status: nextSessions.length > 0 ? ('done' as const) : ('inProgress' as const),
      };

      if (activeEvent) {
        await updateTask(activeEvent.id, payload);
      } else {
        await addTask({
          ...payload,
          position: 0,
          activityType: 'task',
          userId: user.uid,
        });
      }

      if (running?.isActive) {
        broadcastTimerState(null);
      }
      await data.reloadEvents();
      toast({
        title: nextSessions.length > existingSessions.length ? 'Session Logged & Saved' : 'Activity Saved',
      });
      onSaved();
    } catch (error: any) {
      toast({ variant: 'destructive', title: 'Failed to save', description: error.message });
    } finally {
      setIsSaving(false);
    }
  };

  const elapsedHours = elapsedSeconds / 3600;
  const numericRate = typeof billableRate === 'number' && Number.isFinite(billableRate) ? billableRate : 0;
  const estimatedBillableTotal = isBillable ? elapsedHours * numericRate : 0;
  const priorSessionsCount = activeEvent?.sessions?.length ?? 0;
  const priorSeconds = (activeEvent?.sessions ?? []).reduce(
    (sum, s) => sum + (Number(s.durationSeconds) || 0),
    0,
  );
  const timerStatusLabel = timerState?.isActive
    ? timerState.isPaused
      ? 'Paused'
      : 'Running'
    : 'Ready';

  return (
    <div className="mx-auto w-full max-w-5xl space-y-6 px-4 py-6 sm:px-8 sm:py-8">
      {/* Contextual back breadcrumb */}
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-1 text-sm font-medium text-[#0c6b53] dark:text-emerald-400 transition-opacity hover:opacity-80"
      >
        <ChevronLeft className="h-4 w-4" />
        <span>Back to Activity Manager</span>
      </button>

      {/* Header lockup matching Ogeemo Projects, Create Work & Log Time */}
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-2 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
            <OgeemoIcon name="employee-time-log-report" className="h-10 w-10" framed={false} />
          </div>
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold font-headline tracking-tight text-slate-900 dark:text-slate-100 leading-tight">
              Live Time Tracking
            </h1>
            <p className="mt-0.5 text-sm sm:text-base text-slate-500 dark:text-slate-400">
              Capture billable or non-billable time as you work.
            </p>
          </div>
        </div>

        {/* Clean unboxed live session telemetry */}
        <div className="flex items-center gap-2 text-sm tabular-nums">
          <span
            className={cn(
              'font-semibold',
              timerState?.isActive
                ? timerState.isPaused
                  ? 'text-amber-700 dark:text-amber-400'
                  : 'text-[#0c6b53] dark:text-emerald-400'
                : 'text-slate-500 dark:text-slate-400',
            )}
          >
            {timerStatusLabel}
          </span>
          <span className="text-slate-400" aria-hidden="true">
            ·
          </span>
          <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
            {formatTime(elapsedSeconds)}
          </span>
          {isBillable && elapsedSeconds > 0 && (
            <>
              <span className="text-slate-400" aria-hidden="true">
                ·
              </span>
              <span className="font-semibold text-[#0c6b53] dark:text-emerald-400">
                ${estimatedBillableTotal.toFixed(2)}
              </span>
            </>
          )}
        </div>
      </header>

      {/* Main Single-Elevation Form Card */}
      <section className="rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-7 shadow-[0_1px_2px_rgba(15,23,42,0.03)] space-y-6">
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_280px] lg:items-start">
          {/* Left column: Work Details & Billing */}
          <div className="space-y-5">
            <div className="space-y-1.5">
              <Label
                htmlFor="timer-subject"
                className="text-[13px] font-medium text-slate-700 dark:text-slate-200"
              >
                What are you working on?{' '}
                <span className="text-[#0c6b53] dark:text-emerald-400">*</span>
              </Label>
              <Input
                id="timer-subject"
                placeholder="e.g. Drafting an affidavit, Property maintenance, Client call..."
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                className="h-10 rounded-lg border-slate-200/90 dark:border-slate-700 bg-white dark:bg-slate-950/60"
                autoFocus
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <ClientPickerField
                data={data}
                selectedContactId={selectedContactId}
                onSelectContact={handleSelectContact}
                optionalLabel
              />
              <ProjectPickerField
                data={data}
                selectedProjectId={selectedProjectId}
                onSelectProject={setSelectedProjectId}
                optionalLabel
              />
            </div>

            <div className="space-y-1.5">
              <Label
                htmlFor="timer-description"
                className="text-[13px] font-medium text-slate-700 dark:text-slate-200"
              >
                Description{' '}
                <span className="font-normal text-slate-400 dark:text-slate-500">(optional)</span>
              </Label>
              <Textarea
                id="timer-description"
                rows={4}
                placeholder="Add details about the work you are doing..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="rounded-lg border-slate-200/90 dark:border-slate-700 bg-white dark:bg-slate-950/60 text-sm leading-relaxed resize-y"
              />
            </div>

            {/* Billing Selection */}
            <div className="space-y-3">
              <Label className="text-[13px] font-medium text-slate-700 dark:text-slate-200">
                Billing
              </Label>
              <RadioGroup
                value={isBillable ? 'billable' : 'non-billable'}
                onValueChange={(val) => setIsBillable(val === 'billable')}
                className="grid grid-cols-1 gap-3 sm:grid-cols-2"
              >
                <Label
                  htmlFor="timer-non-billable"
                  className={cn(
                    'flex cursor-pointer items-start gap-3 rounded-xl border px-4 py-3.5 transition-colors',
                    !isBillable
                      ? 'border-[1.5px] border-[#0c6b53] bg-emerald-50/40 dark:bg-emerald-950/25'
                      : 'border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-950/40 hover:border-slate-300 dark:hover:border-slate-700',
                  )}
                >
                  <RadioGroupItem value="non-billable" id="timer-non-billable" className="mt-0.5" />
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
                      Internal operations or payroll-only time
                    </span>
                  </div>
                </Label>

                <Label
                  htmlFor="timer-billable"
                  className={cn(
                    'flex cursor-pointer items-start gap-3 rounded-xl border px-4 py-3.5 transition-colors',
                    isBillable
                      ? 'border-[1.5px] border-[#0c6b53] bg-emerald-50/40 dark:bg-emerald-950/25'
                      : 'border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-950/40 hover:border-slate-300 dark:hover:border-slate-700',
                  )}
                >
                  <RadioGroupItem value="billable" id="timer-billable" className="mt-0.5" />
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
                      Track for client statements &amp; invoicing
                    </span>
                  </div>
                </Label>
              </RadioGroup>

              {isBillable && (
                <div className="flex flex-wrap items-end justify-between gap-4 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 px-4 py-3.5">
                  <div className="space-y-1.5 w-full sm:w-44">
                    <Label
                      htmlFor="timer-rate"
                      className="text-xs font-medium text-slate-600 dark:text-slate-400"
                    >
                      Hourly rate ($/hr)
                    </Label>
                    <div className="relative">
                      <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm font-medium text-slate-500">
                        $
                      </span>
                      <Input
                        id="timer-rate"
                        type="number"
                        min={0}
                        step="0.01"
                        className="h-9 rounded-lg border-slate-200/90 dark:border-slate-700 bg-white dark:bg-slate-900 pl-7 text-sm font-semibold tabular-nums"
                        value={billableRate}
                        onChange={(e) =>
                          setBillableRate(e.target.value === '' ? '' : Number(e.target.value))
                        }
                      />
                    </div>
                  </div>

                  <div className="text-left sm:text-right tabular-nums">
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {elapsedHours.toFixed(2)} hrs × ${numericRate.toFixed(2)}/hr
                    </p>
                    <p className="text-base font-bold text-[#0c6b53] dark:text-emerald-400">
                      ${estimatedBillableTotal.toFixed(2)}
                    </p>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Right column: Live Timer Console */}
          <div className="flex flex-col items-center justify-center rounded-xl border border-slate-200/85 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 p-6 text-center space-y-5">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-2 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
              <OgeemoIcon name="employee-time-log-report" className="h-10 w-10" framed={false} />
            </div>

            <div className="space-y-1">
              <p
                className={cn(
                  'text-xs font-semibold',
                  timerState?.isActive
                    ? timerState.isPaused
                      ? 'text-amber-700 dark:text-amber-400'
                      : 'text-[#0c6b53] dark:text-emerald-400'
                    : 'text-slate-500 dark:text-slate-400',
                )}
              >
                {timerStatusLabel}
              </p>
              <div className="font-mono tabular-nums text-4xl font-bold tracking-wider text-slate-900 dark:text-slate-100">
                {formatTime(elapsedSeconds)}
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                {elapsedHours.toFixed(2)} hrs elapsed
              </p>
            </div>

            {!timerState?.isActive ? (
              <Button
                type="button"
                className="h-10 w-full rounded-lg bg-[#0c6b53] hover:bg-[#095542] text-white text-sm font-semibold whitespace-nowrap"
                onClick={() => void handleStartTimer()}
              >
                <Play className="mr-2 h-4 w-4 fill-current" /> Start timer
              </Button>
            ) : (
              <div className="w-full space-y-2.5">
                <Button
                  type="button"
                  variant="outline"
                  className="h-10 w-full rounded-lg border-slate-200/90 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-medium whitespace-nowrap"
                  onClick={handlePauseOrResume}
                >
                  {timerState.isPaused ? (
                    <>
                      <Play className="mr-2 h-4 w-4" /> Resume timer
                    </>
                  ) : (
                    <>
                      <Pause className="mr-2 h-4 w-4" /> Pause timer
                    </>
                  )}
                </Button>
                <Button
                  type="button"
                  className="h-10 w-full rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold whitespace-nowrap"
                  onClick={() => void handleSave()}
                  disabled={isSaving}
                >
                  {isSaving ? (
                    <LoaderCircle className="mr-2 h-4 w-4 animate-spin" />
                  ) : (
                    <Square className="mr-2 h-4 w-4" />
                  )}
                  {isSaving ? 'Saving...' : 'Stop & save'}
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="w-full text-xs text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
                  onClick={handleResetTimer}
                >
                  <RotateCcw className="mr-1.5 h-3.5 w-3.5" /> Reset to 00:00:00
                </Button>
              </div>
            )}

            {priorSessionsCount > 0 && (
              <p className="w-full border-t border-slate-200/80 dark:border-slate-800 pt-3 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                Prior logged: {priorSessionsCount}{' '}
                {priorSessionsCount === 1 ? 'session' : 'sessions'} · {formatTime(priorSeconds)}
              </p>
            )}
          </div>
        </div>

        {/* Footer Actions */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-t border-slate-100 dark:border-slate-800 pt-5">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Saves directly to your tasks and Employee Time Log.
          </p>
          <div className="flex items-center gap-3 w-full sm:w-auto justify-end">
            <Button
              type="button"
              variant="outline"
              onClick={onBack}
              disabled={isSaving}
              className="h-10 rounded-lg border-slate-200/90 dark:border-slate-700 px-5 text-sm font-medium whitespace-nowrap"
            >
              Cancel
            </Button>
            <Button
              type="button"
              onClick={() => void handleSave()}
              disabled={isSaving}
              className="h-10 rounded-lg bg-[#0c6b53] hover:bg-[#095542] text-white px-6 text-sm font-semibold whitespace-nowrap"
            >
              {isSaving ? (
                <LoaderCircle className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <Save className="mr-2 h-4 w-4" />
              )}
              {isSaving ? 'Saving...' : 'Save session'}
            </Button>
          </div>
        </div>
      </section>
    </div>
  );
}
