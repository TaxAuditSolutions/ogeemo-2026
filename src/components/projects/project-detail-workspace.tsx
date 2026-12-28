'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { format } from 'date-fns';
import { ChevronDown, ChevronRight, List } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { OgeemoIcon } from '@/components/icons/ogeemo-icons';
import { useAuth } from '@/context/auth-context';
import { useToast } from '@/hooks/use-toast';
import {
  getProjectById,
  getProjects,
  getTasksForProject,
  updateTask,
  type Project,
  type ProjectStatus,
} from '@/services/project-service';
import { getContacts, type Contact } from '@/services/contact-service';
import { getWorkers, type Worker } from '@/services/payroll-service';
import { getFiles } from '@/core/file-service';
import { ensureDocumentSystemFolders } from '@/core/file-manager-folders';
import { getInvoices, getQuotes, getWorkOrders, type Invoice, type Quote, type WorkOrder } from '@/core/accounting-service';
import { getTimeLogs, type TimeLog } from '@/services/timelog-service';
import { buildFileDocumentRow, buildGeneratedDocumentRows, type UnifiedDocumentRow } from '@/lib/generated-documents';
import { getUserInitials } from '@/lib/document-naming';
import type { Event as TaskEvent, TaskStatus } from '@/types/calendar-types';
import type { FileItem, FolderItem } from '@/data/files';
import { EditProjectDialog } from '@/components/projects/edit-project-dialog';
import { AddProjectTaskDialog } from '@/components/projects/add-project-task-dialog';
import { ProjectNotesDocumentsTab } from '@/components/projects/project-notes-documents-tab';
import { ProjectTasksAssignmentsTab } from '@/components/projects/project-tasks-assignments-tab';
import { ProjectScheduleTab } from '@/components/projects/project-schedule-tab';
import { ProjectProgressTab } from '@/components/projects/project-progress-tab';
import {
  ProjectOverviewTab,
  ProjectTimeRecordsTab,
  type ProjectDetailTabId,
} from '@/components/projects/project-detail-tabs';
import { cn } from '@/lib/utils';
import { getProjectPath } from '@/lib/project-url';
import { recordRecentProjectVisit } from '@/lib/recent-projects';
import { registerPageTrailLabel, replaceTrailPath } from '@/components/layout/last-page-back';
import {
  ProjectWorkspaceShell,
  VALID_PROJECT_WORKSPACE_TABS,
} from '@/components/projects/project-workspace-shell';

function formatShortPersonName(name?: string | null): string {
  if (!name?.trim()) return 'Unassigned';
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) {
    return `${parts[0][0].toUpperCase()}. ${parts[parts.length - 1]}`;
  }
  return parts[0];
}

function formatMetaDate(value?: Date | string | null): string {
  if (!value) return 'Not set';
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return 'Not set';
  return format(d, 'MMM d, yyyy');
}

function getStatusBadgeMeta(status?: ProjectStatus): { label: string; className: string } {
  switch (status) {
    case 'active':
      return {
        label: 'Active',
        className: 'bg-[#e6f4ee] text-[#0c6b53] dark:bg-emerald-950/60 dark:text-emerald-300',
      };
    case 'on-hold':
      return {
        label: 'On hold',
        className: 'bg-[#fdf1dc] text-[#9a6314] dark:bg-amber-950/60 dark:text-amber-300',
      };
    case 'completed':
      return {
        label: 'Completed',
        className: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
      };
    case 'planning':
    default:
      return {
        label: 'Planning',
        className: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
      };
  }
}

function ProjectDetailSkeleton() {
  return (
    <div className="mx-auto w-full max-w-[1200px] space-y-5 px-4 py-6 sm:px-6 lg:px-8 animate-pulse">
      <div className="h-4 w-56 rounded bg-slate-200/80 dark:bg-slate-800" />
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="h-14 w-14 rounded-2xl bg-slate-200/80 dark:bg-slate-800" />
          <div className="space-y-2">
            <div className="h-7 w-72 rounded bg-slate-200/80 dark:bg-slate-800" />
            <div className="h-4 w-44 rounded bg-slate-200/70 dark:bg-slate-800" />
          </div>
        </div>
        <div className="h-10 w-32 rounded-xl bg-slate-200/80 dark:bg-slate-800" />
      </div>
      <div className="h-20 w-full rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900" />
      <div className="h-10 w-full border-b border-slate-200 dark:border-slate-800" />
      <div className="h-28 w-full rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900" />
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="h-72 rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 lg:col-span-8" />
        <div className="h-72 rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 lg:col-span-4" />
      </div>
    </div>
  );
}

