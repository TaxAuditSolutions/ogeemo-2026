'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { isValid, parseISO } from 'date-fns';
import {
  ArrowLeft,
  ChevronDown,
  ChevronRight,
  Clock,
  ExternalLink,
  LoaderCircle,
  Settings,
} from 'lucide-react';
import { OgeemoIcon, type OgeemoIconName } from '@/components/icons/ogeemo-icons';

import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { AgendaForm } from '@/components/meetings/agenda-form';
import { CreateWorkOrderDialog } from '@/components/accounting/create-work-order-dialog';
import { LogTimeDialog } from '@/components/reports/log-time-dialog';
import { CreateWorkScreen, type CreateWorkInitialValues } from '@/components/time/create-work-screen';
import { CustomizeShortcutsDialog } from '@/components/time/customize-shortcuts-dialog';
import { FileNoteScreen } from '@/components/time/file-note-screen';
import { LiveTimerScreen } from '@/components/time/live-timer-screen';
import { RecordIdeaScreen } from '@/components/time/record-idea-screen';
import { useAuth } from '@/context/auth-context';
import { useToast } from '@/hooks/use-toast';
import { useActivityReferenceData } from '@/hooks/use-activity-reference-data';
import { getUserProfile, updateUserProfile } from '@/core/user-profile-service';
import { resolveActivityManagerView, type ActivityManagerMode } from '@/lib/activity-manager-options';
import {
  DEFAULT_ACTIVITY_QUICK_SHORTCUT_IDS,
  readStoredQuickShortcutIds,
  resolveQuickShortcuts,
  sanitizeQuickShortcutIds,
  writeStoredQuickShortcutIds,
  type ActivityQuickShortcut,
} from '@/lib/activity-quick-shortcuts';
import { parseTimerState, timerElapsedSeconds } from '@/lib/timer-state';
import { formatTime } from '@/lib/utils';
import { getTaskById } from '@/services/project-service';
import { type Event as TaskEvent, type StoredTimerState } from '@/types/calendar-types';

const TIMER_STORAGE_KEY = 'activeTimeManagerEntry';

interface PrimaryActionCard {
  id: string;
  title: string;
  description: string;
  icon: OgeemoIconName;
  onSelect: () => void;
}

