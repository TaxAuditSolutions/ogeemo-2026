'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { LoaderCircle, RefreshCw, Settings } from 'lucide-react';
import { useAuth } from '@/context/auth-context';
import { useToast } from '@/hooks/use-toast';
import { Logo } from '@/components/logo';
import { OgeemoIcon, OgeemoInfoIcon } from '@/components/icons/ogeemo-icons';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { cn } from '@/lib/utils';
import { getUsers, type UserProfile } from '@/core/user-profile-service';
import {
  getAllOrgJobVisits,
  getWorkOrders,
  type JobVisit,
  type WorkOrder,
} from '@/core/accounting-service';
import { getWorkers, type Worker } from '@/services/payroll-service';
import { getContacts, type Contact } from '@/services/contact-service';
import { getProjects, getTasksForUser } from '@/services/project-service';
import type { Event as TaskEvent, Project } from '@/types/calendar-types';
import { getTimeLogs, type TimeLog } from '@/services/timelog-service';
import { mergeCrewMembers } from '@/lib/field-app-helpers';
import { DailyCrewPlanTab } from './daily-crew-plan-tab';
import { WorkOrdersTab } from './work-orders-tab';
import { CrewTimesheetsTab } from './crew-timesheets-tab';

export interface ManagementFieldViewProps {
  onSwitchToEmployee: () => void;
}

type ManagementTabKey = 'daily-crew-plan' | 'work-orders' | 'crew-timesheets';

