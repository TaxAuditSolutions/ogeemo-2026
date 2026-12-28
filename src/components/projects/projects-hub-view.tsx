'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { addDays, format, isBefore, startOfDay } from 'date-fns';
import {
  Calendar as CalendarIcon,
  ChevronDown,
  ChevronRight,
  Clock,
  ExternalLink,
  List,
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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { OgeemoIcon, OgeemoInfoIcon } from '@/components/icons/ogeemo-icons';
import { FileTypeBadgeIcon } from '@/components/files/file-type-badge-icon';
import { LogTimeDialog } from '@/components/reports/log-time-dialog';
import {
  ProjectWorkspaceShell,
  VALID_PROJECT_WORKSPACE_TABS,
} from '@/components/projects/project-workspace-shell';
import type { ProjectDetailTabId } from '@/components/projects/project-detail-tabs';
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
import { getFiles } from '@/core/file-service';
import { ensureDocumentSystemFolders } from '@/core/file-manager-folders';
import {
  getInvoices,
  getQuotes,
  getWorkOrders,
  type Invoice,
  type Quote,
  type WorkOrder,
} from '@/core/accounting-service';
import {
  buildFileDocumentRow,
  buildGeneratedDocumentRows,
  type UnifiedDocumentRow,
} from '@/lib/generated-documents';
import { getUserInitials } from '@/lib/document-naming';
import type { Event as TaskEvent } from '@/types/calendar-types';
import type { FileItem, FolderItem } from '@/data/files';
import { getProjectPath } from '@/lib/project-url';
import { cn } from '@/lib/utils';

type TaskFilterStatus = 'all' | 'open' | 'inProgress' | 'done';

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

function getStatusLabelAndColor(status?: ProjectStatus): { label: string; className: string } {
  switch (status) {
    case 'active':
      return { label: 'Active', className: 'text-[#0c6b53] dark:text-emerald-400' };
    case 'on-hold':
      return { label: 'On Hold', className: 'text-amber-700 dark:text-amber-400' };
    case 'completed':
      return { label: 'Completed', className: 'text-slate-500 dark:text-slate-400' };
    case 'planning':
    default:
      return { label: 'Planning', className: 'text-sky-700 dark:text-sky-400' };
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
      <div className="h-[460px] w-full rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900" />
    </div>
  );
}

export function ProjectsHubView() {
  const { user, isLoading: isAuthLoading } = useAuth();
  const { toast } = useToast();
  const router = useRouter();
  const searchParams = useSearchParams();

  const initialTab = searchParams?.get('tab') as ProjectDetailTabId | null;
  const [activeTab, setActiveTab] = useState<ProjectDetailTabId>(
    initialTab && VALID_PROJECT_WORKSPACE_TABS.has(initialTab) ? initialTab : 'overview',
  );

  const [isLoading, setIsLoading] = useState(true);
  const [projects, setProjects] = useState<Project[]>([]);
  const [allTasks, setAllTasks] = useState<TaskEvent[]>([]);
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [workers, setWorkers] = useState<Worker[]>([]);
  const [timeLogs, setTimeLogs] = useState<TimeLog[]>([]);
  const [docFolders, setDocFolders] = useState<FolderItem[]>([]);
  const [allFiles, setAllFiles] = useState<FileItem[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [quotes, setQuotes] = useState<Quote[]>([]);
  const [workOrders, setWorkOrders] = useState<WorkOrder[]>([]);

  // Interactive filter states across tabs
  const [overviewSearch, setOverviewSearch] = useState('');
  const [taskSearch, setTaskSearch] = useState('');
  const [taskStatusFilter, setTaskStatusFilter] = useState<TaskFilterStatus>('open');
  const [taskProjectFilter, setTaskProjectFilter] = useState<string>('all');
  const [notesSearch, setNotesSearch] = useState('');
  const [docsSearch, setDocsSearch] = useState('');
  const [docsCategoryFilter, setDocsCategoryFilter] = useState<string>('all');
  const [isLogTimeOpen, setIsLogTimeOpen] = useState(false);

  useEffect(() => {
    const tabParam = searchParams?.get('tab') as ProjectDetailTabId | null;
    if (tabParam && VALID_PROJECT_WORKSPACE_TABS.has(tabParam)) {
      setActiveTab(tabParam);
    } else if (!tabParam) {
      setActiveTab('overview');
    }
  }, [searchParams]);

  const handleSelectTab = useCallback(
    (tab: ProjectDetailTabId) => {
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
      const [
        fetchedProjects,
        fetchedTasks,
        fetchedContacts,
        fetchedWorkers,
        fetchedTimeLogs,
        fetchedDocFolders,
        fetchedFiles,
        fetchedInvoices,
        fetchedQuotes,
        fetchedWorkOrders,
      ] = await Promise.all([
        getProjects(user.uid).catch(() => []),
        getTasksForUser(user.uid).catch(() => []),
        getContacts(user.uid).catch(() => []),
        getWorkers(user.uid).catch(() => []),
        getTimeLogs(user.uid).catch(() => []),
        ensureDocumentSystemFolders(user.uid).catch(() => []),
        getFiles(user.uid).catch(() => []),
        getInvoices(user.uid).catch(() => []),
        getQuotes(user.uid).catch(() => []),
        getWorkOrders(user.uid).catch(() => []),
      ]);

      setProjects(fetchedProjects);
      setAllTasks(fetchedTasks.filter((t) => !t.ritualType));
      setContacts(fetchedContacts);
      setWorkers(fetchedWorkers);
      setTimeLogs(fetchedTimeLogs);
      setDocFolders(fetchedDocFolders);
      setAllFiles(fetchedFiles);
      setInvoices(fetchedInvoices);
      setQuotes(fetchedQuotes);
      setWorkOrders(fetchedWorkOrders);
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
  const contactByDocFolderId = useMemo(() => {
    const map = new Map<string, Contact>();
    for (const c of contacts) {
      if (c.documentFolderId) map.set(c.documentFolderId, c);
    }
    return map;
  }, [contacts]);
  const folderMap = useMemo(() => new Map(docFolders.map((f) => [f.id, f])), [docFolders]);
  const workerNameById = useMemo(() => new Map(workers.map((w) => [w.id, w.name])), [workers]);
  const userInitials = useMemo(
    () => getUserInitials(user?.displayName, user?.email),
    [user?.displayName, user?.email],
  );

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

  // Scope tasks and file notes to projects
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

  // Portfolio-wide project documents (uploaded files + generated records linked to project clients/work orders)
  const portfolioDocuments = useMemo<UnifiedDocumentRow[]>(() => {
    if (projects.length === 0) return [];
    const projectIds = new Set(projects.map((p) => p.id));
    const projectNameSet = new Set(projects.map((p) => p.name.trim().toLowerCase()));
    const projectContactIds = new Set(
      projects
        .map((p) => p.contactId || p.clientId)
        .filter((cid): cid is string => Boolean(cid)),
    );
    const projectWorkOrderIds = new Set(
      projectWorkTasks.map((t) => t.workOrderId).filter((id): id is string => Boolean(id)),
    );
    const projectInvoiceIds = new Set(
      projectWorkTasks.map((t) => t.billedInvoiceId).filter((id): id is string => Boolean(id)),
    );

    const matchingFiles = allFiles.filter((file) => {
      if (file.relatedProjectId && projectIds.has(file.relatedProjectId)) return true;
      if (
        file.relatedProjectName &&
        projectNameSet.has(file.relatedProjectName.trim().toLowerCase())
      ) {
        return true;
      }
      return false;
    });

    const uploadedRows = matchingFiles.map((file) =>
      buildFileDocumentRow({
        file,
        folderMap,
        contactById,
        contactByDocFolderId,
        projectById,
        userInitials,
      }),
    );

    const scopedInvoices = invoices.filter(
      (inv) =>
        projectInvoiceIds.has(inv.id) ||
        Boolean(inv.contactId && projectContactIds.has(inv.contactId)),
    );
    const scopedQuotes = quotes.filter((q) =>
      Boolean(q.contactId && projectContactIds.has(q.contactId)),
    );
    const scopedWorkOrders = workOrders.filter(
      (wo) =>
        projectWorkOrderIds.has(wo.id) ||
        Boolean(wo.contactId && projectContactIds.has(wo.contactId)),
    );

    const generatedRows = buildGeneratedDocumentRows({
      invoices: scopedInvoices,
      quotes: scopedQuotes,
      workOrders: scopedWorkOrders,
      projects: [],
      contactById,
      favoriteGeneratedIds: new Set(),
      userInitials,
    });

    return [...uploadedRows, ...generatedRows].sort((a, b) => b.date.getTime() - a.date.getTime());
  }, [
    projects,
    projectWorkTasks,
    allFiles,
    folderMap,
    contactById,
    contactByDocFolderId,
    projectById,
    userInitials,
    invoices,
    quotes,
    workOrders,
  ]);

  // Ordered projects (Active -> Planning -> On Hold -> Completed)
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

    return base.length > 0 || q ? base : orderedProjects;
  }, [orderedProjects, overviewSearch, getClientName]);

  // Filtered tasks for Portfolio Tasks & Assignments tab
  const filteredPortfolioTasks = useMemo(() => {
    const q = taskSearch.trim().toLowerCase();
    return projectWorkTasks
      .filter((task) => {
        if (taskStatusFilter === 'open' && task.status === 'done') return false;
        if (taskStatusFilter === 'inProgress' && task.status !== 'inProgress') return false;
        if (taskStatusFilter === 'done' && task.status !== 'done') return false;
        if (taskProjectFilter !== 'all' && task.projectId !== taskProjectFilter) return false;
        if (!q) return true;
        const proj = task.projectId ? projectById.get(task.projectId) : undefined;
        const assignee = task.workerId ? workerNameById.get(task.workerId) || '' : '';
        return (
          task.title.toLowerCase().includes(q) ||
          (proj?.name || '').toLowerCase().includes(q) ||
          assignee.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        const da = toValidDate(a.dueDate || a.start)?.getTime() ?? Number.MAX_SAFE_INTEGER;
        const db = toValidDate(b.dueDate || b.start)?.getTime() ?? Number.MAX_SAFE_INTEGER;
        if (da !== db) return da - db;
        return a.title.localeCompare(b.title);
      });
  }, [projectWorkTasks, taskStatusFilter, taskProjectFilter, taskSearch, projectById, workerNameById]);

  // Filtered notes & documents for Portfolio Notes & Documents tab
  const filteredNotes = useMemo(() => {
    const q = notesSearch.trim().toLowerCase();
    if (!q) return projectNotes;
    return projectNotes.filter((note) => {
      const proj = note.projectId ? projectById.get(note.projectId) : undefined;
      return (
        note.title.toLowerCase().includes(q) ||
        (note.description || '').toLowerCase().includes(q) ||
        (note.notes || '').toLowerCase().includes(q) ||
        (proj?.name || '').toLowerCase().includes(q)
      );
    });
  }, [projectNotes, notesSearch, projectById]);

  const docCategories = useMemo(() => {
    const cats = new Set<string>();
    for (const d of portfolioDocuments) {
      if (d.category) cats.add(d.category);
    }
    return Array.from(cats).sort();
  }, [portfolioDocuments]);

  const filteredDocuments = useMemo(() => {
    const q = docsSearch.trim().toLowerCase();
    return portfolioDocuments.filter((doc) => {
      if (docsCategoryFilter !== 'all' && doc.category !== docsCategoryFilter) return false;
      if (!q) return true;
      return (
        doc.title.toLowerCase().includes(q) ||
        doc.subtitle.toLowerCase().includes(q) ||
        doc.relatedPrimary.toLowerCase().includes(q) ||
        doc.category.toLowerCase().includes(q)
      );
    });
  }, [portfolioDocuments, docsCategoryFilter, docsSearch]);

  if (isLoading || isAuthLoading) {
    return <ProjectsHubSkeleton />;
  }

  return (
    <>
      <div className="mx-auto flex min-h-full w-full max-w-[1320px] flex-col px-4 py-6 sm:px-6 lg:px-8">
        {/* Top Page Header */}
        <header className="mb-5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex min-w-0 items-center gap-3.5">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 p-1.5 shadow-xs">
              <OgeemoIcon name="projects" framed={false} className="h-9 w-9" />
            </div>
            <div className="min-w-0">
              <h1 className="truncate text-2xl sm:text-[28px] font-bold tracking-tight leading-tight font-headline text-slate-900 dark:text-slate-100">
                Projects
              </h1>
              <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
                Manage projects across your workspace or open a specific project
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Sibling Project Views Strip: Project List · Board · Ideas */}
            <nav
              aria-label="Other project views"
              className="inline-flex items-center rounded-xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 p-1"
            >
              <Link
                href="/projects/list"
                className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold text-primary transition-colors hover:bg-emerald-50/70 dark:hover:bg-emerald-950/40 whitespace-nowrap"
              >
                <List className="h-3.5 w-3.5" />
                Project List
              </Link>
              <Link
                href="/project-status"
                className="rounded-lg px-3 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-400 transition-colors hover:bg-slate-100/80 hover:text-slate-900 dark:hover:bg-slate-800 dark:hover:text-slate-100 whitespace-nowrap"
              >
                Board
              </Link>
              <Link
                href="/idea-board"
                className="rounded-lg px-3 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-400 transition-colors hover:bg-slate-100/80 hover:text-slate-900 dark:hover:bg-slate-800 dark:hover:text-slate-100 whitespace-nowrap"
              >
                Ideas
              </Link>
            </nav>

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

        {/* 4-Column Portfolio Summary Strip */}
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
            onClick={() => handleSelectTab('tasks')}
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

        {/* Unified Emerald Project Workspace Shell with Exact 6 Diagram Sections */}
        <ProjectWorkspaceShell
          activeTab={activeTab}
          onSelectTab={handleSelectTab}
          subtitle="Manage all projects from one coordinated workspace."
          headerRight={
            orderedProjects.length > 0 ? (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button
                    type="button"
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-white/25 bg-white/10 px-3 text-xs font-medium text-white transition-colors hover:bg-white/20 whitespace-nowrap"
                  >
                    Jump to project
                    <ChevronDown className="h-3.5 w-3.5 opacity-85" />
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-72 max-h-80 overflow-y-auto">
                  <DropdownMenuLabel className="text-xs text-slate-500 font-medium">
                    Open a specific Project Workspace
                  </DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  {orderedProjects.map((project) => {
                    const statusMeta = getStatusLabelAndColor(project.status);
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
                        <span className={cn('shrink-0 text-xs font-semibold', statusMeta.className)}>
                          {statusMeta.label}
                        </span>
                      </DropdownMenuItem>
                    );
                  })}
                </DropdownMenuContent>
              </DropdownMenu>
            ) : null
          }
        >
          {/* 1. PROJECT OVERVIEW */}
          {activeTab === 'overview' && (
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
              {/* Left: Active Projects Launchpad */}
              <section className="flex flex-col rounded-xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 lg:col-span-7">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 px-5 py-3.5">
                  <div className="flex items-center gap-2">
                    <h3 className="text-[15px] font-bold text-slate-900 dark:text-slate-100">
                      Active projects
                    </h3>
                    <span className="text-xs font-medium tabular-nums text-slate-400">
                      · {filteredOverviewProjects.length}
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
                        className="h-9 rounded-lg border-slate-200/90 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-950 pl-9 pr-8 text-sm"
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
                      Create your first project to manage tasks, schedules, time records, notes, and documents in one workspace.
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
                      const statusMeta = getStatusLabelAndColor(project.status);
                      const due = toValidDate(project.endDate);
                      return (
                        <Link
                          key={project.id}
                          href={getProjectPath(project)}
                          className="group flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 transition-colors hover:bg-emerald-50/40 dark:hover:bg-emerald-950/20"
                        >
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100 group-hover:text-primary transition-colors">
                              {project.name}
                            </p>
                            <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                              <span>{getClientName(project)}</span>
                              <span aria-hidden="true"> · </span>
                              <span className={cn('font-medium', statusMeta.className)}>
                                {statusMeta.label}
                              </span>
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

              {/* Right: Deadlines + Recent Notes & Documents Snapshot */}
              <div className="space-y-5 lg:col-span-5">
                <section className="rounded-xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-[15px] font-bold text-slate-900 dark:text-slate-100">
                      Upcoming deadlines &amp; tasks
                    </h3>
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

                <section className="rounded-xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-[15px] font-bold text-slate-900 dark:text-slate-100">
                      Recent notes &amp; documents
                    </h3>
                    <button
                      type="button"
                      onClick={() => handleSelectTab('notes-documents')}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:opacity-80"
                    >
                      View all
                      <ChevronRight className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  {projectNotes.length === 0 && portfolioDocuments.length === 0 ? (
                    <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
                      No project notes or documents yet. Open any project to record notes or upload files.
                    </p>
                  ) : (
                    <div className="mt-3 divide-y divide-slate-100 dark:divide-slate-800/80">
                      {projectNotes.slice(0, 3).map((note) => {
                        const project = note.projectId ? projectById.get(note.projectId) : undefined;
                        const d = toValidDate(note.updatedAt || note.createdAt);
                        const href = project
                          ? `${getProjectPath(project)}?tab=notes-documents`
                          : '/projects/list';
                        return (
                          <Link
                            key={note.id}
                            href={href}
                            className="group -mx-2 flex items-center justify-between gap-3 rounded-lg px-2 py-2.5 transition-colors hover:bg-emerald-50/40 dark:hover:bg-emerald-950/20"
                          >
                            <div className="min-w-0">
                              <p className="truncate text-sm font-medium text-slate-900 dark:text-slate-100 group-hover:text-primary transition-colors">
                                {note.title}
                              </p>
                              <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                                Note{project ? ` · ${project.name}` : ''}
                                {d ? ` · ${format(d, 'MMM d')}` : ''}
                              </p>
                            </div>
                            <ChevronRight className="h-4 w-4 shrink-0 text-slate-400 group-hover:text-primary" />
                          </Link>
                        );
                      })}
                      {portfolioDocuments.slice(0, 2).map((doc) => {
                        const project = doc.relatedProjectId
                          ? projectById.get(doc.relatedProjectId)
                          : undefined;
                        const href =
                          doc.internalHref ||
                          (project ? `${getProjectPath(project)}?tab=notes-documents` : '/document-manager');
                        return (
                          <Link
                            key={doc.id}
                            href={href}
                            className="group -mx-2 flex items-center justify-between gap-3 rounded-lg px-2 py-2.5 transition-colors hover:bg-emerald-50/40 dark:hover:bg-emerald-950/20"
                          >
                            <div className="flex min-w-0 items-center gap-2.5">
                              <FileTypeBadgeIcon badge={doc.fileBadge} />
                              <div className="min-w-0">
                                <p className="truncate text-sm font-medium text-slate-900 dark:text-slate-100 group-hover:text-primary transition-colors">
                                  {doc.title}
                                </p>
                                <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                                  {doc.category} · {format(doc.date, 'MMM d, yyyy')}
                                </p>
                              </div>
                            </div>
                            <ChevronRight className="h-4 w-4 shrink-0 text-slate-400 group-hover:text-primary" />
                          </Link>
                        );
                      })}
                    </div>
                  )}
                </section>
              </div>
            </div>
          )}

          {/* 2. TASKS & ASSIGNMENTS */}
          {activeTab === 'tasks' && (
            <section className="overflow-hidden rounded-xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 px-5 py-4">
                <div>
                  <h3 className="text-[16px] font-bold text-slate-900 dark:text-slate-100">
                    Tasks &amp; assignments
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    {filteredPortfolioTasks.length}{' '}
                    {filteredPortfolioTasks.length === 1 ? 'task' : 'tasks'} shown across{' '}
                    {projects.length} {projects.length === 1 ? 'project' : 'projects'}
                  </p>
                </div>
                <Button asChild size="sm" className="h-9 rounded-lg text-xs font-medium whitespace-nowrap">
                  <Link href="/event-manager?mode=create-task">
                    <Plus className="mr-1.5 h-3.5 w-3.5" />
                    New task
                  </Link>
                </Button>
              </div>

              {/* Filter Bar */}
              <div className="flex flex-wrap items-center gap-2.5 border-b border-slate-100 dark:border-slate-800 px-5 py-3">
                <div className="relative flex-1 min-w-[200px]">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <Input
                    value={taskSearch}
                    onChange={(e) => setTaskSearch(e.target.value)}
                    placeholder="Search tasks, projects, or assignees..."
                    className="h-9 rounded-lg border-slate-200/90 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-950 pl-9 pr-8 text-sm"
                  />
                  {taskSearch && (
                    <button
                      type="button"
                      onClick={() => setTaskSearch('')}
                      aria-label="Clear task search"
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>

                <div className="inline-flex items-center gap-1 rounded-lg bg-slate-100 dark:bg-slate-800 p-1">
                  {(
                    [
                      { id: 'open', label: 'Open' },
                      { id: 'inProgress', label: 'In Progress' },
                      { id: 'done', label: 'Completed' },
                      { id: 'all', label: 'All' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setTaskStatusFilter(opt.id)}
                      className={cn(
                        'rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap',
                        taskStatusFilter === opt.id
                          ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs font-semibold'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100',
                      )}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                <Select value={taskProjectFilter} onValueChange={setTaskProjectFilter}>
                  <SelectTrigger className="h-9 w-[200px] rounded-lg text-xs">
                    <SelectValue placeholder="All projects" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All projects</SelectItem>
                    {orderedProjects.map((p) => (
                      <SelectItem key={p.id} value={p.id}>
                        {p.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {filteredPortfolioTasks.length === 0 ? (
                <div className="px-5 py-14 text-center">
                  <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                    No matching project tasks.
                  </p>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    Try adjusting the filter or open a project to manage its Task Board and Steps Planner.
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow className="border-b border-slate-200/70 dark:border-slate-800 bg-[#f4f7f5] dark:bg-slate-800/60 hover:bg-[#f4f7f5] dark:hover:bg-slate-800/60">
                        <TableHead className="h-10 pl-5 text-xs font-semibold text-slate-600 dark:text-slate-300">
                          Task
                        </TableHead>
                        <TableHead className="h-10 text-xs font-semibold text-slate-600 dark:text-slate-300">
                          Project
                        </TableHead>
                        <TableHead className="h-10 text-xs font-semibold text-slate-600 dark:text-slate-300">
                          Assigned
                        </TableHead>
                        <TableHead className="h-10 text-xs font-semibold text-slate-600 dark:text-slate-300">
                          Due date
                        </TableHead>
                        <TableHead className="h-10 pr-5 text-right text-xs font-semibold text-slate-600 dark:text-slate-300">
                          Status
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {filteredPortfolioTasks.slice(0, 60).map((task) => {
                        const project = task.projectId ? projectById.get(task.projectId) : undefined;
                        const due = toValidDate(task.dueDate || task.start);
                        const isDone = task.status === 'done';
                        const isOverdue = Boolean(due && !isDone && isBefore(due, today));
                        const assignee = task.workerId ? workerNameById.get(task.workerId) : null;

                        return (
                          <TableRow
                            key={task.id}
                            onClick={() => router.push(`/event-manager?eventId=${task.id}`)}
                            className="group cursor-pointer border-b border-slate-100 dark:border-slate-800/80 transition-colors hover:bg-emerald-50/40 dark:hover:bg-emerald-950/20"
                          >
                            <TableCell className="py-3 pl-5 text-sm font-semibold text-slate-900 dark:text-slate-100 group-hover:text-primary transition-colors">
                              {task.title}
                            </TableCell>
                            <TableCell className="py-3 text-xs font-semibold whitespace-nowrap">
                              {project ? (
                                <Link
                                  href={`${getProjectPath(project)}?tab=tasks`}
                                  onClick={(e) => e.stopPropagation()}
                                  className="text-primary hover:underline"
                                >
                                  {project.name}
                                </Link>
                              ) : (
                                '—'
                              )}
                            </TableCell>
                            <TableCell className="py-3 text-xs text-slate-600 dark:text-slate-400 whitespace-nowrap">
                              {assignee || 'Unassigned'}
                            </TableCell>
                            <TableCell
                              className={cn(
                                'py-3 text-xs tabular-nums whitespace-nowrap',
                                isOverdue
                                  ? 'font-semibold text-rose-600 dark:text-rose-400'
                                  : 'text-slate-600 dark:text-slate-400',
                              )}
                            >
                              {due ? format(due, 'MMM d, yyyy') : 'Not set'}
                            </TableCell>
                            <TableCell className="py-3 pr-5 text-right text-xs font-medium whitespace-nowrap">
                              <span className="inline-flex items-center justify-end gap-1.5">
                                <span
                                  className={cn(
                                    isDone
                                      ? 'text-primary'
                                      : isOverdue
                                        ? 'text-rose-600 dark:text-rose-400'
                                        : 'text-slate-600 dark:text-slate-400',
                                  )}
                                >
                                  {isOverdue ? `${getTaskStatusLabel(task.status)} · Overdue` : getTaskStatusLabel(task.status)}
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

          {/* 3. SCHEDULE */}
          {activeTab === 'schedule' && (
            <section className="overflow-hidden rounded-xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 px-5 py-4">
                <div>
                  <h3 className="text-[16px] font-bold text-slate-900 dark:text-slate-100">
                    Project schedule
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    {scheduleItems.length} scheduled {scheduleItems.length === 1 ? 'item' : 'items'} across all projects
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Button asChild variant="outline" size="sm" className="h-9 rounded-lg text-xs whitespace-nowrap">
                    <Link href="/event-manager">
                      <Plus className="mr-1.5 h-3.5 w-3.5" />
                      Schedule task
                    </Link>
                  </Button>
                  <Button asChild variant="ghost" size="sm" className="h-9 rounded-lg text-xs text-primary whitespace-nowrap">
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
                    Add target completion dates to projects or schedule tasks to build your timeline.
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

          {/* 4. PROGRESS */}
          {activeTab === 'progress' && (
            <section className="overflow-hidden rounded-xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 px-5 py-4">
                <div>
                  <h3 className="text-[16px] font-bold text-slate-900 dark:text-slate-100">
                    Project progress
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    {portfolioSummary.completedTasksCount} of {projectWorkTasks.length} tasks completed across {projects.length}{' '}
                    {projects.length === 1 ? 'project' : 'projects'}
                  </p>
                </div>
                <Button asChild variant="outline" size="sm" className="h-9 rounded-lg text-xs whitespace-nowrap">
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
                    const statusMeta = getStatusLabelAndColor(project.status);
                    const due = toValidDate(project.endDate);
                    return (
                      <Link
                        key={project.id}
                        href={`${getProjectPath(project)}?tab=progress`}
                        className="group block px-5 py-4 transition-colors hover:bg-emerald-50/40 dark:hover:bg-emerald-950/20"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex min-w-0 items-center gap-2">
                            <p className="truncate text-sm font-bold text-slate-900 dark:text-slate-100 group-hover:text-primary transition-colors">
                              {project.name}
                            </p>
                            <span className={cn('text-xs font-medium', statusMeta.className)}>
                              · {statusMeta.label}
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

          {/* 5. TIME & WORK RECORDS */}
          {activeTab === 'time' && (
            <section className="overflow-hidden rounded-xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 px-5 py-4">
                <div>
                  <h3 className="text-[16px] font-bold text-slate-900 dark:text-slate-100">
                    Time &amp; work records
                  </h3>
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
                    className="h-9 rounded-lg text-xs font-semibold whitespace-nowrap"
                  >
                    <Clock className="mr-1.5 h-3.5 w-3.5" />
                    Log time
                  </Button>
                  <Button asChild variant="outline" size="sm" className="h-9 rounded-lg text-xs whitespace-nowrap">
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
                    className="mt-3 rounded-lg"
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

          {/* 6. NOTES & DOCUMENTS */}
          {activeTab === 'notes-documents' && (
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
              {/* Left: Project Notes Across Portfolio */}
              <section className="flex flex-col rounded-xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 lg:col-span-5">
                <div className="flex items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 px-5 py-3.5">
                  <div className="flex items-center gap-2">
                    <OgeemoIcon name="user-notes" framed={false} className="h-5 w-5" />
                    <h3 className="text-[15px] font-bold text-slate-900 dark:text-slate-100">
                      Project notes
                    </h3>
                    <span className="text-xs font-medium tabular-nums text-slate-400">
                      · {filteredNotes.length}
                    </span>
                  </div>
                  <Button asChild variant="outline" size="sm" className="h-8 rounded-lg text-xs text-primary">
                    <Link href="/event-manager?mode=file-note">
                      <Plus className="mr-1 h-3.5 w-3.5" />
                      Add file note
                    </Link>
                  </Button>
                </div>

                <div className="border-b border-slate-100 dark:border-slate-800 px-5 py-3">
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <Input
                      value={notesSearch}
                      onChange={(e) => setNotesSearch(e.target.value)}
                      placeholder="Search project notes..."
                      className="h-9 rounded-lg border-slate-200/90 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-950 pl-9 pr-8 text-sm"
                    />
                    {notesSearch && (
                      <button
                        type="button"
                        onClick={() => setNotesSearch('')}
                        aria-label="Clear notes search"
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {filteredNotes.length === 0 ? (
                  <div className="flex flex-1 flex-col items-center justify-center px-6 py-12 text-center">
                    <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                      {notesSearch ? 'No matching notes found.' : 'No project file notes yet.'}
                    </p>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      Capture client confirmations, briefings, or updates inside any Project Workspace.
                    </p>
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                    {filteredNotes.slice(0, 25).map((note) => {
                      const project = note.projectId ? projectById.get(note.projectId) : undefined;
                      const d = toValidDate(note.updatedAt || note.createdAt);
                      const href = project
                        ? `${getProjectPath(project)}?tab=notes-documents`
                        : `/event-manager?eventId=${note.id}`;
                      return (
                        <Link
                          key={note.id}
                          href={href}
                          className="group block px-5 py-3.5 transition-colors hover:bg-emerald-50/40 dark:hover:bg-emerald-950/20"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <p className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100 group-hover:text-primary transition-colors">
                              {note.title}
                            </p>
                            {d && (
                              <span className="shrink-0 text-xs tabular-nums text-slate-400">
                                {format(d, 'MMM d, yyyy')}
                              </span>
                            )}
                          </div>
                          {project && (
                            <p className="mt-0.5 truncate text-xs font-medium text-primary">
                              {project.name}
                            </p>
                          )}
                          {(note.description || note.notes) && (
                            <p className="mt-1 line-clamp-2 text-xs text-slate-500 dark:text-slate-400">
                              {note.description || note.notes}
                            </p>
                          )}
                        </Link>
                      );
                    })}
                  </div>
                )}
              </section>

              {/* Right: Project Documents Across Portfolio */}
              <section className="flex flex-col overflow-hidden rounded-xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 lg:col-span-7">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 px-5 py-3.5">
                  <div className="flex items-center gap-2">
                    <OgeemoIcon name="document-manager" framed={false} className="h-5 w-5" />
                    <h3 className="text-[15px] font-bold text-slate-900 dark:text-slate-100">
                      Project documents
                    </h3>
                    <span className="text-xs font-medium tabular-nums text-slate-400">
                      · {filteredDocuments.length}
                    </span>
                  </div>
                  <Button asChild variant="outline" size="sm" className="h-8 rounded-lg text-xs whitespace-nowrap">
                    <Link href="/document-manager">
                      Document Manager
                      <ExternalLink className="ml-1.5 h-3 w-3" />
                    </Link>
                  </Button>
                </div>

                <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 dark:border-slate-800 px-5 py-3">
                  <div className="relative flex-1 min-w-[180px]">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <Input
                      value={docsSearch}
                      onChange={(e) => setDocsSearch(e.target.value)}
                      placeholder="Search documents..."
                      className="h-9 rounded-lg border-slate-200/90 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-950 pl-9 pr-8 text-sm"
                    />
                    {docsSearch && (
                      <button
                        type="button"
                        onClick={() => setDocsSearch('')}
                        aria-label="Clear documents search"
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>

                  <Select value={docsCategoryFilter} onValueChange={setDocsCategoryFilter}>
                    <SelectTrigger className="h-9 w-[165px] rounded-lg text-xs">
                      <SelectValue placeholder="All categories" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All categories</SelectItem>
                      {docCategories.map((cat) => (
                        <SelectItem key={cat} value={cat}>
                          {cat}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                {filteredDocuments.length === 0 ? (
                  <div className="flex flex-1 flex-col items-center justify-center px-6 py-12 text-center">
                    <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                      {docsSearch || docsCategoryFilter !== 'all'
                        ? 'No matching documents found.'
                        : 'No project documents yet.'}
                    </p>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      Upload files inside a Project Workspace—generated invoices, quotes, and work orders appear automatically.
                    </p>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <Table>
                      <TableHeader>
                        <TableRow className="border-b border-slate-200/70 dark:border-slate-800 bg-[#f4f7f5] dark:bg-slate-800/60 hover:bg-[#f4f7f5] dark:hover:bg-slate-800/60">
                          <TableHead className="h-10 pl-5 text-xs font-semibold text-slate-600 dark:text-slate-300">
                            Document
                          </TableHead>
                          <TableHead className="h-10 text-xs font-semibold text-slate-600 dark:text-slate-300">
                            Source
                          </TableHead>
                          <TableHead className="h-10 pr-5 text-right text-xs font-semibold text-slate-600 dark:text-slate-300">
                            Date
                          </TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {filteredDocuments.slice(0, 35).map((doc) => {
                          const linkedProject = doc.relatedProjectId
                            ? projectById.get(doc.relatedProjectId)
                            : undefined;
                          const targetHref =
                            doc.internalHref ||
                            (linkedProject
                              ? `${getProjectPath(linkedProject)}?tab=notes-documents`
                              : '/document-manager');
                          return (
                            <TableRow
                              key={doc.id}
                              onClick={() => router.push(targetHref)}
                              className="group cursor-pointer border-b border-slate-100 dark:border-slate-800/80 transition-colors hover:bg-emerald-50/40 dark:hover:bg-emerald-950/20"
                            >
                              <TableCell className="py-3 pl-5">
                                <div className="flex min-w-0 items-center gap-2.5">
                                  <FileTypeBadgeIcon badge={doc.fileBadge} />
                                  <div className="min-w-0">
                                    <p className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100 group-hover:text-primary transition-colors">
                                      {doc.title}
                                    </p>
                                    <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                                      {doc.category}
                                      {doc.relatedPrimary ? ` · ${doc.relatedPrimary}` : ''}
                                    </p>
                                  </div>
                                </div>
                              </TableCell>
                              <TableCell className="py-3 text-xs text-slate-600 dark:text-slate-400 whitespace-nowrap">
                                {doc.source}
                              </TableCell>
                              <TableCell className="py-3 pr-5 text-right text-xs tabular-nums whitespace-nowrap text-slate-600 dark:text-slate-400">
                                {format(doc.date, 'MMM d, yyyy')}
                              </TableCell>
                            </TableRow>
                          );
                        })}
                      </TableBody>
                    </Table>
                  </div>
                )}
              </section>
            </div>
          )}
        </ProjectWorkspaceShell>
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