export function ProjectDetailWorkspace({ projectId }: { projectId: string }) {
  const { user, isLoading: isAuthLoading } = useAuth();
  const { toast } = useToast();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const initialTabFromUrl = searchParams?.get('tab') as ProjectDetailTabId | null;
  const [activeTab, setActiveTab] = useState<ProjectDetailTabId>(
    initialTabFromUrl && VALID_PROJECT_WORKSPACE_TABS.has(initialTabFromUrl)
      ? initialTabFromUrl
      : 'overview',
  );

  const [isLoading, setIsLoading] = useState(true);
  const [project, setProject] = useState<Project | null>(null);
  const [allProjects, setAllProjects] = useState<Project[]>([]);
  const [projectTasks, setProjectTasks] = useState<TaskEvent[]>([]);
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [workers, setWorkers] = useState<Worker[]>([]);
  const [docFolders, setDocFolders] = useState<FolderItem[]>([]);
  const [allFiles, setAllFiles] = useState<FileItem[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [quotes, setQuotes] = useState<Quote[]>([]);
  const [workOrders, setWorkOrders] = useState<WorkOrder[]>([]);
  const [timeLogs, setTimeLogs] = useState<TimeLog[]>([]);
  const [favoriteGeneratedIds, setFavoriteGeneratedIds] = useState<Set<string>>(new Set());
  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false);
  const [isAddTaskOpen, setIsAddTaskOpen] = useState(false);
  const [addTaskDefaultPhaseId, setAddTaskDefaultPhaseId] = useState<string | null>(null);
  const [togglingTaskId, setTogglingTaskId] = useState<string | null>(null);

  useEffect(() => {
    const tabParam = searchParams?.get('tab') as ProjectDetailTabId | null;
    if (tabParam && VALID_PROJECT_WORKSPACE_TABS.has(tabParam)) {
      setActiveTab(tabParam);
    }
  }, [searchParams]);

  const handleSelectTab = useCallback(
    (tab: ProjectDetailTabId) => {
      setActiveTab(tab);
      const nextParams = new URLSearchParams(searchParams?.toString() || '');
      nextParams.set('tab', tab);
      const basePath = project ? getProjectPath(project) : `/projects/${projectId}`;
      router.replace(`${basePath}?${nextParams.toString()}`, { scroll: false });
    },
    [project, projectId, router, searchParams],
  );

  const loadWorkspaceData = useCallback(async () => {
    if (!user) {
      setIsLoading(false);
      return;
    }
    setIsLoading(true);
    try {
      const fetchedProject = await getProjectById(projectId);

      if (!fetchedProject) {
        toast({ variant: 'destructive', title: 'Project not found' });
        router.push('/projects');
        return;
      }

      const canonicalPath = getProjectPath(fetchedProject);
      registerPageTrailLabel(canonicalPath, fetchedProject.name);
      if (pathname && pathname !== canonicalPath) {
        replaceTrailPath(pathname, canonicalPath, fetchedProject.name);
        const queryStr = searchParams?.toString();
        router.replace(queryStr ? `${canonicalPath}?${queryStr}` : canonicalPath, { scroll: false });
      }

      const [
        fetchedProjects,
        fetchedTasks,
        fetchedContacts,
        fetchedWorkers,
        fetchedDocFolders,
        fetchedFiles,
        fetchedInvoices,
        fetchedQuotes,
        fetchedWorkOrders,
        fetchedTimeLogs,
      ] = await Promise.all([
        getProjects(user.uid).catch(() => []),
        getTasksForProject(user.uid, fetchedProject.id).catch(() => []),
        getContacts(user.uid).catch(() => []),
        getWorkers(user.uid).catch(() => []),
        ensureDocumentSystemFolders(user.uid).catch(() => []),
        getFiles(user.uid).catch(() => []),
        getInvoices(user.uid).catch(() => []),
        getQuotes(user.uid).catch(() => []),
        getWorkOrders(user.uid).catch(() => []),
        getTimeLogs(user.uid).catch(() => []),
      ]);

      setProject(fetchedProject);
      setAllProjects(fetchedProjects);
      setProjectTasks(fetchedTasks.filter((t) => !t.ritualType));
      setContacts(fetchedContacts);
      setWorkers(fetchedWorkers);
      setDocFolders(fetchedDocFolders);
      setAllFiles(fetchedFiles);
      setInvoices(fetchedInvoices);
      setQuotes(fetchedQuotes);
      setWorkOrders(fetchedWorkOrders);
      setTimeLogs(fetchedTimeLogs);
    } catch (error: any) {
      toast({
        variant: 'destructive',
        title: 'Could not load project',
        description: error?.message || 'Please try again.',
      });
    } finally {
      setIsLoading(false);
    }
  }, [user, projectId, pathname, router, searchParams, toast]);

  useEffect(() => {
    if (!isAuthLoading) {
      void loadWorkspaceData();
    }
  }, [isAuthLoading, loadWorkspaceData]);

  const refreshProjectTasks = useCallback(async () => {
    if (!user) return;
    const resolvedId = project?.id || projectId;
    const [freshTasks, freshTimeLogs] = await Promise.all([
      getTasksForProject(user.uid, resolvedId).catch(() => []),
      getTimeLogs(user.uid).catch(() => []),
    ]);
    setProjectTasks(freshTasks.filter((t) => !t.ritualType));
    setTimeLogs(freshTimeLogs);
  }, [user, project?.id, projectId]);

  const refreshDocuments = useCallback(async () => {
    if (!user) return;
    const [freshFiles, freshInvoices, freshQuotes, freshWorkOrders] = await Promise.all([
      getFiles(user.uid).catch(() => []),
      getInvoices(user.uid).catch(() => []),
      getQuotes(user.uid).catch(() => []),
      getWorkOrders(user.uid).catch(() => []),
    ]);
    setAllFiles(freshFiles);
    setInvoices(freshInvoices);
    setQuotes(freshQuotes);
    setWorkOrders(freshWorkOrders);
  }, [user]);

  const contactById = useMemo(() => new Map(contacts.map((c) => [c.id, c])), [contacts]);
  const contactByDocFolderId = useMemo(() => {
    const map = new Map<string, Contact>();
    for (const c of contacts) {
      if (c.documentFolderId) map.set(c.documentFolderId, c);
    }
    return map;
  }, [contacts]);
  const projectById = useMemo(() => new Map(allProjects.map((p) => [p.id, p])), [allProjects]);
  const folderMap = useMemo(() => new Map(docFolders.map((f) => [f.id, f])), [docFolders]);

  useEffect(() => {
    if (project?.id) {
      recordRecentProjectVisit(project.id, user?.uid);
    }
  }, [project?.id, user?.uid]);

  const projectContactId = project?.contactId || project?.clientId || null;
  const linkedContact = projectContactId ? contactById.get(projectContactId) : undefined;
  const clientDisplayName = linkedContact
    ? linkedContact.businessName?.trim() || linkedContact.name
    : null;

  const projectLeadWorker = useMemo(() => {
    if (!project?.projectManagerId) return undefined;
    return workers.find((w) => w.id === project.projectManagerId);
  }, [project?.projectManagerId, workers]);

  const { fileNotes, workTasks } = useMemo(() => {
    const notesList: TaskEvent[] = [];
    const tasksList: TaskEvent[] = [];
    for (const t of projectTasks) {
      if (t.activityType === 'note') notesList.push(t);
      else tasksList.push(t);
    }
    return { fileNotes: notesList, workTasks: tasksList };
  }, [projectTasks]);

  const projectScopedTimeLogs = useMemo(() => {
    if (!project) return [];
    const projectWorkOrderIds = new Set(
      workTasks.map((t) => t.workOrderId).filter((id): id is string => Boolean(id)),
    );
    return timeLogs.filter((log) => {
      if (log.workOrderId && projectWorkOrderIds.has(log.workOrderId)) return true;
      if (projectContactId && log.contactId === projectContactId) {
        // Include client time logs within project date window when project dates exist, otherwise include client logs
        const logDate = log.startTime instanceof Date ? log.startTime : new Date(log.startTime);
        if (project.startDate && logDate < new Date(new Date(project.startDate).setHours(0, 0, 0, 0))) {
          return false;
        }
        return true;
      }
      return false;
    });
  }, [project, projectContactId, timeLogs, workTasks]);

  const totalWorkedSeconds = useMemo(() => {
    let total = 0;
    for (const task of workTasks) {
      if (task.sessions && task.sessions.length > 0) {
        for (const s of task.sessions) total += s.durationSeconds || 0;
      } else if (task.duration) {
        total += task.duration;
      }
    }
    for (const log of projectScopedTimeLogs) {
      total += log.durationSeconds || 0;
    }
    return total;
  }, [workTasks, projectScopedTimeLogs]);

  const userInitials = useMemo(
    () => getUserInitials(user?.displayName, user?.email),
    [user?.displayName, user?.email],
  );

  const projectDocuments = useMemo<UnifiedDocumentRow[]>(() => {
    if (!project) return [];

    // 1. Uploaded / Google Drive / Linked files belonging to this project
    const matchingFiles = allFiles.filter((file) => {
      if (file.relatedProjectId === project.id) return true;
      if (
        file.relatedProjectName &&
        file.relatedProjectName.trim().toLowerCase() === project.name.trim().toLowerCase()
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

    // 2. Generated Ogeemo records (Invoices, Receipts, Quotes, Work Orders) linked to this project or its client
    const projectWorkOrderIds = new Set(
      workTasks.map((t) => t.workOrderId).filter((id): id is string => Boolean(id)),
    );
    const projectInvoiceIds = new Set(
      workTasks.map((t) => t.billedInvoiceId).filter((id): id is string => Boolean(id)),
    );

    const scopedInvoices = invoices.filter(
      (inv) =>
        projectInvoiceIds.has(inv.id) ||
        (projectContactId && inv.contactId === projectContactId),
    );
    const scopedQuotes = quotes.filter((q) => Boolean(projectContactId && q.contactId === projectContactId));
    const scopedWorkOrders = workOrders.filter(
      (wo) =>
        projectWorkOrderIds.has(wo.id) ||
        (projectContactId && wo.contactId === projectContactId),
    );

    const generatedRows = buildGeneratedDocumentRows({
      invoices: scopedInvoices,
      quotes: scopedQuotes,
      workOrders: scopedWorkOrders,
      projects: [], // Exclude self-referential project summary row
      contactById,
      favoriteGeneratedIds,
      userInitials,
    });

    return [...uploadedRows, ...generatedRows].sort((a, b) => b.date.getTime() - a.date.getTime());
  }, [
    project,
    allFiles,
    folderMap,
    contactById,
    contactByDocFolderId,
    projectById,
    userInitials,
    workTasks,
    invoices,
    quotes,
    workOrders,
    projectContactId,
    favoriteGeneratedIds,
  ]);

  const handleToggleGeneratedFavorite = useCallback((docId: string) => {
    setFavoriteGeneratedIds((prev) => {
      const next = new Set(prev);
      if (next.has(docId)) next.delete(docId);
      else next.add(docId);
      return next;
    });
  }, []);

  const handleChangeTaskStatus = useCallback(
    async (task: TaskEvent, nextStatus: TaskStatus) => {
      if (togglingTaskId) return;
      setTogglingTaskId(task.id);
      try {
        await updateTask(task.id, { status: nextStatus });
        setProjectTasks((prev) =>
          prev.map((item) => (item.id === task.id ? { ...item, status: nextStatus } : item)),
        );
        const label =
          nextStatus === 'done'
            ? 'Task completed'
            : nextStatus === 'inProgress'
              ? 'Task marked in progress'
              : 'Task marked not started';
        toast({ title: label, description: task.title });
      } catch (error: any) {
        toast({
          variant: 'destructive',
          title: 'Could not update task',
          description: error?.message || 'Please try again.',
        });
      } finally {
        setTogglingTaskId(null);
      }
    },
    [toast, togglingTaskId],
  );

  const handleToggleTaskComplete = useCallback(
    (task: TaskEvent) => {
      const nextStatus: TaskStatus = task.status === 'done' ? 'todo' : 'done';
      void handleChangeTaskStatus(task, nextStatus);
    },
    [handleChangeTaskStatus],
  );

  const handleOpenAddTask = useCallback((phaseId?: string | null) => {
    setAddTaskDefaultPhaseId(phaseId ?? null);
    setIsAddTaskOpen(true);
  }, []);

  if (isLoading || isAuthLoading) {
    return <ProjectDetailSkeleton />;
  }

  if (!project) {
    return null;
  }

  const statusMeta = getStatusBadgeMeta(project.status);

  return (
    <div className="mx-auto flex min-h-full w-full max-w-[1200px] flex-col px-4 py-6 sm:px-6 lg:px-8">
      {/* Breadcrumb + Quiet Switcher */}
      <div className="mb-3 flex items-center justify-between gap-3">
        <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1.5 text-xs sm:text-[13px] font-medium">
          <Link href="/projects" className="text-[#0c6b53] dark:text-emerald-400 transition-opacity hover:opacity-80 shrink-0">
            Projects
          </Link>
          <ChevronRight className="h-3.5 w-3.5 shrink-0 text-slate-400" />
          <span className="truncate text-slate-500 dark:text-slate-400">{project.name}</span>
        </nav>

        {allProjects.length > 1 && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-slate-500 transition-colors hover:bg-slate-100 hover:text-[#0c6b53] dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-emerald-300 whitespace-nowrap shrink-0"
              >
                Switch project
                <ChevronDown className="h-3.5 w-3.5 opacity-80" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-72 max-h-80 overflow-y-auto">
              <DropdownMenuLabel className="text-xs text-slate-500 font-medium">
                Jump to another project
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                onSelect={() => router.push('/projects')}
                className="cursor-pointer font-medium text-primary"
              >
                Projects Home
              </DropdownMenuItem>
              <DropdownMenuItem
                onSelect={() => router.push('/projects/list')}
                className="cursor-pointer text-slate-600 dark:text-slate-300"
              >
                <List className="mr-2 h-3.5 w-3.5" />
                Projects List
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              {allProjects
                .filter((p) => p.id !== project.id)
                .sort((a, b) => a.name.localeCompare(b.name))
                .map((other) => (
                  <DropdownMenuItem
                    key={other.id}
                    onSelect={() => router.push(getProjectPath(other))}
                    className="cursor-pointer"
                  >
                    <span className="truncate">{other.name}</span>
                  </DropdownMenuItem>
                ))}
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>

      {/* Project Title Header */}
      <header className="mb-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex min-w-0 items-center gap-4">
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-2 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
            <OgeemoIcon name="projects" framed={false} className="h-10 w-10" />
          </div>
          <div className="min-w-0">
            <h1 className="truncate text-2xl sm:text-[30px] font-bold tracking-tight leading-tight font-headline text-slate-900 dark:text-slate-100">
              {project.name}
            </h1>
            {clientDisplayName ? (
              <Link
                href={`/contacts/${linkedContact!.id}`}
                className="mt-0.5 inline-block text-sm sm:text-[15px] font-normal text-slate-500 transition-colors hover:text-[#0c6b53] dark:text-slate-400"
              >
                {clientDisplayName}
              </Link>
            ) : (
              <p className="mt-0.5 text-sm sm:text-[15px] text-slate-400 dark:text-slate-500">
                Internal project
              </p>
            )}
          </div>
        </div>

        <Button
          type="button"
          variant="outline"
          onClick={() => setIsEditDialogOpen(true)}
          className="h-10 rounded-xl border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-6 text-sm font-semibold text-[#0c6b53] dark:text-emerald-300 shadow-[0_1px_2px_rgba(15,23,42,0.03)] hover:border-[#0c6b53]/40 hover:bg-emerald-50/70 hover:text-[#0c6b53] dark:hover:bg-emerald-950/30 whitespace-nowrap shrink-0"
        >
          Edit project
        </Button>
      </header>

      {/* 4-Column Project Summary Metadata Card */}
      <section
        aria-label="Project summary"
        className="mb-4 grid grid-cols-2 gap-4 rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 px-6 py-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)] sm:grid-cols-4"
      >
        <div className="min-w-0">
          <p className="text-xs text-slate-500 dark:text-slate-400">Project lead</p>
          <p className="mt-1 truncate text-sm sm:text-[15px] font-semibold text-slate-900 dark:text-slate-100">
            {projectLeadWorker ? formatShortPersonName(projectLeadWorker.name) : 'Unassigned'}
          </p>
        </div>

        <div className="min-w-0">
          <p className="text-xs text-slate-500 dark:text-slate-400">Start date</p>
          <p className="mt-1 truncate text-sm sm:text-[15px] font-semibold tabular-nums text-slate-900 dark:text-slate-100">
            {formatMetaDate(project.startDate)}
          </p>
        </div>

        <div className="min-w-0">
          <p className="text-xs text-slate-500 dark:text-slate-400">Target completion</p>
          <p className="mt-1 truncate text-sm sm:text-[15px] font-semibold tabular-nums text-slate-900 dark:text-slate-100">
            {formatMetaDate(project.endDate)}
          </p>
        </div>

        <div className="min-w-0">
          <p className="text-xs text-slate-500 dark:text-slate-400">Status</p>
          <div className="mt-1">
            <span
              className={cn(
                'inline-flex min-w-[74px] items-center justify-center rounded-full px-3.5 py-0.5 text-xs font-semibold',
                statusMeta.className,
              )}
            >
              {statusMeta.label}
            </span>
          </div>
        </div>
      </section>

      {/* Clean Horizontal Underline Tab Shell */}
      <ProjectWorkspaceShell activeTab={activeTab} onSelectTab={handleSelectTab}>
        {activeTab === 'overview' && (
          <ProjectOverviewTab
            project={project}
            linkedContact={linkedContact}
            workTasks={workTasks}
            workers={workers}
            totalWorkedSeconds={totalWorkedSeconds}
            togglingTaskId={togglingTaskId}
            onToggleTaskComplete={handleToggleTaskComplete}
            onAddTask={() => handleOpenAddTask(null)}
            onNavigateTab={handleSelectTab}
            onOpenEditProject={() => setIsEditDialogOpen(true)}
          />
        )}

        {activeTab === 'tasks' && (
          <ProjectTasksAssignmentsTab
            project={project}
            workTasks={workTasks}
            workers={workers}
            togglingTaskId={togglingTaskId}
            onToggleTaskComplete={handleToggleTaskComplete}
            onChangeTaskStatus={handleChangeTaskStatus}
            onAddTask={handleOpenAddTask}
            onProjectUpdated={(updated) => setProject(updated)}
          />
        )}

        {activeTab === 'schedule' && (
          <ProjectScheduleTab
            project={project}
            workTasks={workTasks}
            workers={workers}
            onNavigateTab={handleSelectTab}
            onRefresh={refreshProjectTasks}
          />
        )}

        {activeTab === 'progress' && (
          <ProjectProgressTab
            project={project}
            workTasks={workTasks}
            workers={workers}
            onNavigateTab={handleSelectTab}
          />
        )}

        {activeTab === 'time' && (
          <ProjectTimeRecordsTab
            project={project}
            workTasks={workTasks}
            timeLogs={projectScopedTimeLogs}
            workers={workers}
            onRefresh={refreshProjectTasks}
          />
        )}

        {activeTab === 'notes-documents' && (
          <ProjectNotesDocumentsTab
            project={project}
            notes={fileNotes}
            documents={projectDocuments}
            docFolders={docFolders}
            contacts={contacts}
            projects={allProjects}
            workers={workers}
            favoriteGeneratedIds={favoriteGeneratedIds}
            onToggleGeneratedFavorite={handleToggleGeneratedFavorite}
            onRefreshNotes={refreshProjectTasks}
            onRefreshDocuments={refreshDocuments}
          />
        )}
      </ProjectWorkspaceShell>

      {/* Inline Edit Project Modal */}
      <EditProjectDialog
        open={isEditDialogOpen}
        onOpenChange={setIsEditDialogOpen}
        project={project}
        contacts={contacts}
        workers={workers}
        onSaved={(updated) => setProject(updated)}
      />

      {/* Quick Add Task Modal */}
      <AddProjectTaskDialog
        open={isAddTaskOpen}
        onOpenChange={setIsAddTaskOpen}
        project={project}
        workers={workers}
        nextPosition={workTasks.length}
        defaultPhaseId={addTaskDefaultPhaseId}
        onCreated={refreshProjectTasks}
      />
    </div>
  );
}
