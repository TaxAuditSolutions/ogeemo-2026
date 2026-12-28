'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import { useRouter, useSearchParams } from 'next/navigation';
import { addDays, format, isBefore, startOfDay } from 'date-fns';
import {
  Calendar as CalendarIcon,
  ChevronDown,
  ChevronRight,
  Clock,
  ExternalLink,
  List,
  LoaderCircle,
  Plus,
  Search,
  X,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Progress } from '@/components/ui/progress';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  OgeemoIcon,
  OgeemoInfoIcon,
  type OgeemoIconName,
} from '@/components/icons/ogeemo-icons';
import { LogTimeDialog } from '@/components/reports/log-time-dialog';
import { useAuth } from '@/context/auth-context';
import { useToast } from '@/hooks/use-toast';
import {
  getProjects,
  getTasksForUser,
  type Project,
  type ProjectStatus,
} from '@/services/project-service';
import { getContacts, type Contact } from '@/services/contact-service';
import { getWorkers, type Worker } from '@/services/payroll-service';
import { getTimeLogs, type TimeLog } from '@/services/timelog-service';
import type { Event as TaskEvent } from '@/types/calendar-types';
import { getProjectPath } from '@/lib/project-url';
import { cn } from '@/lib/utils';

const ProjectStatusView = dynamic(
  () => import('@/components/tasks/project-status-view').then((mod) => mod.ProjectStatusView),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-64 w-full items-center justify-center">
        <LoaderCircle className="h-8 w-8 animate-spin text-primary" />
      </div>
    ),
  },
);

const IdeaListView = dynamic(
  () => import('@/components/ideas/idea-list-view').then((mod) => mod.IdeaListView),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-64 w-full items-center justify-center">
        <LoaderCircle className="h-8 w-8 animate-spin text-primary" />
      </div>
    ),
  },
);

export type ProjectsHubTabId =
  | 'overview'
  | 'board'
  | 'schedule'
  | 'progress'
  | 'time'
  | 'ideas';

const HUB_TABS: ReadonlyArray<{
  id: ProjectsHubTabId;
  label: string;
  icon: OgeemoIconName;
}> = [
  { id: 'overview', label: 'Overview', icon: 'projects' },
  { id: 'board', label: 'Board', icon: 'to-do-list' },
  { id: 'schedule', label: 'Schedule', icon: 'calendar' },
  { id: 'progress', label: 'Progress', icon: 'project-status' },
  { id: 'time', label: 'Time & work records', icon: 'employee-time-log-report' },
  { id: 'ideas', label: 'Ideas', icon: 'idea-board' },
];

const VALID_HUB_TABS = new Set<ProjectsHubTabId>(HUB_TABS.map((t) => t.id));