export function ManagementFieldView({ onSwitchToEmployee }: ManagementFieldViewProps) {
  const { user } = useAuth();
  const { toast } = useToast();
  const router = useRouter();

  // Default to Daily Crew Plan (Section 3)
  const [activeTab, setActiveTab] = useState<ManagementTabKey>('daily-crew-plan');
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const [tasks, setTasks] = useState<TaskEvent[]>([]);
  const [workOrders, setWorkOrders] = useState<WorkOrder[]>([]);
  const [jobVisits, setJobVisits] = useState<JobVisit[]>([]);
  const [timeLogs, setTimeLogs] = useState<TimeLog[]>([]);
  const [workers, setWorkers] = useState<Worker[]>([]);
  const [orgUsers, setOrgUsers] = useState<UserProfile[]>([]);
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);

  // Cross-tab deep links (e.g. click WO# on Daily Crew Plan or Review Timesheet)
  const [pendingWorkOrderId, setPendingWorkOrderId] = useState<string | null>(null);
  const [openCreateWoSignal, setOpenCreateWoSignal] = useState(0);

  const loadData = useCallback(
    async (silent = false) => {
      if (!user) return;
      if (silent) setIsRefreshing(true);
      else setIsLoading(true);
      try {
        const [tasksRes, woRes, visitsRes, logsRes, workersRes, usersRes, contactsRes, projectsRes] =
          await Promise.all([
            getTasksForUser(user.uid).catch(() => [] as TaskEvent[]),
            getWorkOrders(user.uid).catch(() => [] as WorkOrder[]),
            getAllOrgJobVisits().catch(() => [] as JobVisit[]),
            getTimeLogs().catch(() => [] as TimeLog[]),
            getWorkers().catch(() => [] as Worker[]),
            getUsers().catch(() => [] as UserProfile[]),
            getContacts().catch(() => [] as Contact[]),
            getProjects(user.uid).catch(() => [] as Project[]),
          ]);

        setTasks(tasksRes);
        setWorkOrders(woRes);
        setJobVisits(visitsRes);
        setTimeLogs(logsRes);
        setWorkers(workersRes);
        setOrgUsers(usersRes);
        setContacts(contactsRes);
        setProjects(projectsRes);
      } catch (error) {
        console.error('ManagementFieldView load error:', error);
        toast({
          variant: 'destructive',
          title: 'Could not load Field App data',
          description: 'Please refresh and try again.',
        });
      } finally {
        setIsLoading(false);
        setIsRefreshing(false);
      }
    },
    [toast, user],
  );

  useEffect(() => {
    void loadData(false);
  }, [loadData]);

  const crewOptions = useMemo(() => mergeCrewMembers(workers, orgUsers), [orgUsers, workers]);

  const managerDisplayName = useMemo(() => {
    const me = orgUsers.find((u) => u.id === user?.uid);
    return me?.displayName || user?.displayName || user?.email || 'Manager';
  }, [orgUsers, user?.displayName, user?.email, user?.uid]);

  const handleOpenWorkOrderFromTab = useCallback((workOrderId: string) => {
    setPendingWorkOrderId(workOrderId);
    setActiveTab('work-orders');
  }, []);

  const handleTriggerCreateWorkOrder = useCallback(() => {
    setActiveTab('work-orders');
    setOpenCreateWoSignal((n) => n + 1);
  }, []);

  const handleSilentRefresh = useCallback(async () => {
    await loadData(true);
  }, [loadData]);

  if (isLoading) {
    return (
      <div className="flex min-h-screen w-full items-center justify-center bg-[#f4f7f5] dark:bg-slate-950">
        <LoaderCircle className="h-9 w-9 animate-spin text-[#0c6b53]" />
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-[#f4f7f5] dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Quiet Top Bar */}
      <header className="sticky top-0 z-20 border-b border-slate-200/80 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur-xs print:hidden">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <Logo />
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={isRefreshing}
              onClick={() => void loadData(true)}
              className="h-8 text-slate-600 dark:text-slate-300"
              title="Refresh data"
            >
              <RefreshCw className={cn('h-3.5 w-3.5', isRefreshing && 'animate-spin')} />
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => router.push('/settings')}
              className="h-8 text-slate-700 dark:text-slate-200"
            >
              <Settings className="mr-1.5 h-3.5 w-3.5" />
              Team Settings
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => router.push('/action-manager')}
              className="h-8 text-slate-600 dark:text-slate-300"
            >
              <OgeemoIcon name="my-menu" className="mr-1.5 h-4 w-4" />
              Hub
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 space-y-6 px-4 py-6 sm:px-6">
        {/* Field App — Management Header & Underlined 3-Tab Bar (Matching Mockup) */}
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-2 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
                <OgeemoIcon name="field-app" className="h-9 w-9" framed={false} />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100 leading-tight">
                    Field App
                  </h1>
                  <Popover>
                    <PopoverTrigger asChild>
                      <button
                        type="button"
                        aria-label="About Field App Management Workspace"
                        title="About Field App Management"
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
                          Field App — Management
                        </h2>
                      </div>
                      <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                        Organize daily crew work, coordinate client and internal work orders, and review employee timesheets—all backed by the same Ogeemo tasks and payroll records.
                      </p>
                      <ol className="list-decimal space-y-1.5 pl-4 text-slate-600 dark:text-slate-300 leading-relaxed">
                        <li><strong>Daily Crew Plan:</strong> See each crew member&apos;s workday sequence, spot conflicts or unfinished work, and assign tasks from the unassigned queue.</li>
                        <li><strong>Work Orders:</strong> Manage client or internal work orders, link existing Ogeemo tasks or add new ones, and track progress without separate timers.</li>
                        <li><strong>Crew &amp; Timesheets:</strong> Review weekly pay periods, verify adjusted times with full change history, return entries for correction, or approve for payroll.</li>
                      </ol>
                    </PopoverContent>
                  </Popover>
                </div>
                <p className="text-sm font-medium text-slate-500 dark:text-slate-400">Management</p>
              </div>
            </div>

            <Button
              type="button"
              variant="outline"
              onClick={onSwitchToEmployee}
              className="h-10 rounded-xl border-slate-200/90 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 font-semibold text-[#0c6b53] hover:bg-[#eef5f2] dark:text-emerald-300 shadow-[0_1px_2px_rgba(15,23,42,0.03)] print:hidden"
            >
              <OgeemoIcon name="field-app" className="mr-2 h-4 w-4" framed={false} />
              My Workday
            </Button>
          </div>

          {/* Underlined 3-Tab Navigation Bar */}
          <nav
            aria-label="Field App Management Sections"
            className="flex items-center gap-6 sm:gap-8 border-b border-slate-200/90 dark:border-slate-800 overflow-x-auto print:hidden"
          >
            {(
              [
                {
                  key: 'daily-crew-plan',
                  label: 'Daily Crew Plan',
                  icon: 'calendar',
                },
                {
                  key: 'work-orders',
                  label: 'Work Orders',
                  icon: 'work-orders',
                },
                {
                  key: 'crew-timesheets',
                  label: 'Crew & Timesheets',
                  icon: 'employee-time-log-report',
                },
              ] as const
            ).map((tab) => {
              const active = activeTab === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setActiveTab(tab.key)}
                  className={cn(
                    'relative inline-flex items-center gap-2 whitespace-nowrap pb-3 pt-1 text-sm font-semibold transition-colors',
                    active
                      ? 'text-[#0c6b53] dark:text-emerald-400'
                      : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200',
                  )}
                >
                  <OgeemoIcon name={tab.icon} className="h-4 w-4 shrink-0" framed={false} />
                  <span>{tab.label}</span>
                  {active && (
                    <span
                      className="absolute inset-x-0 -bottom-px h-0.5 rounded-full bg-[#0c6b53] dark:bg-emerald-400"
                      aria-hidden="true"
                    />
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Tab Content */}
        {activeTab === 'daily-crew-plan' && user && (
          <DailyCrewPlanTab
            tasks={tasks}
            workOrders={workOrders}
            jobVisits={jobVisits}
            crewOptions={crewOptions}
            contacts={contacts}
            projects={projects}
            currentUserId={user.uid}
            onRefresh={handleSilentRefresh}
            onOpenWorkOrder={handleOpenWorkOrderFromTab}
            onCreateWorkOrder={handleTriggerCreateWorkOrder}
          />
        )}

        {activeTab === 'work-orders' && user && (
          <WorkOrdersTab
            workOrders={workOrders}
            tasks={tasks}
            jobVisits={jobVisits}
            crewOptions={crewOptions}
            contacts={contacts}
            projects={projects}
            currentUserId={user.uid}
            initialWorkOrderId={pendingWorkOrderId}
            openCreateSignal={openCreateWoSignal}
            onClearInitialWorkOrder={() => setPendingWorkOrderId(null)}
            onRefresh={handleSilentRefresh}
          />
        )}

        {activeTab === 'crew-timesheets' && (
          <CrewTimesheetsTab
            timeLogs={timeLogs}
            crewOptions={crewOptions}
            managerDisplayName={managerDisplayName}
            onRefresh={handleSilentRefresh}
            onOpenWorkOrder={handleOpenWorkOrderFromTab}
          />
        )}
      </main>
    </div>
  );
}
