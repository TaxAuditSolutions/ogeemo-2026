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
import type { Event as TaskEvent } from '@/types/calendar-types';
import type { FileItem, FolderItem } from '@/data/files';
import { EditProjectDialog } from '@/components/projects/edit-project-dialog';
import { ProjectNotesDocumentsTab } from '@/components/projects/project-notes-documents-tab';
import {
  ProjectOverviewTab,
  ProjectProgressTab,
  ProjectScheduleTab,
  ProjectTasksAssignmentsTab,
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

function ProjectDetailSkeleton() {
  return (
    <div className="mx-auto w-full max-w-[1320px] space-y-5 px-4 py-6 sm:px-6 lg:px-8 animate-pulse">
      <div className="h-4 w-56 rounded bg-slate-200/80 dark:bg-slate-800" />
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="h-12 w-12 rounded-xl bg-slate-200/80 dark:bg-slate-800" />
          <div className="space-y-2">
            <div className="h-7 w-72 rounded bg-slate-200/80 dark:bg-slate-800" />
            <div className="h-4 w-44 rounded bg-slate-200/70 dark:bg-slate-800" />
          </div>
        </div>
        <div className="h-10 w-32 rounded-xl bg-slate-200/80 dark:bg-slate-800" />
      </div>
      <div className="h-20 w-full rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900" />
      <div className="h-10 w-full border-b border-slate-200 dark:border-slate-800" />
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="h-96 rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 lg:col-span-5" />
        <div className="h-96 rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 lg:col-span-7" />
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

  if (isLoading || isAuthLoading) {
    return <ProjectDetailSkeleton />;
  }

  if (!project) {
    return null;
  }

  const statusMeta = getStatusBadgeMeta(project.status);

  return (
    <div className="mx-auto flex min-h-full w-full max-w-[1320px] flex-col px-4 py-6 sm:px-6 lg:px-8">
      {/* Breadcrumb */}
      <nav aria-label="Breadcrumb" className="mb-3 flex flex-wrap items-center gap-1.5 text-xs font-medium">
        <Link href="/projects" className="text-primary transition-opacity hover:opacity-80">
          Projects
        </Link>
        <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
        <Link href="/projects/list" className="text-primary transition-opacity hover:opacity-80">
          Projects List
        </Link>
        <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
        <span className="truncate text-slate-600 dark:text-slate-300">{project.name}</span>
        <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">·</span>
        <span className="whitespace-nowrap text-slate-400 dark:text-slate-500">Project Workspace</span>
      </nav>

      {/* Project Title Header */}
      <header className="mb-5 flex flex-wrap items-start justify-between gap-4">
        <div className="flex min-w-0 items-center gap-3.5">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 p-1.5 shadow-xs">
            <OgeemoIcon name="projects" framed={false} className="h-9 w-9" />
          </div>
          <div className="min-w-0">
            <h1 className="truncate text-2xl sm:text-[28px] font-bold tracking-tight leading-tight font-headline text-slate-900 dark:text-slate-100">
              {project.name}
            </h1>
            {clientDisplayName ? (
              <Link
                href={`/contacts/${linkedContact!.id}`}
                className="mt-0.5 inline-block text-sm font-medium text-slate-500 transition-colors hover:text-primary dark:text-slate-400"
              >
                {clientDisplayName}
              </Link>
            ) : (
              <p className="mt-0.5 text-sm text-slate-400 dark:text-slate-500">Internal project</p>
            )}
          </div>
        </div>

        <Button
          type="button"
          variant="outline"
          onClick={() => setIsEditDialogOpen(true)}
          className="h-10 rounded-xl border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-5 text-sm font-semibold text-primary hover:border-primary/40 hover:bg-emerald-50/70 hover:text-primary dark:hover:bg-emerald-950/30 whitespace-nowrap shrink-0"
        >
          Edit project
        </Button>
      </header>

      {/* 4-Column Project Summary Metadata Card */}
      <section
        aria-label="Project summary"
        className="mb-5 grid grid-cols-2 gap-4 rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 px-5 py-4 sm:grid-cols-4"
      >
        <div className="min-w-0">
          <p className="text-xs text-slate-500 dark:text-slate-400">Project lead</p>
          <p className="mt-1 truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
            {projectLeadWorker ? formatShortPersonName(projectLeadWorker.name) : 'Unassigned'}
          </p>
        </div>

        <div className="min-w-0">
          <p className="text-xs text-slate-500 dark:text-slate-400">Start date</p>
          <p className="mt-1 truncate text-sm font-semibold tabular-nums text-slate-900 dark:text-slate-100">
            {formatMetaDate(project.startDate)}
          </p>
        </div>

        <div className="min-w-0">
          <p className="text-xs text-slate-500 dark:text-slate-400">Target completion</p>
          <p className="mt-1 truncate text-sm font-semibold tabular-nums text-slate-900 dark:text-slate-100">
            {formatMetaDate(project.endDate)}
          </p>
        </div>

        <div className="min-w-0">
          <p className="text-xs text-slate-500 dark:text-slate-400">Status</p>
          <div className="mt-1">
            <span
              className={cn(
                'inline-flex items-center rounded-lg px-2.5 py-0.5 text-xs font-semibold',
                statusMeta.className,
              )}
            >
              {statusMeta.label}
            </span>
          </div>
        </div>
      </section>

      {/* Unified Emerald Project Workspace Shell */}
      <ProjectWorkspaceShell
        activeTab={activeTab}
        onSelectTab={handleSelectTab}
        subtitle={`Managing ${project.name} from one coordinated workspace.`}
        headerRight={
          <div className="flex items-center gap-2">
            {allProjects.length > 1 && (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button
                    type="button"
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-white/25 bg-white/10 px-3 text-xs font-medium text-white transition-colors hover:bg-white/20 whitespace-nowrap"
                  >
                    Switch project
                    <ChevronDown className="h-3.5 w-3.5 opacity-85" />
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
        }
      >
        {activeTab === 'overview' && (
          <ProjectOverviewTab
            project={project}
            linkedContact={linkedContact}
            workTasks={workTasks}
            notes={fileNotes}
            documents={projectDocuments}
            totalWorkedSeconds={totalWorkedSeconds}
            onNavigateTab={handleSelectTab}
            onOpenEditProject={() => setIsEditDialogOpen(true)}
          />
        )}

        {activeTab === 'tasks' && (
          <ProjectTasksAssignmentsTab
            projectId={project.id}
            projectPath={getProjectPath(project)}
          />
        )}

        {activeTab === 'schedule' && (
          <ProjectScheduleTab
            project={project}
            workTasks={workTasks}
            workers={workers}
            onNavigateTab={handleSelectTab}
            onOpenEditProject={() => setIsEditDialogOpen(true)}
          />
        )}

        {activeTab === 'progress' && (
          <ProjectProgressTab
            project={project}
            workTasks={workTasks}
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
    </div>
  );
}