function toValidDate(value?: Date | string | null): Date | null {
  if (!value) return null;
  const d = value instanceof Date ? value : new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

function formatHoursFromSeconds(seconds: number): string {
  if (!seconds || seconds <= 0) return '0.0h';
  const hours = seconds / 3600;
  return `${hours.toFixed(hours >= 10 ? 1 : 2)}h`;
}

function getStatusBadgeMeta(status?: ProjectStatus): { label: string; className: string } {
  switch (status) {
    case 'active':
      return {
        label: 'Active',
        className: 'bg-emerald-50 text-primary dark:bg-emerald-950/50 dark:text-emerald-300',
      };
    case 'on-hold':
      return {
        label: 'On Hold',
        className: 'bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300',
      };
    case 'completed':
      return {
        label: 'Completed',
        className: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
      };
    case 'planning':
    default:
      return {
        label: 'Planning',
        className: 'bg-sky-50 text-sky-700 dark:bg-sky-950/50 dark:text-sky-300',
      };
  }
}

function getTaskStatusLabel(status: TaskEvent['status']): string {
  if (status === 'done') return 'Completed';
  if (status === 'inProgress') return 'In Progress';
  return 'To Do';
}

function ProjectsHubSkeleton() {
  return (
    <div className="mx-auto w-full max-w-[1320px] space-y-5 px-4 py-6 sm:px-6 lg:px-8 animate-pulse">
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="h-12 w-12 rounded-xl bg-slate-200/80 dark:bg-slate-800" />
          <div className="space-y-2">
            <div className="h-7 w-40 rounded bg-slate-200/80 dark:bg-slate-800" />
            <div className="h-4 w-72 rounded bg-slate-200/70 dark:bg-slate-800" />
          </div>
        </div>
        <div className="flex gap-2">
          <div className="h-10 w-32 rounded-xl bg-slate-200/80 dark:bg-slate-800" />
          <div className="h-10 w-32 rounded-xl bg-slate-200/80 dark:bg-slate-800" />
        </div>
      </div>
      <div className="h-20 w-full rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900" />
      <div className="h-10 w-full border-b border-slate-200 dark:border-slate-800" />
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="h-96 rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 lg:col-span-7" />
        <div className="h-96 rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 lg:col-span-5" />
      </div>
    </div>
  );
}

export function ProjectsHubView() {
  const { user, isLoading: isAuthLoading } = useAuth();
  const { toast } = useToast();
  const router = useRouter();
  const searchParams = useSearchParams();

  const initialTab = searchParams?.get('tab') as ProjectsHubTabId | null;
  const [activeTab, setActiveTab] = useState<ProjectsHubTabId>(
    initialTab && VALID_HUB_TABS.has(initialTab) ? initialTab : 'overview',
  );

  const [isLoading, setIsLoading] = useState(true);
  const [projects, setProjects] = useState<Project[]>([]);
  const [allTasks, setAllTasks] = useState<TaskEvent[]>([]);
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [workers, setWorkers] = useState<Worker[]>([]);
  const [timeLogs, setTimeLogs] = useState<TimeLog[]>([]);
  const [overviewSearch, setOverviewSearch] = useState('');
  const [isLogTimeOpen, setIsLogTimeOpen] = useState(false);

  useEffect(() => {
    const tabParam = searchParams?.get('tab') as ProjectsHubTabId | null;
    if (tabParam && VALID_HUB_TABS.has(tabParam)) {
      setActiveTab(tabParam);
    } else if (!tabParam) {
      setActiveTab('overview');
    }
  }, [searchParams]);

  const handleSelectTab = useCallback(
    (tab: ProjectsHubTabId) => {
      setActiveTab(tab);
      if (tab === 'overview') {
        router.replace('/projects', { scroll: false });
      } else {
        router.replace(`/projects?tab=${tab}`, { scroll: false });
      }
    },
    [router],
  );

  const loadHubData = useCallback(async () => {
    if (!user) {
      setIsLoading(false);
      return;
    }
    setIsLoading(true);
    try {
      const [fetchedProjects, fetchedTasks, fetchedContacts, fetchedWorkers, fetchedTimeLogs] =
        await Promise.all([
          getProjects(user.uid).catch(() => []),
          getTasksForUser(user.uid).catch(() => []),
          getContacts(user.uid).catch(() => []),
          getWorkers(user.uid).catch(() => []),
          getTimeLogs(user.uid).catch(() => []),
        ]);

      setProjects(fetchedProjects);
      setAllTasks(fetchedTasks.filter((t) => !t.ritualType));
      setContacts(fetchedContacts);
      setWorkers(fetchedWorkers);
      setTimeLogs(fetchedTimeLogs);
    } catch (error: any) {
      toast({
        variant: 'destructive',
        title: 'Could not load projects',
        description: error?.message || 'Please try again.',
      });
    } finally {
      setIsLoading(false);
    }
  }, [user, toast]);

  useEffect(() => {
    if (!isAuthLoading) {
      void loadHubData();
    }
  }, [isAuthLoading, loadHubData]);

  const today = useMemo(() => startOfDay(new Date()), []);
  const fourteenDaysAhead = useMemo(() => addDays(today, 14), [today]);

  const projectById = useMemo(() => new Map(projects.map((p) => [p.id, p])), [projects]);
  const contactById = useMemo(() => new Map(contacts.map((c) => [c.id, c])), [contacts]);
  const workerNameById = useMemo(() => new Map(workers.map((w) => [w.id, w.name])), [workers]);

  const getClientName = useCallback(
    (project: Project) => {
      const cid = project.contactId || project.clientId;
      if (!cid) return 'Internal project';
      const contact = contactById.get(cid);
      if (!contact) return 'Internal project';
      return contact.businessName?.trim() || contact.name || 'Internal project';
    },
    [contactById],
  );

  // Scope tasks to projects
  const { projectWorkTasks, projectNotes, tasksByProjectId } = useMemo(() => {
    const workList: TaskEvent[] = [];
    const notesList: TaskEvent[] = [];
    const byProject = new Map<string, TaskEvent[]>();

    for (const task of allTasks) {
      if (!task.projectId || !projectById.has(task.projectId)) continue;
      if (task.activityType === 'note') {
        notesList.push(task);
      } else {
        workList.push(task);
        const existing = byProject.get(task.projectId);
        if (existing) existing.push(task);
        else byProject.set(task.projectId, [task]);
      }
    }

    notesList.sort((a, b) => {
      const da = toValidDate(a.updatedAt || a.createdAt)?.getTime() || 0;
      const db = toValidDate(b.updatedAt || b.createdAt)?.getTime() || 0;
      return db - da;
    });

    return { projectWorkTasks: workList, projectNotes: notesList, tasksByProjectId: byProject };
  }, [allTasks, projectById]);

  const getProjectStats = useCallback(
    (project: Project) => {
      const tasks = tasksByProjectId.get(project.id) || [];
      const done = tasks.filter((t) => t.status === 'done').length;
      const inProgress = tasks.filter((t) => t.status === 'inProgress').length;
      const todo = tasks.filter((t) => t.status === 'todo').length;
      const steps = project.steps || [];
      const doneSteps = steps.filter((s) => s.isCompleted).length;

      let pct = 0;
      if (tasks.length > 0) {
        pct = Math.round((done / tasks.length) * 100);
      } else if (steps.length > 0) {
        pct = Math.round((doneSteps / steps.length) * 100);
      } else if (project.status === 'completed') {
        pct = 100;
      }

      return { total: tasks.length, done, inProgress, todo, pct };
    },
    [tasksByProjectId],
  );

  // Portfolio-level metrics for the 4-column summary card
  const portfolioSummary = useMemo(() => {
    const activeCount = projects.filter((p) => (p.status || 'planning') === 'active').length;
    const planningCount = projects.filter((p) => (p.status || 'planning') === 'planning').length;
    const openTasks = projectWorkTasks.filter((t) => t.status !== 'done');
    const completedTasksCount = projectWorkTasks.length - openTasks.length;
    const overdueTasksCount = openTasks.filter((t) => {
      const d = toValidDate(t.dueDate || t.start);
      return Boolean(d && isBefore(d, today));
    }).length;

    return {
      activeCount,
      planningCount,
      totalProjects: projects.length,
      openTasksCount: openTasks.length,
      completedTasksCount,
      overdueTasksCount,
    };
  }, [projects, projectWorkTasks, today]);

  // Cross-project schedule items
  const scheduleItems = useMemo(() => {
    const items: Array<{
      id: string;
      taskId?: string;
      projectId: string;
      projectName: string;
      projectPath: string;
      title: string;
      kind: 'Task' | 'Step' | 'Milestone';
      date: Date;
      statusLabel: string;
      isDone: boolean;
      isOverdue: boolean;
      assignee?: string;
    }> = [];

    for (const task of projectWorkTasks) {
      const target = toValidDate(task.start || task.dueDate);
      if (!target || !task.projectId) continue;
      const project = projectById.get(task.projectId);
      if (!project) continue;
      const isDone = task.status === 'done';
      items.push({
        id: `task-${task.id}`,
        taskId: task.id,
        projectId: project.id,
        projectName: project.name,
        projectPath: getProjectPath(project),
        title: task.title,
        kind: 'Task',
        date: target,
        statusLabel: getTaskStatusLabel(task.status),
        isDone,
        isOverdue: !isDone && isBefore(target, today),
        assignee: task.workerId ? workerNameById.get(task.workerId) : undefined,
      });
    }

    for (const project of projects) {
      const pPath = getProjectPath(project);
      for (const step of project.steps || []) {
        const start = toValidDate(step.startTime);
        if (!start || !step.title) continue;
        const isDone = Boolean(step.isCompleted);
        items.push({
          id: `step-${project.id}-${step.id || step.title}`,
          projectId: project.id,
          projectName: project.name,
          projectPath: pPath,
          title: step.title,
          kind: 'Step',
          date: start,
          statusLabel: isDone ? 'Completed' : 'Planned step',
          isDone,
          isOverdue: !isDone && isBefore(start, today),
        });
      }

      const endMilestone = toValidDate(project.endDate);
      if (endMilestone) {
        const completed = project.status === 'completed';
        items.push({
          id: `milestone-end-${project.id}`,
          projectId: project.id,
          projectName: project.name,
          projectPath: pPath,
          title: 'Target completion',
          kind: 'Milestone',
          date: endMilestone,
          statusLabel: completed ? 'Completed' : 'Target deadline',
          isDone: completed,
          isOverdue: !completed && isBefore(endMilestone, today),
        });
      }
    }

    return items.sort((a, b) => a.date.getTime() - b.date.getTime());
  }, [projectWorkTasks, projects, projectById, workerNameById, today]);

  const upcomingDeadlines = useMemo(() => {
    return scheduleItems.filter(
      (item) => !item.isDone && (item.isOverdue || isBefore(item.date, fourteenDaysAhead)),
    );
  }, [scheduleItems, fourteenDaysAhead]);

  const nextUpcomingDeadline = useMemo(() => {
    return scheduleItems.find((item) => !item.isDone) || null;
  }, [scheduleItems]);

  // Cross-project time & work records
  const timeRows = useMemo(() => {
    const rows: Array<{
      id: string;
      date: Date;
      projectName: string;
      projectPath?: string;
      subject: string;
      workerName: string;
      durationSeconds: number;
      isBillable: boolean;
      billed: boolean;
      sourceLabel: string;
    }> = [];

    const projectWorkOrderMap = new Map<string, Project>();
    const projectContactMap = new Map<string, Project>();

    for (const p of projects) {
      const cid = p.contactId || p.clientId;
      if (cid && !projectContactMap.has(cid)) {
        projectContactMap.set(cid, p);
      }
    }

    for (const task of projectWorkTasks) {
      const project = task.projectId ? projectById.get(task.projectId) : undefined;
      if (!project) continue;
      if (task.workOrderId) projectWorkOrderMap.set(task.workOrderId, project);
      const workerName = (task.workerId && workerNameById.get(task.workerId)) || 'Team';
      const pPath = getProjectPath(project);

      if (task.sessions && task.sessions.length > 0) {
        for (const session of task.sessions) {
          const d = toValidDate(session.startTime || task.updatedAt || task.createdAt) || new Date();
          rows.push({
            id: `session-${task.id}-${session.id}`,
            date: d,
            projectName: project.name,
            projectPath: pPath,
            subject: session.notes?.trim() ? `${task.title} — ${session.notes}` : task.title,
            workerName,
            durationSeconds: session.durationSeconds || 0,
            isBillable: Boolean(task.isBillable),
            billed: Boolean(task.billedInvoiceId),
            sourceLabel: 'Task timer',
          });
        }
      } else if (task.duration && task.duration > 0) {
        const d = toValidDate(task.start || task.updatedAt || task.createdAt) || new Date();
        rows.push({
          id: `task-dur-${task.id}`,
          date: d,
          projectName: project.name,
          projectPath: pPath,
          subject: task.title,
          workerName,
          durationSeconds: task.duration,
          isBillable: Boolean(task.isBillable),
          billed: Boolean(task.billedInvoiceId),
          sourceLabel: 'Task record',
        });
      }
    }

    for (const log of timeLogs) {
      const matchedProject =
        (log.workOrderId && projectWorkOrderMap.get(log.workOrderId)) ||
        (log.contactId && projectContactMap.get(log.contactId));
      if (!matchedProject) continue;
      rows.push({
        id: `log-${log.id}`,
        date: toValidDate(log.startTime || log.createdAt) || new Date(),
        projectName: matchedProject.name,
        projectPath: getProjectPath(matchedProject),
        subject: log.subject?.trim() || log.notes?.trim() || 'Time log entry',
        workerName: log.workerName || workerNameById.get(log.workerId) || 'Team',
        durationSeconds: log.durationSeconds || 0,
        isBillable: Boolean(log.isBillable),
        billed: Boolean(log.billedInvoiceId),
        sourceLabel: 'Time log',
      });
    }

    return rows.sort((a, b) => b.date.getTime() - a.date.getTime());
  }, [projects, projectWorkTasks, projectById, timeLogs, workerNameById]);

  const totalWorkedSeconds = useMemo(
    () => timeRows.reduce((sum, r) => sum + r.durationSeconds, 0),
    [timeRows],
  );
  const billableWorkedSeconds = useMemo(
    () => timeRows.filter((r) => r.isBillable).reduce((sum, r) => sum + r.durationSeconds, 0),
    [timeRows],
  );

  // Ordered projects for Jump dropdown and Overview panel (Active -> Planning -> On Hold -> Completed)
  const orderedProjects = useMemo(() => {
    const rank: Record<string, number> = {
      active: 0,
      planning: 1,
      'on-hold': 2,
      completed: 3,
    };
    return [...projects].sort((a, b) => {
      const ra = rank[a.status || 'planning'] ?? 9;
      const rb = rank[b.status || 'planning'] ?? 9;
      if (ra !== rb) return ra - rb;
      return a.name.localeCompare(b.name);
    });
  }, [projects]);

  const filteredOverviewProjects = useMemo(() => {
    const q = overviewSearch.trim().toLowerCase();
    const base = q
      ? orderedProjects.filter(
          (p) =>
            p.name.toLowerCase().includes(q) ||
            getClientName(p).toLowerCase().includes(q),
        )
      : orderedProjects.filter((p) => (p.status || 'planning') !== 'completed');

    // If all projects are completed and no search query, show them anyway
    return base.length > 0 || q ? base : orderedProjects;
  }, [orderedProjects, overviewSearch, getClientName]);

  if (isLoading || isAuthLoading) {
    return <ProjectsHubSkeleton />;
  }

  return (
    <>
      <div className="mx-auto flex min-h-full w-full max-w-[1320px] flex-col px-4 py-6 sm:px-6 lg:px-8">
        {/* Top Header matching Project Workspace aesthetic */}
        <header className="mb-5 flex flex-wrap items-start justify-between gap-4">
          <div className="flex min-w-0 items-center gap-3.5">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 p-1.5 shadow-xs">
              <OgeemoIcon name="projects" framed={false} className="h-9 w-9" />
            </div>
            <div className="min-w-0">
              <h1 className="truncate text-2xl sm:text-[28px] font-bold tracking-tight leading-tight font-headline text-slate-900 dark:text-slate-100">
                Projects
              </h1>
              <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
                Project hub · Open any project to enter its Project Workspace
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {orderedProjects.length > 0 && (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    type="button"
                    variant="outline"
                    className="h-10 rounded-xl border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 text-sm font-medium text-slate-700 dark:text-slate-200 hover:border-primary/40 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                  >
                    Jump to project
                    <ChevronDown className="ml-1.5 h-4 w-4 text-slate-400" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-72 max-h-80 overflow-y-auto">
                  <DropdownMenuLabel className="text-xs text-slate-500 font-medium">
                    Open a Project Workspace
                  </DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  {orderedProjects.map((project) => {
                    const statusMeta = getStatusBadgeMeta(project.status);
                    return (
                      <DropdownMenuItem
                        key={project.id}
                        onSelect={() => router.push(getProjectPath(project))}
                        className="flex items-center justify-between gap-2 py-2 cursor-pointer"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">
                            {project.name}
                          </p>
                          <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                            {getClientName(project)}
                          </p>
                        </div>
                        <span
                          className={cn(
                            'shrink-0 rounded-md px-2 py-0.5 text-[11px] font-semibold',
                            statusMeta.className,
                          )}
                        >
                          {statusMeta.label}
                        </span>
                      </DropdownMenuItem>
                    );
                  })}
                </DropdownMenuContent>
              </DropdownMenu>
            )}

            <Button
              asChild
              variant="outline"
              className="h-10 rounded-xl border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 text-sm font-semibold text-primary hover:border-primary/40 hover:bg-emerald-50/70 hover:text-primary dark:hover:bg-emerald-950/30 whitespace-nowrap"
            >
              <Link href="/projects/list">
                <List className="mr-1.5 h-4 w-4" />
                Project List
              </Link>
            </Button>

            <Button
              asChild
              variant="ghost"
              size="icon"
              className="h-9 w-9 rounded-xl text-slate-500 hover:text-primary"
            >
              <Link href="/learn/guides/projects" aria-label="Project Management Guide">
                <OgeemoInfoIcon className="h-4.5 w-4.5" />
              </Link>
            </Button>

            <Button
              asChild
              className="h-10 rounded-xl px-4 text-sm font-medium whitespace-nowrap"
            >
              <Link href="/projects/create">
                <Plus className="mr-1.5 h-4 w-4" /> New project
              </Link>
            </Button>
          </div>
        </header>

        {/* 4-Column Portfolio Summary Card (matches Project Workspace summary bar) */}
        <section
          aria-label="Projects summary"
          className="mb-5 grid grid-cols-2 gap-4 rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 px-5 py-4 sm:grid-cols-4"
        >
          <Link
            href="/projects/list"
            className="group min-w-0 rounded-xl -m-1.5 p-1.5 transition-colors hover:bg-slate-50/90 dark:hover:bg-slate-800/40"
          >
            <p className="text-xs text-slate-500 dark:text-slate-400">Active projects</p>
            <p className="mt-1 text-base font-bold tabular-nums text-slate-900 dark:text-slate-100 group-hover:text-primary transition-colors">
              {portfolioSummary.activeCount} active
            </p>
            <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {portfolioSummary.planningCount} planning · {portfolioSummary.totalProjects} total
            </p>
          </Link>

          <button
            type="button"
            onClick={() => handleSelectTab('progress')}
            className="group min-w-0 rounded-xl -m-1.5 p-1.5 text-left transition-colors hover:bg-slate-50/90 dark:hover:bg-slate-800/40"
          >
            <p className="text-xs text-slate-500 dark:text-slate-400">Open tasks</p>
            <p className="mt-1 text-base font-bold tabular-nums text-slate-900 dark:text-slate-100 group-hover:text-primary transition-colors">
              {portfolioSummary.openTasksCount}
            </p>
            <p
              className={cn(
                'mt-0.5 truncate text-xs tabular-nums',
                portfolioSummary.overdueTasksCount > 0
                  ? 'text-rose-600 dark:text-rose-400 font-medium'
                  : 'text-slate-500 dark:text-slate-400',
              )}
            >
              {portfolioSummary.overdueTasksCount > 0
                ? `${portfolioSummary.overdueTasksCount} overdue · ${portfolioSummary.completedTasksCount} done`
                : `${portfolioSummary.completedTasksCount} completed`}
            </p>
          </button>

          <button
            type="button"
            onClick={() => handleSelectTab('schedule')}
            className="group min-w-0 rounded-xl -m-1.5 p-1.5 text-left transition-colors hover:bg-slate-50/90 dark:hover:bg-slate-800/40"
          >
            <p className="text-xs text-slate-500 dark:text-slate-400">Upcoming deadlines</p>
            <p className="mt-1 text-base font-bold tabular-nums text-slate-900 dark:text-slate-100 group-hover:text-primary transition-colors">
              {upcomingDeadlines.length}{' '}
              {upcomingDeadlines.length === 1 ? 'item' : 'items'}
            </p>
            <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {nextUpcomingDeadline
                ? `Next: ${format(nextUpcomingDeadline.date, 'MMM d')} · ${nextUpcomingDeadline.projectName}`
                : 'No upcoming dates'}
            </p>
          </button>

          <button
            type="button"
            onClick={() => handleSelectTab('time')}
            className="group min-w-0 rounded-xl -m-1.5 p-1.5 text-left transition-colors hover:bg-slate-50/90 dark:hover:bg-slate-800/40"
          >
            <p className="text-xs text-slate-500 dark:text-slate-400">Time recorded</p>
            <p className="mt-1 text-base font-bold tabular-nums text-slate-900 dark:text-slate-100 group-hover:text-primary transition-colors">
              {formatHoursFromSeconds(totalWorkedSeconds)}
            </p>
            <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {formatHoursFromSeconds(billableWorkedSeconds)} billable
            </p>
          </button>
        </section>

        {/* Horizontal 6-Icon Tab Bar matching Project Workspace */}
        <div className="mb-6 overflow-x-auto border-b border-slate-200/85 dark:border-slate-800">
          <nav
            aria-label="Projects hub sections"
            role="tablist"
            className="flex min-w-max items-center justify-between gap-2 sm:gap-3"
          >
            {HUB_TABS.map((tab) => {
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => handleSelectTab(tab.id)}
                  className={cn(
                    'group relative inline-flex items-center gap-2 rounded-t-xl px-3 py-2.5 text-sm transition-colors duration-150 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40',
                    isActive
                      ? 'bg-emerald-50/60 dark:bg-emerald-950/30 font-semibold text-primary'
                      : 'font-medium text-slate-600 hover:bg-slate-50/90 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/40 dark:hover:text-slate-100',
                  )}
                >
                  <OgeemoIcon
                    name={tab.icon}
                    framed={false}
                    className={cn(
                      'h-5 w-5 shrink-0 transition-transform duration-150',
                      isActive ? 'scale-[1.04]' : 'opacity-90 group-hover:opacity-100',
                    )}
                  />
                  <span>{tab.label}</span>
                  {isActive && (
                    <span
                      aria-hidden="true"
                      className="absolute inset-x-0 bottom-0 h-[2.5px] rounded-full bg-primary"
                    />
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Active Tab Content */}
        <main className="flex-1">
          {/* 1. OVERVIEW TAB */}
          {activeTab === 'overview' && (
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
              {/* Left Column: Active Projects Launchpad */}
              <section className="flex flex-col rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 lg:col-span-7">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 px-5 py-4">
                  <div className="flex items-center gap-2.5">
                    <OgeemoIcon name="projects" framed={false} className="h-5 w-5" />
                    <h2 className="text-[16px] font-bold text-slate-900 dark:text-slate-100">
                      Active projects
                    </h2>
                    <span className="rounded-md bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-xs font-semibold tabular-nums text-slate-600 dark:text-slate-300">
                      {filteredOverviewProjects.length}
                    </span>
                  </div>
                  <Link
                    href="/projects/list"
                    className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:opacity-80"
                  >
                    Open full Project List
                    <ChevronRight className="h-3.5 w-3.5" />
                  </Link>
                </div>

                {projects.length > 0 && (
                  <div className="border-b border-slate-100 dark:border-slate-800 px-5 py-3">
                    <div className="relative">
                      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <Input
                        value={overviewSearch}
                        onChange={(e) => setOverviewSearch(e.target.value)}
                        placeholder="Search projects or clients..."
                        className="h-9 rounded-xl border-slate-200/90 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-950 pl-9 pr-8 text-sm"
                      />
                      {overviewSearch && (
                        <button
                          type="button"
                          onClick={() => setOverviewSearch('')}
                          aria-label="Clear search"
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {projects.length === 0 ? (
                  <div className="flex flex-1 flex-col items-center justify-center px-6 py-14 text-center">
                    <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                      No projects created yet
                    </p>
                    <p className="mt-1 max-w-sm text-xs text-slate-500 dark:text-slate-400">
                      Create your first project to organize tasks, schedules, time records, notes, and documents in one workspace.
                    </p>
                    <Button asChild className="mt-4 rounded-xl">
                      <Link href="/projects/create">
                        <Plus className="mr-1.5 h-4 w-4" />
                        Create first project
                      </Link>
                    </Button>
                  </div>
                ) : filteredOverviewProjects.length === 0 ? (
                  <div className="px-6 py-12 text-center">
                    <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                      No projects match &ldquo;{overviewSearch}&rdquo;
                    </p>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => setOverviewSearch('')}
                      className="mt-2 text-xs text-primary"
                    >
                      Clear search
                    </Button>
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                    {filteredOverviewProjects.slice(0, 8).map((project) => {
                      const stats = getProjectStats(project);
                      const statusMeta = getStatusBadgeMeta(project.status);
                      const due = toValidDate(project.endDate);
                      return (
                        <Link
                          key={project.id}
                          href={getProjectPath(project)}
                          className="group flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 transition-colors hover:bg-emerald-50/40 dark:hover:bg-emerald-950/20"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2">
                              <p className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100 group-hover:text-primary transition-colors">
                                {project.name}
                              </p>
                              <span
                                className={cn(
                                  'shrink-0 rounded-md px-2 py-0.5 text-[11px] font-semibold',
                                  statusMeta.className,
                                )}
                              >
                                {statusMeta.label}
                              </span>
                            </div>
                            <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">
                              {getClientName(project)}
                              {due ? ` · Target ${format(due, 'MMM d, yyyy')}` : ''}
                            </p>
                          </div>

                          <div className="flex items-center gap-3 shrink-0">
                            <div className="w-24 hidden sm:block">
                              <div className="flex items-center justify-between text-[11px] tabular-nums text-slate-500 dark:text-slate-400 mb-1">
                                <span>
                                  {stats.total > 0 ? `${stats.done}/${stats.total} tasks` : 'No tasks'}
                                </span>
                                <span className="font-semibold text-slate-700 dark:text-slate-300">
                                  {stats.pct}%
                                </span>
                              </div>
                              <Progress value={stats.pct} className="h-1.5" />
                            </div>
                            <ChevronRight className="h-4 w-4 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:text-primary" />
                          </div>
                        </Link>
                      );
                    })}

                    {filteredOverviewProjects.length > 8 && (
                      <div className="px-5 py-3 text-center">
                        <Button asChild variant="ghost" size="sm" className="text-xs font-semibold text-primary">
                          <Link href="/projects/list">
                            View all {projects.length} projects in Project List
                            <ChevronRight className="ml-1 h-3.5 w-3.5" />
                          </Link>
                        </Button>
                      </div>
                    )}
                  </div>
                )}
              </section>

              {/* Right Column: Deadlines + Recent Project Notes */}
              <div className="space-y-5 lg:col-span-5">
                <section className="rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <OgeemoIcon name="calendar" framed={false} className="h-5 w-5" />
                      <h2 className="text-[15px] font-bold text-slate-900 dark:text-slate-100">
                        Upcoming deadlines &amp; tasks
                      </h2>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleSelectTab('schedule')}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:opacity-80"
                    >
                      View schedule
                      <ChevronRight className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  {scheduleItems.filter((i) => !i.isDone).length === 0 ? (
                    <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
                      No upcoming deadlines or scheduled project tasks yet.
                    </p>
                  ) : (
                    <div className="mt-3 divide-y divide-slate-100 dark:divide-slate-800/80">
                      {scheduleItems
                        .filter((i) => !i.isDone)
                        .slice(0, 5)
                        .map((item) => {
                          const href =
                            item.kind === 'Task' && item.taskId
                              ? `/event-manager?eventId=${item.taskId}`
                              : item.kind === 'Step'
                                ? `${item.projectPath}?tab=tasks`
                                : item.projectPath;
                          return (
                            <Link
                              key={item.id}
                              href={href}
                              className="group -mx-2 flex items-center justify-between gap-3 rounded-lg px-2 py-2.5 transition-colors hover:bg-emerald-50/40 dark:hover:bg-emerald-950/20"
                            >
                              <div className="min-w-0">
                                <p className="truncate text-sm font-medium text-slate-900 dark:text-slate-100 group-hover:text-primary transition-colors">
                                  {item.title}
                                </p>
                                <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                                  {item.projectName} ·{' '}
                                  <span
                                    className={
                                      item.isOverdue
                                        ? 'font-semibold text-rose-600 dark:text-rose-400'
                                        : ''
                                    }
                                  >
                                    {format(item.date, 'MMM d, yyyy')}
                                    {item.isOverdue ? ' · Overdue' : ''}
                                  </span>
                                </p>
                              </div>
                              <ChevronRight className="h-4 w-4 shrink-0 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:text-primary" />
                            </Link>
                          );
                        })}
                    </div>
                  )}
                </section>

                <section className="rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <OgeemoIcon name="user-notes" framed={false} className="h-5 w-5" />
                      <h2 className="text-[15px] font-bold text-slate-900 dark:text-slate-100">
                        Recent project notes
                      </h2>
                    </div>
                    <span className="text-xs font-medium tabular-nums text-slate-400">
                      {projectNotes.length} total
                    </span>
                  </div>

                  {projectNotes.length === 0 ? (
                    <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
                      No project file notes yet. Open any Project Workspace to record notes and documents.
                    </p>
                  ) : (
                    <div className="mt-3 space-y-2.5">
                      {projectNotes.slice(0, 4).map((note) => {
                        const project = note.projectId ? projectById.get(note.projectId) : undefined;
                        const d = toValidDate(note.updatedAt || note.createdAt);
                        const href = project
                          ? `${getProjectPath(project)}?tab=notes-documents`
                          : '/projects/list';
                        return (
                          <Link
                            key={note.id}
                            href={href}
                            className="block rounded-xl border border-slate-100 dark:border-slate-800 px-3.5 py-2.5 transition-colors hover:border-primary/35 hover:bg-emerald-50/40 dark:hover:bg-emerald-950/20"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <p className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                                {note.title}
                              </p>
                              {d && (
                                <span className="shrink-0 text-[11px] text-slate-400 tabular-nums">
                                  {format(d, 'MMM d')}
                                </span>
                              )}
                            </div>
                            {project && (
                              <p className="mt-0.5 truncate text-xs font-medium text-primary/90">
                                {project.name}
                              </p>
                            )}
                            {(note.description || note.notes) && (
                              <p className="mt-0.5 line-clamp-1 text-xs text-slate-500 dark:text-slate-400">
                                {note.description || note.notes}
                              </p>
                            )}
                          </Link>
                        );
                      })}
                    </div>
                  )}
                </section>
              </div>
            </div>
          )}

          {/* 2. BOARD TAB */}
          {activeTab === 'board' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                  Drag projects between columns to update status, or click any card to open its Project Workspace.
                </p>
                <Button asChild variant="outline" size="sm" className="h-9 rounded-xl text-xs whitespace-nowrap">
                  <Link href="/project-status">
                    Open full screen
                    <ExternalLink className="ml-1.5 h-3 w-3" />
                  </Link>
                </Button>
              </div>
              <ProjectStatusView embedded />
            </div>
          )}

          {/* 3. SCHEDULE TAB */}
          {activeTab === 'schedule' && (
            <section className="overflow-hidden rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 px-5 py-4">
                <div>
                  <h2 className="text-[16px] font-bold text-slate-900 dark:text-slate-100">
                    Portfolio schedule
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    {scheduleItems.length} scheduled {scheduleItems.length === 1 ? 'item' : 'items'} across all projects
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Button asChild variant="outline" size="sm" className="h-9 rounded-xl text-xs whitespace-nowrap">
                    <Link href="/event-manager">
                      <Plus className="mr-1.5 h-3.5 w-3.5" />
                      Schedule task
                    </Link>
                  </Button>
                  <Button asChild variant="ghost" size="sm" className="h-9 rounded-xl text-xs text-primary whitespace-nowrap">
                    <Link href="/calendar">
                      <CalendarIcon className="mr-1.5 h-3.5 w-3.5" />
                      Open Calendar
                    </Link>
                  </Button>
                </div>
              </div>

              {scheduleItems.length === 0 ? (
                <div className="px-5 py-14 text-center">
                  <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                    No project dates scheduled yet.
                  </p>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    Add target completion dates to projects or schedule tasks to build your portfolio timeline.
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow className="border-b border-slate-200/70 dark:border-slate-800 bg-[#f4f7f5] dark:bg-slate-800/60 hover:bg-[#f4f7f5] dark:hover:bg-slate-800/60">
                        <TableHead className="h-10 pl-5 text-xs font-semibold text-slate-600 dark:text-slate-300">
                          Date
                        </TableHead>
                        <TableHead className="h-10 text-xs font-semibold text-slate-600 dark:text-slate-300">
                          Project
                        </TableHead>
                        <TableHead className="h-10 text-xs font-semibold text-slate-600 dark:text-slate-300">
                          Item
                        </TableHead>
                        <TableHead className="h-10 text-xs font-semibold text-slate-600 dark:text-slate-300">
                          Type
                        </TableHead>
                        <TableHead className="h-10 pr-5 text-right text-xs font-semibold text-slate-600 dark:text-slate-300">
                          Status
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {scheduleItems.map((item) => {
                        const handleOpen = () => {
                          if (item.kind === 'Task' && item.taskId) {
                            router.push(`/event-manager?eventId=${item.taskId}`);
                          } else if (item.kind === 'Step') {
                            router.push(`${item.projectPath}?tab=tasks`);
                          } else {
                            router.push(item.projectPath);
                          }
                        };
                        return (
                          <TableRow
                            key={item.id}
                            onClick={handleOpen}
                            className="group cursor-pointer border-b border-slate-100 dark:border-slate-800/80 transition-colors hover:bg-emerald-50/40 dark:hover:bg-emerald-950/20"
                          >
                            <TableCell className="py-3 pl-5 text-xs font-medium tabular-nums whitespace-nowrap text-slate-700 dark:text-slate-300">
                              {format(item.date, 'MMM d, yyyy')}
                            </TableCell>
                            <TableCell className="py-3 text-xs font-semibold text-primary whitespace-nowrap">
                              {item.projectName}
                            </TableCell>
                            <TableCell className="py-3 text-sm font-semibold text-slate-900 dark:text-slate-100 group-hover:text-primary transition-colors">
                              {item.title}
                            </TableCell>
                            <TableCell className="py-3 text-xs text-slate-500 dark:text-slate-400">
                              {item.kind}
                            </TableCell>
                            <TableCell className="py-3 pr-5 text-right text-xs font-medium whitespace-nowrap">
                              <span className="inline-flex items-center justify-end gap-1.5">
                                <span
                                  className={cn(
                                    item.isDone
                                      ? 'text-primary'
                                      : item.isOverdue
                                        ? 'text-rose-600 dark:text-rose-400'
                                        : 'text-slate-600 dark:text-slate-400',
                                  )}
                                >
                                  {item.isOverdue ? `${item.statusLabel} · Overdue` : item.statusLabel}
                                </span>
                                <ChevronRight className="h-3.5 w-3.5 text-slate-300 transition-transform group-hover:translate-x-0.5 group-hover:text-primary dark:text-slate-600" />
                              </span>
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>
              )}
            </section>
          )}

          {/* 4. PROGRESS TAB */}
          {activeTab === 'progress' && (
            <section className="overflow-hidden rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 px-5 py-4">
                <div>
                  <h2 className="text-[16px] font-bold text-slate-900 dark:text-slate-100">
                    Project progress across portfolio
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    {portfolioSummary.completedTasksCount} of {projectWorkTasks.length} tasks completed across {projects.length}{' '}
                    {projects.length === 1 ? 'project' : 'projects'}
                  </p>
                </div>
                <Button asChild variant="outline" size="sm" className="h-9 rounded-xl text-xs whitespace-nowrap">
                  <Link href="/projects/list">
                    <List className="mr-1.5 h-3.5 w-3.5" />
                    Project List
                  </Link>
                </Button>
              </div>

              {orderedProjects.length === 0 ? (
                <div className="px-5 py-14 text-center">
                  <p className="text-sm text-slate-500 dark:text-slate-400">
                    No projects to track progress on yet.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {orderedProjects.map((project) => {
                    const stats = getProjectStats(project);
                    const statusMeta = getStatusBadgeMeta(project.status);
                    const due = toValidDate(project.endDate);
                    return (
                      <Link
                        key={project.id}
                        href={`${getProjectPath(project)}?tab=progress`}
                        className="group block px-5 py-4 transition-colors hover:bg-emerald-50/40 dark:hover:bg-emerald-950/20"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex min-w-0 items-center gap-2.5">
                            <p className="truncate text-sm font-bold text-slate-900 dark:text-slate-100 group-hover:text-primary transition-colors">
                              {project.name}
                            </p>
                            <span
                              className={cn(
                                'shrink-0 rounded-md px-2 py-0.5 text-[11px] font-semibold',
                                statusMeta.className,
                              )}
                            >
                              {statusMeta.label}
                            </span>
                          </div>
                          <div className="flex items-center gap-3 text-xs tabular-nums">
                            <span className="text-slate-500 dark:text-slate-400">
                              {stats.todo} To Do · {stats.inProgress} In Progress ·{' '}
                              <span className="font-semibold text-primary">{stats.done} Done</span>
                            </span>
                            <span className="font-bold text-slate-900 dark:text-slate-100">
                              {stats.pct}%
                            </span>
                          </div>
                        </div>
                        <Progress value={stats.pct} className="mt-2.5 h-2" />
                        <div className="mt-1.5 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                          <span className="truncate">{getClientName(project)}</span>
                          <span className="tabular-nums">
                            {due ? `Target ${format(due, 'MMM d, yyyy')}` : 'No target date'}
                          </span>
                        </div>
                      </Link>
                    );
                  })}
                </div>
              )}
            </section>
          )}

          {/* 5. TIME & WORK RECORDS TAB */}
          {activeTab === 'time' && (
            <section className="overflow-hidden rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 px-5 py-4">
                <div>
                  <h2 className="text-[16px] font-bold text-slate-900 dark:text-slate-100">
                    Time &amp; work records
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    Total {formatHoursFromSeconds(totalWorkedSeconds)} · Billable{' '}
                    {formatHoursFromSeconds(billableWorkedSeconds)} · {timeRows.length}{' '}
                    {timeRows.length === 1 ? 'entry' : 'entries'}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => setIsLogTimeOpen(true)}
                    className="h-9 rounded-xl text-xs font-semibold whitespace-nowrap"
                  >
                    <Clock className="mr-1.5 h-3.5 w-3.5" />
                    Log time
                  </Button>
                  <Button asChild variant="outline" size="sm" className="h-9 rounded-xl text-xs whitespace-nowrap">
                    <Link href="/reports/work-activity">
                      Work report
                      <ExternalLink className="ml-1.5 h-3 w-3" />
                    </Link>
                  </Button>
                </div>
              </div>

              {timeRows.length === 0 ? (
                <div className="px-5 py-14 text-center">
                  <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                    No project time recorded yet.
                  </p>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    Log completed work or track time on project tasks to view hours and billing status here.
                  </p>
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => setIsLogTimeOpen(true)}
                    className="mt-3 rounded-xl"
                  >
                    <Clock className="mr-1.5 h-3.5 w-3.5" />
                    Log first entry
                  </Button>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow className="border-b border-slate-200/70 dark:border-slate-800 bg-[#f4f7f5] dark:bg-slate-800/60 hover:bg-[#f4f7f5] dark:hover:bg-slate-800/60">
                        <TableHead className="h-10 pl-5 text-xs font-semibold text-slate-600 dark:text-slate-300">
                          Date
                        </TableHead>
                        <TableHead className="h-10 text-xs font-semibold text-slate-600 dark:text-slate-300">
                          Project
                        </TableHead>
                        <TableHead className="h-10 text-xs font-semibold text-slate-600 dark:text-slate-300">
                          Work description
                        </TableHead>
                        <TableHead className="h-10 text-xs font-semibold text-slate-600 dark:text-slate-300">
                          Worker
                        </TableHead>
                        <TableHead className="h-10 text-xs font-semibold text-slate-600 dark:text-slate-300">
                          Billing
                        </TableHead>
                        <TableHead className="h-10 pr-5 text-right text-xs font-semibold text-slate-600 dark:text-slate-300">
                          Hours
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {timeRows.slice(0, 50).map((row) => (
                        <TableRow
                          key={row.id}
                          onClick={() => row.projectPath && router.push(`${row.projectPath}?tab=time`)}
                          className={cn(
                            'border-b border-slate-100 dark:border-slate-800/80 transition-colors',
                            row.projectPath && 'cursor-pointer hover:bg-emerald-50/40 dark:hover:bg-emerald-950/20',
                          )}
                        >
                          <TableCell className="py-3 pl-5 text-xs tabular-nums whitespace-nowrap text-slate-700 dark:text-slate-300">
                            {format(row.date, 'MMM d, yyyy')}
                          </TableCell>
                          <TableCell className="py-3 text-xs font-semibold text-primary whitespace-nowrap">
                            {row.projectName}
                          </TableCell>
                          <TableCell className="py-3">
                            <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                              {row.subject}
                            </p>
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                              {row.sourceLabel}
                            </p>
                          </TableCell>
                          <TableCell className="py-3 text-xs text-slate-600 dark:text-slate-400 whitespace-nowrap">
                            {row.workerName}
                          </TableCell>
                          <TableCell className="py-3 text-xs whitespace-nowrap">
                            <span
                              className={cn(
                                row.billed
                                  ? 'font-semibold text-primary'
                                  : row.isBillable
                                    ? 'text-slate-700 dark:text-slate-300'
                                    : 'text-slate-400 dark:text-slate-500',
                              )}
                            >
                              {row.billed ? 'Billed' : row.isBillable ? 'Billable' : 'Non-billable'}
                            </span>
                          </TableCell>
                          <TableCell className="py-3 pr-5 text-right text-xs font-semibold tabular-nums whitespace-nowrap text-slate-900 dark:text-slate-100">
                            {formatHoursFromSeconds(row.durationSeconds)}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </section>
          )}

          {/* 6. IDEAS TAB */}
          {activeTab === 'ideas' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                  Capture ideas quickly and promote promising ones into new projects.
                </p>
                <div className="flex items-center gap-2">
                  <Button asChild variant="outline" size="sm" className="h-9 rounded-xl text-xs whitespace-nowrap">
                    <Link href="/idea-board/organize">Organize Ideas</Link>
                  </Button>
                  <Button asChild variant="outline" size="sm" className="h-9 rounded-xl text-xs whitespace-nowrap">
                    <Link href="/idea-board">
                      Open full screen
                      <ExternalLink className="ml-1.5 h-3 w-3" />
                    </Link>
                  </Button>
                </div>
              </div>
              <IdeaListView embedded />
            </div>
          )}
        </main>
      </div>

      {isLogTimeOpen && (
        <LogTimeDialog
          isOpen={isLogTimeOpen}
          onOpenChange={setIsLogTimeOpen}
          workers={workers}
          onTimeLogged={loadHubData}
        />
      )}
    </>
  );
}
