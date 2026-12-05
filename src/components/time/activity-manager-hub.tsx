'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { isValid, parseISO } from 'date-fns';
import {
  ArrowLeft,
  Calculator,
  Calendar as CalendarIcon,
  CalendarCheck,
  ChevronRight,
  ClipboardCheck,
  ClipboardList,
  Clock,
  ExternalLink,
  FileText,
  FolderPlus,
  Landmark,
  Lightbulb,
  LoaderCircle,
  MapPin,
  Briefcase,
  Timer,
  Users,
} from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { AgendaForm } from '@/components/meetings/agenda-form';
import { CreateWorkOrderDialog } from '@/components/accounting/create-work-order-dialog';
import { LogTimeDialog } from '@/components/reports/log-time-dialog';
import { CreateWorkScreen, type CreateWorkInitialValues } from '@/components/time/create-work-screen';
import { FileNoteScreen } from '@/components/time/file-note-screen';
import { LiveTimerScreen } from '@/components/time/live-timer-screen';
import { RecordIdeaScreen } from '@/components/time/record-idea-screen';
import { useActivityReferenceData } from '@/hooks/use-activity-reference-data';
import { resolveActivityManagerView, type ActivityManagerMode } from '@/lib/activity-manager-options';
import { parseTimerState, timerElapsedSeconds } from '@/lib/timer-state';
import { formatTime } from '@/lib/utils';
import { getTaskById } from '@/services/project-service';
import { type Event as TaskEvent, type StoredTimerState } from '@/types/calendar-types';

const TIMER_STORAGE_KEY = 'activeTimeManagerEntry';

interface HubCardItem {
  id: string;
  title: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
  onSelect: () => void;
}