export function ActivityManagerHub() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const { user } = useAuth();
  const { toast } = useToast();
  const resolvedMode = resolveActivityManagerView(searchParams);

  const [activeMode, setActiveMode] = useState<ActivityManagerMode>(resolvedMode);
  const [isLogCompletedOpen, setIsLogCompletedOpen] = useState(false);
  const [isCreateWorkOrderOpen, setIsCreateWorkOrderOpen] = useState(false);
  const [isCustomizeShortcutsOpen, setIsCustomizeShortcutsOpen] = useState(false);
  const [quickShortcutIds, setQuickShortcutIds] = useState<string[]>([
    ...DEFAULT_ACTIVITY_QUICK_SHORTCUT_IDS,
  ]);
  const [logDialogDefaults, setLogDialogDefaults] = useState<{
    contactId: string | null;
    subject: string;
    notes: string;
  }>({ contactId: null, subject: '', notes: '' });
  const [eventToEdit, setEventToEdit] = useState<TaskEvent | null>(null);
  const [isLoadingEvent, setIsLoadingEvent] = useState(false);
  const [runningTimer, setRunningTimer] = useState<StoredTimerState | null>(null);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  const refData = useActivityReferenceData(true);

  const initialValues = useMemo<CreateWorkInitialValues>(() => {
    const startParam = searchParams?.get('start');
    const endParam = searchParams?.get('end');
    const parsedStart = startParam ? parseISO(startParam) : undefined;
    const parsedEnd = endParam ? parseISO(endParam) : undefined;
    return {
      title: searchParams?.get('title') || undefined,
      description: searchParams?.get('description') || undefined,
      notes: searchParams?.get('notes') || undefined,
      contactId: searchParams?.get('contactId') || null,
      projectId: searchParams?.get('projectId') || null,
      start: parsedStart && isValid(parsedStart) ? parsedStart : undefined,
      end: parsedEnd && isValid(parsedEnd) ? parsedEnd : undefined,
    };
  }, [searchParams]);

  // Hydrate Quick Access shortcuts instantly from localStorage, then sync from Firestore profile if available
  useEffect(() => {
    const localIds = readStoredQuickShortcutIds(user?.uid);
    setQuickShortcutIds(localIds);

    if (!user?.uid) return;
    let cancelled = false;
    void getUserProfile(user.uid)
      .then((profile) => {
        if (cancelled) return;
        const remote = profile?.preferences?.activityQuickShortcuts;
        if (Array.isArray(remote) && remote.length > 0) {
          const sanitized = writeStoredQuickShortcutIds(remote, user.uid);
          setQuickShortcutIds(sanitized);
        }
      })
      .catch(() => {
        // Keep local shortcuts if profile fetch fails
      });

    return () => {
      cancelled = true;
    };
  }, [user?.uid]);

  useEffect(() => {
    const nextMode = resolveActivityManagerView(searchParams);
    setActiveMode(nextMode);

    const eventIdParam = searchParams?.get('eventId') || searchParams?.get('logTimeFor');
    if (!eventIdParam) {
      setEventToEdit(null);
      setIsLoadingEvent(false);
      return;
    }

    let cancelled = false;
    setIsLoadingEvent(true);
    void getTaskById(eventIdParam)
      .then((loaded) => {
        if (cancelled) return;
        setEventToEdit(loaded);
        if (searchParams?.get('logTimeFor') && loaded) {
          setLogDialogDefaults({
            contactId: loaded.contactId ?? null,
            subject: loaded.title || '',
            notes: loaded.description || '',
          });
          setIsLogCompletedOpen(true);
        } else if (loaded && searchParams?.get('startTimer') !== 'true') {
          if (loaded.activityType === 'note') {
            setActiveMode('file-note');
          } else if (loaded.activityType === 'appointment') {
            setActiveMode('schedule-appointment');
          } else {
            setActiveMode('create-task');
          }
        }
      })
      .catch(() => {
        if (!cancelled) setEventToEdit(null);
      })
      .finally(() => {
        if (!cancelled) setIsLoadingEvent(false);
      });

    return () => {
      cancelled = true;
    };
  }, [searchParams]);

  useEffect(() => {
    const syncTimer = () => {
      const state = parseTimerState(localStorage.getItem(TIMER_STORAGE_KEY));
      if (state?.isActive) {
        const elapsed = timerElapsedSeconds(state);
        if (elapsed > 24 * 3600) {
          localStorage.removeItem(TIMER_STORAGE_KEY);
          setRunningTimer(null);
          setElapsedSeconds(0);
          return;
        }
        setRunningTimer(state);
        setElapsedSeconds(elapsed);
      } else {
        setRunningTimer(null);
        setElapsedSeconds(0);
      }
    };
    syncTimer();
    window.addEventListener('storage', syncTimer);
    const interval = setInterval(syncTimer, 1000);
    return () => {
      window.removeEventListener('storage', syncTimer);
      clearInterval(interval);
    };
  }, []);

  const navigateMode = (nextMode: ActivityManagerMode) => {
    setActiveMode(nextMode);
    if (nextMode === 'menu') {
      setEventToEdit(null);
      router.replace('/event-manager');
    } else {
      router.push(`/event-manager?mode=${nextMode}`);
    }
  };

  const handleSaveQuickShortcuts = async (nextIds: string[]) => {
    const sanitized = writeStoredQuickShortcutIds(sanitizeQuickShortcutIds(nextIds), user?.uid);
    setQuickShortcutIds(sanitized);

    if (user?.uid && user?.email) {
      try {
        const existingProfile = await getUserProfile(user.uid);
        await updateUserProfile(user.uid, user.email, {
          preferences: {
            ...(existingProfile?.preferences || {}),
            activityQuickShortcuts: sanitized,
          },
        });
      } catch {
        // Local storage already saved the selection; keep UX seamless
      }
    }

    toast({
      title: 'Shortcuts Updated',
      description: 'Your Activity Manager quick access bar has been saved.',
    });
  };

  const handleTriggerQuickShortcut = (shortcut: ActivityQuickShortcut) => {
    const { action } = shortcut;
    if (action.type === 'route') {
      router.push(action.href);
    } else if (action.type === 'mode') {
      navigateMode(action.mode);
    } else if (action.type === 'dialog' && action.dialog === 'work-order') {
      setIsCreateWorkOrderOpen(true);
    }
  };

  const activeQuickShortcuts = useMemo(
    () => resolveQuickShortcuts(quickShortcutIds),
    [quickShortcutIds],
  );

  if (refData.isLoading || isLoadingEvent) {
    return (
      <div className="flex h-full w-full items-center justify-center p-8">
        <LoaderCircle className="h-10 w-10 animate-spin text-primary" />
      </div>
    );
  }

  if (activeMode === 'create-task') {
    return (
      <CreateWorkScreen
        initialWorkType="task"
        eventToEdit={eventToEdit}
        initialValues={initialValues}
        data={refData}
        onBack={() => navigateMode('menu')}
        onSaved={() => navigateMode('menu')}
        onStartTimer={(ev) => {
          setEventToEdit(ev);
          router.push(`/event-manager?eventId=${encodeURIComponent(ev.id)}&startTimer=true`);
        }}
      />
    );
  }

  if (activeMode === 'schedule-appointment') {
    return (
      <CreateWorkScreen
        initialWorkType="appointment"
        eventToEdit={eventToEdit}
        initialValues={initialValues}
        data={refData}
        onBack={() => navigateMode('menu')}
        onSaved={() => navigateMode('menu')}
        onStartTimer={(ev) => {
          setEventToEdit(ev);
          router.push(`/event-manager?eventId=${encodeURIComponent(ev.id)}&startTimer=true`);
        }}
      />
    );
  }

  if (activeMode === 'timer') {
    return (
      <LiveTimerScreen
        data={refData}
        initialEvent={eventToEdit}
        initialTitle={initialValues.title}
        autoStart={searchParams?.get('startTimer') === 'true'}
        onBack={() => navigateMode('menu')}
        onSaved={() => navigateMode('menu')}
      />
    );
  }

  if (activeMode === 'file-note') {
    return (
      <FileNoteScreen
        data={refData}
        eventToEdit={eventToEdit?.activityType === 'note' ? eventToEdit : null}
        initialContactId={initialValues.contactId}
        onBack={() => navigateMode('menu')}
        onSaved={() => navigateMode('menu')}
      />
    );
  }

  if (activeMode === 'record-idea') {
    return (
      <RecordIdeaScreen
        onBack={() => navigateMode('menu')}
        onSaved={() => navigateMode('menu')}
      />
    );
  }

  if (activeMode === 'meeting-agenda') {
    return (
      <div className="mx-auto w-full max-w-4xl space-y-4 p-4 sm:p-6 text-black">
        <div className="flex items-center justify-between print:hidden">
          <button
            type="button"
            onClick={() => navigateMode('menu')}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-primary transition-colors"
          >
            <ArrowLeft className="h-4 w-4" /> Activity Manager
          </button>
          <Button asChild variant="outline" size="sm">
            <Link href="/meetings">
              View All Agendas <ExternalLink className="ml-2 h-3.5 w-3.5" />
            </Link>
          </Button>
        </div>
        <AgendaForm onSuccess={() => navigateMode('menu')} />
      </div>
    );
  }

  const primaryActions: PrimaryActionCard[] = [
    {
      id: 'create-work',
      title: 'Create or Schedule Work',
      description: 'Create a task, schedule an appointment or start a project.',
      icon: 'calendar',
      onSelect: () => navigateMode('create-task'),
    },
    {
      id: 'start-timer',
      title: 'Start a Timer',
      description: 'Track billable or non-billable time while you work.',
      icon: 'employee-time-log-report',
      onSelect: () => navigateMode('timer'),
    },
    {
      id: 'record-completed',
      title: 'Record Completed Work',
      description: 'Document work already performed and record time spent.',
      icon: 'to-do-list',
      onSelect: () => {
        setLogDialogDefaults({ contactId: null, subject: '', notes: '' });
        setIsLogCompletedOpen(true);
      },
    },
    {
      id: 'add-file-note',
      title: 'Add a File Note',
      description: 'Record conversations, instructions and important information.',
      icon: 'user-notes',
      onSelect: () => navigateMode('file-note'),
    },
  ];

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-6 sm:px-8 sm:py-8 space-y-8">
      {/* Live running timer strip — shown only when a session is active */}
      {runningTimer && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-primary/25 bg-primary/[0.07] dark:bg-primary/15 px-5 py-3.5">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white dark:bg-slate-900 border border-primary/20 text-primary">
              <Clock className="h-4.5 w-4.5" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                Timer running: {runningTimer.notes || 'Active Session'}
              </p>
              <p className="font-mono tabular-nums text-xs text-slate-600 dark:text-slate-400">
                Elapsed {formatTime(elapsedSeconds)}
                {runningTimer.isPaused ? ' · Paused' : ''}
              </p>
            </div>
          </div>
          <Button size="sm" onClick={() => navigateMode('timer')} className="shrink-0 whitespace-nowrap">
            Open Timer
          </Button>
        </div>
      )}

      {/* Header */}
      <header className="flex items-center gap-4">
        <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-2 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
          <OgeemoIcon name="activity-manager" className="h-10 w-10" framed={false} />
        </div>
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-2xl sm:text-3xl font-bold font-headline tracking-tight text-slate-900 dark:text-slate-100">
              Activity Manager
            </h1>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => toast({ title: 'Test button clicked' })}
            >
              test
            </Button>
          </div>
          <p className="mt-0.5 text-sm sm:text-base text-slate-500 dark:text-slate-400">
            What would you like to do?
          </p>
        </div>
      </header>

      {/* Primary 2x2 Action Grid */}
      <section aria-label="Primary activities" className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {primaryActions.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={item.onSelect}
            className="group flex w-full items-center gap-5 sm:gap-6 rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 px-6 py-6 sm:px-7 sm:py-7 text-left shadow-[0_1px_3px_rgba(15,23,42,0.04)] transition-all duration-150 hover:-translate-y-0.5 hover:border-primary/35 hover:shadow-[0_8px_20px_-10px_rgba(15,23,42,0.14)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
          >
            <div className="flex h-16 w-16 sm:h-[72px] sm:w-[72px] shrink-0 items-center justify-center transition-transform duration-150 group-hover:scale-[1.03]">
              <OgeemoIcon name={item.icon} className="h-full w-full" framed={false} />
            </div>

            <div className="h-14 w-px shrink-0 bg-slate-200/85 dark:bg-slate-800" aria-hidden="true" />

            <div className="min-w-0 flex-1">
              <h2 className="text-base sm:text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100 group-hover:text-primary transition-colors">
                {item.title}
              </h2>
              <p className="mt-1.5 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                {item.description}
              </p>
            </div>

            <ChevronRight className="h-5 w-5 shrink-0 text-primary/70 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-primary" />
          </button>
        ))}
      </section>

      {/* Quick Access Footer Strip */}
      <section
        aria-label="Quick access"
        className="border-t border-slate-200/85 dark:border-slate-800 pt-6 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
            Quick access
          </h2>

          <div className="flex items-center gap-2">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-9 text-xs sm:text-sm font-medium text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 whitespace-nowrap"
                >
                  More actions
                  <ChevronDown className="ml-1.5 h-3.5 w-3.5" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-60">
                <DropdownMenuItem onSelect={() => setIsCreateWorkOrderOpen(true)}>
                  <OgeemoIcon name="work-orders" className="mr-2.5 h-4 w-4" framed={false} />
                  Create a Work Order
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => navigateMode('meeting-agenda')}>
                  <OgeemoIcon name="meetings" className="mr-2.5 h-4 w-4" framed={false} />
                  Plan a Meeting Agenda
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => navigateMode('record-idea')}>
                  <OgeemoIcon name="idea-board" className="mr-2.5 h-4 w-4" framed={false} />
                  Record an Idea
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={() => router.push('/field-operations')}>
                  <OgeemoIcon name="field-app" className="mr-2.5 h-4 w-4" framed={false} />
                  Field Operations Hub
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setIsCustomizeShortcutsOpen(true)}
              className="h-9 rounded-lg border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs sm:text-sm font-medium text-primary hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              <Settings className="mr-1.5 h-3.5 w-3.5 text-slate-500" />
              Customize shortcuts
            </Button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          {activeQuickShortcuts.map((shortcut) => (
            <button
              key={shortcut.id}
              type="button"
              onClick={() => handleTriggerQuickShortcut(shortcut)}
              className="group flex items-center gap-3.5 rounded-xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-3.5 text-left shadow-[0_1px_2px_rgba(15,23,42,0.03)] transition-all duration-150 hover:-translate-y-0.5 hover:border-primary/35 hover:shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
            >
              <OgeemoIcon name={shortcut.icon} className="h-8 w-8 shrink-0" framed={false} />
              <span className="min-w-0 flex-1 truncate text-sm font-semibold text-slate-900 dark:text-slate-100 group-hover:text-primary transition-colors">
                {shortcut.label}
              </span>
              <ChevronRight className="h-4 w-4 shrink-0 text-primary/70 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-primary" />
            </button>
          ))}
        </div>
      </section>

      {isLogCompletedOpen && (
        <LogTimeDialog
          isOpen={isLogCompletedOpen}
          onOpenChange={(open) => {
            setIsLogCompletedOpen(open);
            if (!open && searchParams?.get('logTimeFor')) {
              router.replace('/event-manager');
            }
          }}
          workers={refData.workers}
          preselectedContactId={logDialogDefaults.contactId}
          initialSubject={logDialogDefaults.subject}
          initialNotes={logDialogDefaults.notes}
          onTimeLogged={() => {
            void refData.reloadEvents();
            if (searchParams?.get('logTimeFor')) {
              router.replace('/event-manager');
            }
          }}
        />
      )}

      <CreateWorkOrderDialog
        open={isCreateWorkOrderOpen}
        onOpenChange={setIsCreateWorkOrderOpen}
        onCreated={(workOrderId) => router.push(`/accounting/work-orders/${workOrderId}`)}
      />

      <CustomizeShortcutsDialog
        open={isCustomizeShortcutsOpen}
        onOpenChange={setIsCustomizeShortcutsOpen}
        selectedIds={quickShortcutIds}
        onSave={handleSaveQuickShortcuts}
      />
    </div>
  );
}
