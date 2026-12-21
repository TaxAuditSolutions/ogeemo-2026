'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, Pause, Play, RotateCcw, Square } from 'lucide-react';
import { OgeemoIcon } from '@/components/icons/ogeemo-icons';

import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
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

  return (
    <div className="mx-auto w-full max-w-4xl space-y-4 p-4 sm:p-6 text-black">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-primary transition-colors"
      >
        <ArrowLeft className="h-4 w-4" /> Activity Manager
      </button>

      <Card className="shadow-md border-black/10">
        <CardContent className="p-6 sm:p-8 space-y-6">
          <div className="flex items-start gap-4 border-b pb-5">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border bg-white p-1.5 shadow-xs">
              <OgeemoIcon name="activity-manager" className="h-9 w-9" framed={false} />
            </div>
            <div>
              <h1 className="text-2xl font-bold font-headline text-primary">Live Time Tracking</h1>
              <p className="text-sm text-muted-foreground mt-0.5">
                Capture billable or non-billable time as you work.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-8 lg:grid-cols-[1fr,260px]">
            <div className="space-y-5">
              <div className="space-y-2">
                <Label htmlFor="timer-subject" className="text-sm font-semibold">
                  What are you working on? <span className="text-destructive">*</span>
                </Label>
                <Input
                  id="timer-subject"
                  placeholder="e.g. Drafting an affidavit, Property maintenance, Client call..."
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  autoFocus
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <ClientPickerField
                  data={data}
                  selectedContactId={selectedContactId}
                  onSelectContact={handleSelectContact}
                />
                <ProjectPickerField
                  data={data}
                  selectedProjectId={selectedProjectId}
                  onSelectProject={setSelectedProjectId}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="timer-description" className="text-sm font-semibold">
                  Description
                </Label>
                <Textarea
                  id="timer-description"
                  rows={4}
                  placeholder="Add details about the work you are doing..."
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                />
              </div>

              <div className="space-y-3">
                <Label className="text-sm font-semibold">Billing</Label>
                <RadioGroup
                  value={isBillable ? 'billable' : 'non-billable'}
                  onValueChange={(val) => setIsBillable(val === 'billable')}
                  className="grid grid-cols-1 gap-3 sm:grid-cols-2"
                >
                  <Label
                    htmlFor="timer-non-billable"
                    className={cn(
                      'flex cursor-pointer items-center gap-3 rounded-lg border p-3.5 font-medium transition-colors',
                      !isBillable ? 'border-primary bg-primary/10 text-primary' : 'hover:bg-muted/40',
                    )}
                  >
                    <RadioGroupItem value="non-billable" id="timer-non-billable" />
                    <span>Non-billable</span>
                  </Label>
                  <Label
                    htmlFor="timer-billable"
                    className={cn(
                      'flex cursor-pointer items-center gap-3 rounded-lg border p-3.5 font-medium transition-colors',
                      isBillable ? 'border-primary bg-primary/10 text-primary' : 'hover:bg-muted/40',
                    )}
                  >
                    <RadioGroupItem value="billable" id="timer-billable" />
                    <span>Billable</span>
                  </Label>
                </RadioGroup>

                {isBillable && (
                  <div className="flex items-center gap-3 pt-1">
                    <Label htmlFor="timer-rate" className="text-xs text-muted-foreground">
                      Client Rate ($/hr):
                    </Label>
                    <div className="relative w-32">
                      <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">
                        $
                      </span>
                      <Input
                        id="timer-rate"
                        type="number"
                        min={0}
                        step="0.01"
                        className="h-8 pl-6 text-xs"
                        value={billableRate}
                        onChange={(e) => setBillableRate(e.target.value === '' ? '' : Number(e.target.value))}
                      />
                    </div>
                  </div>
                )}
              </div>
            </div>



            <div className="flex flex-col items-center justify-center rounded-xl border bg-muted/10 p-6 text-center space-y-5">
              <div className="flex h-16 w-16 items-center justify-center rounded-2xl border bg-white p-2 shadow-sm">
                <OgeemoIcon
                  name="activity-manager"
                  className={cn('h-12 w-12', timerState?.isActive && !timerState.isPaused && 'animate-pulse')}
                  framed={false}
                />
              </div>

              <div>
                <div className="font-mono text-4xl font-bold tracking-wider text-foreground">
                  {formatTime(elapsedSeconds)}
                </div>
                {timerState?.isActive && (
                  <span
                    className={cn(
                      'mt-1 inline-block rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase',
                      timerState.isPaused ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-700',
                    )}
                  >
                    {timerState.isPaused ? 'Paused' : 'Running'}
                  </span>
                )}
              </div>

              {!timerState?.isActive ? (
                <Button type="button" size="lg" className="w-full font-semibold" onClick={() => void handleStartTimer()}>
                  <Play className="mr-2 h-4 w-4 fill-current" /> Start Timer
                </Button>
              ) : (
                <div className="w-full space-y-2">
                  <Button type="button" variant="outline" className="w-full" onClick={handlePauseOrResume}>
                    {timerState.isPaused ? (
                      <>
                        <Play className="mr-2 h-4 w-4" /> Resume Timer
                      </>
                    ) : (
                      <>
                        <Pause className="mr-2 h-4 w-4" /> Pause Timer
                      </>
                    )}
                  </Button>
                  <Button type="button" variant="destructive" className="w-full" onClick={() => void handleSave()} disabled={isSaving}>
                    <Square className="mr-2 h-4 w-4" /> Stop &amp; Save
                  </Button>
                  <Button type="button" variant="ghost" size="sm" className="w-full text-xs text-muted-foreground" onClick={handleResetTimer}>
                    <RotateCcw className="mr-1.5 h-3.5 w-3.5" /> Reset to 00:00:00
                  </Button>
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 border-t pt-5">
            <Button type="button" variant="outline" onClick={onBack} disabled={isSaving}>
              Cancel
            </Button>
            <Button type="button" onClick={() => void handleSave()} disabled={isSaving}>
              {isSaving ? 'Saving...' : 'Save'}
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