export function ActivityManagerHub() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const resolvedMode = resolveActivityManagerView(searchParams);

  const [activeMode, setActiveMode] = useState<ActivityManagerMode>(resolvedMode);
  const [isLogCompletedOpen, setIsLogCompletedOpen] = useState(false);
  const [isCreateWorkOrderOpen, setIsCreateWorkOrderOpen] = useState(false);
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

  const groups: { heading: string; items: HubCardItem[] }[] = [
    {
      heading: 'Plan work',
      items: [
        {
          id: 'create-task',
          title: 'Create a Task',
          description: 'Something that needs to get done, with a start date, due date and priority.',
          icon: ClipboardList,
          onSelect: () => navigateMode('create-task'),
        },
        {
          id: 'schedule-appointment',
          title: 'Schedule an Appointment',
          description: 'A meeting, call or site visit at a set date and time.',
          icon: CalendarCheck,
          onSelect: () => navigateMode('schedule-appointment'),
        },
        {
          id: 'start-project',
          title: 'Start a Project',
          description: 'A larger body of work made up of several tasks.',
          icon: FolderPlus,
          onSelect: () => router.push('/projects/create'),
        },
        {
          id: 'meeting-agenda',
          title: 'Plan a Meeting Agenda',
          description: 'Prepare topics, attendees, durations and action items for an upcoming meeting.',
          icon: Users,
          onSelect: () => navigateMode('meeting-agenda'),
        },
      ],
    },
    {
      heading: 'Track time',
      items: [
        {
          id: 'start-timer',
          title: 'Start a Timer',
          description: 'Capture billable or non-billable time as you work.',
          icon: Timer,
          onSelect: () => navigateMode('timer'),
        },
        {
          id: 'record-completed',
          title: 'Record Completed Work',
          description: 'Document work already performed and record time spent.',
          icon: ClipboardCheck,
          onSelect: () => {
            setLogDialogDefaults({ contactId: null, subject: '', notes: '' });
            setIsLogCompletedOpen(true);
          },
        },
      ],
    },
    {
      heading: 'Field & Job Work',
      items: [
        {
          id: 'create-work-order',
          title: 'Create a Work Order',
          description: 'Start a new client job with location, access notes, initial line items, and optional employee scheduling.',
          icon: Briefcase,
          onSelect: () => setIsCreateWorkOrderOpen(true),
        },
        {
          id: 'field-operations',
          title: 'Field Operations Hub',
          description: 'Dispatch work orders, manage locations and employees, track field time, and follow jobs to completion.',
          icon: MapPin,
          onSelect: () => router.push('/field-operations'),
        },
      ],
    },
    {
      heading: 'Money, Loans & Accounting',
      items: [
        {
          id: 'loan-manager',
          title: 'Loan Manager (Borrowed & Lent)',
          description: 'Record and track loans payable (money borrowed) and loans receivable (money lent by the company), terms, and payments.',
          icon: Landmark,
          onSelect: () => router.push('/accounting/loan-manager'),
        },
        {
          id: 'accounting-hub',
          title: 'Accounting & Billing Hub',
          description: 'Create invoices, pay supplier bills, scan receipts, reconcile bank statements, and run payroll.',
          icon: Calculator,
          onSelect: () => router.push('/accounting'),
        },
      ],
    },
    {
      heading: 'Keep on file',
      items: [
        {
          id: 'add-file-note',
          title: 'Add a File Note',
          description:
            'Keep information about a client on file for reference: preferences, instructions, conversations and important details.',
          icon: FileText,
          onSelect: () => navigateMode('file-note'),
        },
        {
          id: 'record-idea',
          title: 'Record an Idea',
          description:
            'Capture a business, service or project idea on your Idea Board before it becomes a task or project.',
          icon: Lightbulb,
          onSelect: () => navigateMode('record-idea'),
        },
      ],
    },
  ];

  return (
    <div className="mx-auto w-full max-w-5xl space-y-6 p-4 sm:p-8 text-black">
      {runningTimer && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-primary/30 bg-primary/10 px-4 py-3">
          <div className="flex items-center gap-3">
            <Clock className="h-5 w-5 animate-pulse text-primary" />
            <div>
              <p className="text-sm font-bold text-primary">
                Timer running: {runningTimer.notes || 'Active Session'}
              </p>
              <p className="font-mono text-xs text-muted-foreground">
                Elapsed: {formatTime(elapsedSeconds)} {runningTimer.isPaused ? '(Paused)' : ''}
              </p>
            </div>
          </div>
          <Button size="sm" onClick={() => navigateMode('timer')}>
            Open Timer
          </Button>
        </div>
      )}

      <Card className="shadow-md border-black/10">
        <CardContent className="p-6 sm:p-8 space-y-8">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b pb-5">
            <div className="flex items-center gap-4">
              <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                <CalendarCheck className="h-7 w-7" />
              </div>
              <div>
                <h1 className="text-3xl font-bold font-headline text-primary">Activity Manager</h1>
                <p className="text-base text-muted-foreground mt-0.5">What would you like to do?</p>
              </div>
            </div>
            <div className="flex flex-col items-stretch gap-2">
              <Button asChild variant="outline" size="sm" className="justify-start">
                <Link href="/calendar">
                  <CalendarIcon className="mr-2 h-4 w-4" /> View Calendar
                </Link>
              </Button>
              <Button asChild variant="outline" size="sm" className="justify-start">
                <Link href="/accounting">
                  <Calculator className="mr-2 h-4 w-4" /> Accounting Hub
                </Link>
              </Button>
            </div>
          </div>

          <div className="space-y-7">
            {groups.map((group) => (
              <section key={group.heading} className="space-y-3">
                <h2 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  {group.heading}
                </h2>
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  {group.items.map((item) => {
                    const Icon = item.icon;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={item.onSelect}
                        className="group flex w-full items-center gap-4 rounded-2xl border bg-card p-5 text-left shadow-sm transition-all hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-md"
                      >
                        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary transition-colors group-hover:bg-primary group-hover:text-primary-foreground">
                          <Icon className="h-6 w-6" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <h3 className="text-base font-bold text-foreground group-hover:text-primary transition-colors">
                            {item.title}
                          </h3>
                          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                            {item.description}
                          </p>
                        </div>
                        <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-primary" />
                      </button>
                    );
                  })}
                </div>
              </section>
            ))}
          </div>
        </CardContent>
      </Card>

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
    </div>
  );
}


