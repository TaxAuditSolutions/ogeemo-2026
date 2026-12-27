
'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import {
  MoreVertical,
  Pencil,
  Trash2,
  Archive,
  LoaderCircle,
  Plus,
  Briefcase,
  ListChecks,
  Route,
  GitMerge,
  ChevronsUpDown,
  Check,
  FilePlus2,
  X,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  ChevronRight,
  Search,
  FileText,
} from 'lucide-react';
import { OgeemoIcon } from '@/components/icons/ogeemo-icons';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from '@/components/ui/badge';
import { useAuth } from '@/context/auth-context';
import { subscribeToCopilotWorkflowEvent } from '@/lib/copilot-workflow-events';
import { useToast } from '@/hooks/use-toast';
import { getProjects, deleteProject, getTasksForProject, addProject, updateProject, type Project, deleteProjects, addProjectTemplate, getTasksForUser } from '@/services/project-service';
import { getContacts, type Contact, mergeContacts } from '@/services/contact-service';
import { getWorkers, type Worker } from '@/services/payroll-service';
import { sortProjectList, type ProjectListSortKey } from '@/lib/project-picker';
import { summarizeReassignments } from '@/lib/contact-merge';
import { ProjectManagementHeader } from '@/components/tasks/ProjectManagementHeader';
import { Checkbox } from '../ui/checkbox';
import { cn } from '@/lib/utils';
import ContactFormDialog from '../contacts/contact-form-dialog';
import { getFolders as getContactFolders, type FolderData } from '@/services/contact-folder-service';
import { getCompanies, type Company } from "@/core/accounting-service";
import { getIndustries, type Industry } from '@/services/industry-service';
import { type Event as TaskEvent, type ProjectStatus } from '@/types/calendar-types';
import MergeContactsDialog from '../contacts/MergeContactsDialog';

const statusDisplayMap: Record<ProjectStatus, string> = {
  planning: 'Planning',
  active: 'Active',
  'on-hold': 'On Hold',
  completed: 'Completed',
};

const statusPillClassMap: Record<ProjectStatus, string> = {
  planning: 'bg-sky-50 text-sky-700 border-sky-200/70 dark:bg-sky-950/40 dark:text-sky-300 dark:border-sky-800',
  active: 'bg-emerald-50 text-primary border-emerald-200/70 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800',
  'on-hold': 'bg-amber-50 text-amber-700 border-amber-200/70 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800',
  completed: 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
};

export function ProjectListView() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [projectToDelete, setProjectToDelete] = useState<Project | null>(null);
  const [selectedProjectIds, setSelectedProjectIds] = useState<string[]>([]);
  const [isBulkDeleteAlertOpen, setIsBulkDeleteAlertOpen] = useState(false);
  const [workers, setWorkers] = useState<Worker[]>([]);
  const [events, setEvents] = useState<TaskEvent[]>([]);
  // Sortable register headers (beta request): name / contact / status / worker.
  const [sortConfig, setSortConfig] = useState<{ key: ProjectListSortKey; direction: 'asc' | 'desc' } | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | ProjectStatus>('all');

  const [isContactFormOpen, setIsContactFormOpen] = useState(false);
  const [contactFolders, setContactFolders] = useState<FolderData[]>([]);
  const [companies, setCompanies] = useState<Company[]>([]);
  const [customIndustries, setCustomIndustries] = useState<Industry[]>([]);
  const [isMergeDialogOpen, setIsMergeDialogOpen] = useState(false);
  const [contactToMerge, setContactToMerge] = useState<Contact | null>(null);

  const { user } = useAuth();
  const { toast } = useToast();
  const router = useRouter();

  const loadData = useCallback(async () => {
    if (!user) {
      setIsLoading(false);
      return;
    }
    setIsLoading(true);
    try {
      const [fetchedProjects, fetchedContacts, fetchedWorkers, fetchedEvents] = await Promise.all([
        getProjects(user.uid),
        getContacts(user.uid),
        getWorkers(user.uid).catch(() => []),
        getTasksForUser(user.uid).catch(() => []),
      ]);

      const fetchedFolders = await getContactFolders(user.uid).catch(() => []);
      const fetchedCompanies = await getCompanies(user.uid).catch(() => []);
      const fetchedIndustries = await getIndustries(user.uid).catch(() => []);

      setProjects(fetchedProjects);
      setContacts(fetchedContacts);
      setWorkers(fetchedWorkers);
      setEvents(fetchedEvents);
      setContactFolders(fetchedFolders);
      setCompanies(fetchedCompanies);
      setCustomIndustries(fetchedIndustries);
    } catch (error: any) {
      toast({ variant: 'destructive', title: 'Failed to load data', description: error.message });
    } finally {
      setIsLoading(false);
    }
  }, [user, toast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // The Co-Pilot just saved a project (or an event): reload so this list is not stale until the page is refreshed.
  useEffect(() => subscribeToCopilotWorkflowEvent('copilot:data_changed', ({ areas }) => {
    if (areas.includes('projects') || areas.includes('calendar')) void loadData();
  }), [loadData]);

  const handleToggleSelect = (projectId: string) => {
    setSelectedProjectIds(prev =>
      prev.includes(projectId)
        ? prev.filter(id => id !== projectId)
        : [...prev, projectId]
    );
  };

  const handleDeleteSelected = () => {
    if (selectedProjectIds.length > 0) {
      setIsBulkDeleteAlertOpen(true);
    }
  };

  const handleConfirmBulkDelete = async () => {
    if (!user || selectedProjectIds.length === 0) return;
    try {
      await deleteProjects(selectedProjectIds);
      toast({ title: `${selectedProjectIds.length} project(s) deleted.` });
      setSelectedProjectIds([]);
      loadData();
    } catch (error: any) {
      toast({ variant: 'destructive', title: 'Bulk delete failed', description: error.message });
    } finally {
      setIsBulkDeleteAlertOpen(false);
    }
  };

  const handleDelete = (project: Project) => {
    setProjectToDelete(project);
  };

  const handleConfirmDelete = async () => {
    if (!projectToDelete || !user) return;
    try {
      const tasksToDelete = await getTasksForProject(user.uid, projectToDelete.id);
      await deleteProject(projectToDelete.id, tasksToDelete.map(t => t.id));
      setProjects(prev => prev.filter(p => p.id !== projectToDelete.id));
      toast({ title: 'Project Deleted' });
    } catch (error: any) {
      toast({ variant: 'destructive', title: 'Failed to delete project', description: error.message });
    } finally {
      setProjectToDelete(null);
    }
  };

  const handleContactSave = (savedContact: Contact, isEditing: boolean) => {
    if (isEditing) {
      setContacts(prev => prev.map(c => c.id === savedContact.id ? savedContact : c));
    } else {
      setContacts(prev => [savedContact, ...prev]);
    }
    setIsContactFormOpen(false);
  };

  const handleMergeConfirm = async (sourceContactId: string, masterContactId: string) => {
    try {
      const result = await mergeContacts(sourceContactId, masterContactId);
      setContacts(prev => prev.filter(c => c.id !== sourceContactId));
      // Projects now point at the master; reload so the register reflects that.
      loadData();
      toast({
        title: 'Merge Successful',
        description: `The duplicate was removed. Moved to the master contact: ${summarizeReassignments(result.reassigned)}.`,
      });
    } catch (error: any) {
      toast({ variant: 'destructive', title: 'Merge Failed', description: error.message });
    } finally {
      setIsMergeDialogOpen(false);
      setContactToMerge(null);
    }
  };

  const handleCreateTemplate = async (project: Project) => {
    if (!user) return;
    try {
      const templateData = {
        name: `${project.name} Template`,
        description: project.description || `Template based on project: ${project.name}`,
        steps: project.steps || [],
        tasks: [],
        userId: user.uid,
      };
      await addProjectTemplate(templateData);
      toast({
        title: 'Template Created',
        description: `A new template based on "${project.name}" has been saved.`,
      });
    } catch (error: any) {
      toast({ variant: 'destructive', title: 'Failed to create template', description: error.message });
    }
  };


  const contactNameById = useMemo(() => new Map(contacts.map((c) => [c.id, c.name])), [contacts]);

  // Projects -> worker display names, derived from Activity Manager events
  // (each event carries projectId + workerId). Multiple workers per project
  // are listed alphabetically; the first name is the sort key.
  const workerNamesByProject = useMemo(() => {
    const nameById = new Map<string, string>();
    workers.forEach((w) => nameById.set(w.id, w.name));
    if (user) nameById.set(user.uid, user.displayName || 'You');
    const byProject = new Map<string, string[]>();
    for (const ev of events) {
      if (!ev.projectId) continue;
      const name = (ev.workerId ? nameById.get(ev.workerId) : undefined) || '';
      if (!name) continue;
      const list = byProject.get(ev.projectId) ?? [];
      if (!list.includes(name)) list.push(name);
      byProject.set(ev.projectId, list);
    }
    byProject.forEach((list) => list.sort((a, b) => a.localeCompare(b)));
    return byProject;
  }, [workers, events, user]);

  const sortedProjects = useMemo(
    () =>
      sortConfig
        ? sortProjectList(projects, sortConfig.key, sortConfig.direction, { contactNameById, workerNamesByProject })
        : projects,
    [projects, sortConfig, contactNameById, workerNamesByProject],
  );

  const statusCounts = useMemo(() => {
    const counts: Record<'all' | ProjectStatus, number> = {
      all: projects.length,
      active: 0,
      planning: 0,
      'on-hold': 0,
      completed: 0,
    };
    for (const p of projects) {
      const s: ProjectStatus = p.status || 'planning';
      counts[s] = (counts[s] || 0) + 1;
    }
    return counts;
  }, [projects]);

  const visibleProjects = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return sortedProjects.filter((p) => {
      const statusKey: ProjectStatus = p.status || 'planning';
      if (statusFilter !== 'all' && statusKey !== statusFilter) return false;
      if (!q) return true;
      const contact = contacts.find((c) => c.id === p.contactId);
      const contactLabel = (contact?.businessName?.trim() || contact?.name || '').toLowerCase();
      const workersLabel = (workerNamesByProject.get(p.id) || []).join(' ').toLowerCase();
      return (
        p.name.toLowerCase().includes(q) ||
        contactLabel.includes(q) ||
        workersLabel.includes(q) ||
        statusDisplayMap[statusKey].toLowerCase().includes(q)
      );
    });
  }, [sortedProjects, statusFilter, searchQuery, contacts, workerNamesByProject]);

  const requestSort = (key: ProjectListSortKey) => {
    setSortConfig((prev) =>
      prev?.key === key
        ? { key, direction: prev.direction === 'asc' ? 'desc' : 'asc' }
        : { key, direction: 'asc' },
    );
  };
  const sortIcon = (key: ProjectListSortKey) =>
    sortConfig?.key !== key ? (
      <ArrowUpDown className="h-3.5 w-3.5 opacity-50" />
    ) : sortConfig.direction === 'asc' ? (
      <ArrowUp className="h-3.5 w-3.5" />
    ) : (
      <ArrowDown className="h-3.5 w-3.5" />
    );

  if (isLoading) {
    return (
      <div className="flex h-full w-full items-center justify-center p-4">
        <LoaderCircle className="h-10 w-10 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <>
      <div className="mx-auto w-full max-w-[1320px] space-y-5 px-4 py-5 sm:px-6 lg:px-8">
        {/* Clean workspace header aligned with Julie's Project Detail Workspace */}
        <header className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3.5 min-w-0">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
              <OgeemoIcon name="projects" className="h-8 w-8" />
            </div>
            <div className="min-w-0">
              <h1 className="text-2xl sm:text-[28px] font-bold tracking-tight text-slate-900 dark:text-slate-100 leading-tight">
                Project List
              </h1>
              <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
                Select any project to open its full workspace, tasks, schedule, time records, and notes &amp; documents.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <Button asChild className="h-10 rounded-xl px-4 text-sm font-medium whitespace-nowrap">
              <Link href="/projects/create">
                <Plus className="mr-1.5 h-4 w-4" /> Create New Project
              </Link>
            </Button>
            <Button asChild variant="ghost" size="icon" className="h-10 w-10 rounded-xl">
              <Link href="/action-manager" aria-label="Close">
                <X className="h-5 w-5" />
              </Link>
            </Button>
          </div>
        </header>

        {/* Preserved view switcher (Project List / Project Board / Idea Board / Help) */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <ProjectManagementHeader />
        </div>

        {/* Status overview & quick filter strip */}
        <section
          aria-label="Project status summary"
          className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-slate-200/70 dark:bg-slate-800 sm:grid-cols-5"
        >
          {(
            [
              { key: 'all', label: 'All Projects', count: statusCounts.all, accent: 'text-slate-900 dark:text-slate-100' },
              { key: 'active', label: 'Active', count: statusCounts.active, accent: 'text-primary' },
              { key: 'planning', label: 'Planning', count: statusCounts.planning, accent: 'text-sky-700 dark:text-sky-300' },
              { key: 'on-hold', label: 'On Hold', count: statusCounts['on-hold'], accent: 'text-amber-700 dark:text-amber-300' },
              { key: 'completed', label: 'Completed', count: statusCounts.completed, accent: 'text-slate-600 dark:text-slate-300' },
            ] as const
          ).map((stat) => {
            const isSelected = statusFilter === stat.key;
            return (
              <button
                key={stat.key}
                type="button"
                onClick={() => setStatusFilter(stat.key)}
                className={cn(
                  'flex flex-col items-start gap-1 bg-white dark:bg-slate-900 px-4 py-3 text-left transition-colors hover:bg-slate-50/90 dark:hover:bg-slate-800/70',
                  isSelected && 'bg-emerald-50/50 dark:bg-emerald-950/25 ring-1 ring-inset ring-primary/30',
                )}
              >
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  {stat.label}
                </span>
                <span className={cn('text-lg font-semibold tabular-nums', stat.accent)}>
                  {stat.count}
                </span>
              </button>
            );
          })}
        </section>

        {/* Master Project Register card */}
        <Card className="overflow-hidden rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          <CardHeader className="flex flex-col gap-3 border-b border-slate-100 dark:border-slate-800/80 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2.5">
              <CardTitle className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Master Project Register
              </CardTitle>
              <span className="rounded-md bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-xs font-medium text-slate-600 dark:text-slate-300 tabular-nums">
                {visibleProjects.length}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative w-full sm:w-64">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <Input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search projects or clients..."
                  className="h-9 rounded-lg border-slate-200/90 dark:border-slate-700 pl-9 text-sm"
                />
              </div>
              {selectedProjectIds.length > 0 && (
                <Button variant="destructive" size="sm" onClick={handleDeleteSelected} className="h-9 rounded-lg whitespace-nowrap">
                  <Trash2 className="mr-1.5 h-4 w-4" /> Delete Selected ({selectedProjectIds.length})
                </Button>
              )}
            </div>
          </CardHeader>

          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="bg-[#f4f7f5] dark:bg-slate-800/60 hover:bg-[#f4f7f5] dark:hover:bg-slate-800/60 border-b border-slate-200/80 dark:border-slate-800">
                    <TableHead className="w-11 text-center pl-4">
                      <Checkbox
                        onCheckedChange={() => {
                          if (selectedProjectIds.length === visibleProjects.length && visibleProjects.length > 0) {
                            setSelectedProjectIds([]);
                          } else {
                            setSelectedProjectIds(visibleProjects.map(p => p.id));
                          }
                        }}
                        checked={visibleProjects.length > 0 && selectedProjectIds.length === visibleProjects.length}
                        aria-label="Select all projects"
                      />
                    </TableHead>
                    <TableHead>
                      <Button variant="ghost" size="sm" className="h-8 px-2 text-xs font-semibold text-slate-600 dark:text-slate-300" onClick={() => requestSort('name')}>
                        Project Name {sortIcon('name')}
                      </Button>
                    </TableHead>
                    <TableHead className="hidden md:table-cell">
                      <Button variant="ghost" size="sm" className="h-8 px-2 text-xs font-semibold text-slate-600 dark:text-slate-300" onClick={() => requestSort('contact')}>
                        Client / Contact {sortIcon('contact')}
                      </Button>
                    </TableHead>
                    <TableHead>
                      <Button variant="ghost" size="sm" className="h-8 px-2 text-xs font-semibold text-slate-600 dark:text-slate-300" onClick={() => requestSort('status')}>
                        Status {sortIcon('status')}
                      </Button>
                    </TableHead>
                    <TableHead className="hidden xl:table-cell">
                      <Button variant="ghost" size="sm" className="h-8 px-2 text-xs font-semibold text-slate-600 dark:text-slate-300" onClick={() => requestSort('worker')}>
                        Employee {sortIcon('worker')}
                      </Button>
                    </TableHead>
                    <TableHead className="text-right pr-4 text-xs font-semibold text-slate-600 dark:text-slate-300">
                      Workspace &amp; Actions
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {visibleProjects.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={6} className="text-center py-12 text-muted-foreground">
                        {projects.length === 0 ? (
                          <span>No projects found. Use <strong>Create New Project</strong> above to start your first project.</span>
                        ) : (
                          <div className="space-y-2">
                            <p>No projects match your current filter.</p>
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => {
                                setSearchQuery('');
                                setStatusFilter('all');
                              }}
                            >
                              Clear filters
                            </Button>
                          </div>
                        )}
                      </TableCell>
                    </TableRow>
                  ) : (
                    visibleProjects.map(p => {
                      const contact = contacts.find(c => c.id === p.contactId);
                      const contactLabel = contact?.businessName?.trim() || contact?.name || 'Unassigned';
                      const statusKey: ProjectStatus = p.status || 'planning';
                      const employeeNames = (workerNamesByProject.get(p.id) || []).join(', ');
                      return (
                        <TableRow
                          key={p.id}
                          onClick={() => router.push(`/projects/${p.id}`)}
                          className="group cursor-pointer border-b border-slate-100 dark:border-slate-800/80 transition-colors hover:bg-emerald-50/40 dark:hover:bg-emerald-950/20"
                        >
                          <TableCell className="text-center pl-4" onClick={(e) => e.stopPropagation()}>
                            <Checkbox
                              onCheckedChange={() => handleToggleSelect(p.id)}
                              checked={selectedProjectIds.includes(p.id)}
                              aria-label={`Select project ${p.name}`}
                            />
                          </TableCell>
                          <TableCell className="py-3.5">
                            <Link
                              href={`/projects/${p.id}`}
                              onClick={(e) => e.stopPropagation()}
                              className="block font-semibold text-slate-900 dark:text-slate-100 transition-colors group-hover:text-primary"
                            >
                              {p.name}
                            </Link>
                            <span className="mt-0.5 block text-xs text-slate-500 dark:text-slate-400 md:hidden">
                              {contactLabel}
                            </span>
                          </TableCell>
                          <TableCell className="hidden md:table-cell text-sm text-slate-600 dark:text-slate-300">
                            {contactLabel}
                          </TableCell>
                          <TableCell>
                            <Badge variant="outline" className={cn('font-medium rounded-full px-2.5 py-0.5 text-xs', statusPillClassMap[statusKey])}>
                              {statusDisplayMap[statusKey]}
                            </Badge>
                          </TableCell>
                          <TableCell className="hidden xl:table-cell text-slate-500 dark:text-slate-400 text-sm">
                            {employeeNames || '—'}
                          </TableCell>
                          <TableCell className="text-right pr-4" onClick={(e) => e.stopPropagation()}>
                            <div className="inline-flex items-center justify-end gap-1">
                              <Button
                                asChild
                                variant="outline"
                                size="sm"
                                className="h-8 rounded-lg border-slate-200/90 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-xs font-medium text-primary hover:bg-emerald-50 dark:hover:bg-emerald-950/40 whitespace-nowrap"
                              >
                                <Link href={`/projects/${p.id}?tab=notes-documents`}>
                                  <FileText className="mr-1.5 h-3.5 w-3.5" />
                                  Notes &amp; Docs
                                </Link>
                              </Button>
                              <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                  <Button variant="ghost" size="icon" className="h-8 w-8 rounded-lg">
                                    <MoreVertical className="h-4 w-4" />
                                  </Button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end">
                                  <DropdownMenuItem asChild>
                                    <Link href={`/projects/${p.id}`}>
                                      <ListChecks className="mr-2 h-4 w-4" /> Open Project Workspace
                                    </Link>
                                  </DropdownMenuItem>
                                  <DropdownMenuItem asChild>
                                    <Link href={`/projects/${p.id}?tab=notes-documents`}>
                                      <FileText className="mr-2 h-4 w-4" /> Notes &amp; Documents
                                    </Link>
                                  </DropdownMenuItem>
                                  <DropdownMenuSeparator />
                                  <DropdownMenuItem asChild>
                                    <Link href={`/projects/${p.id}/tasks`}>
                                      <ListChecks className="mr-2 h-4 w-4" /> Go to Project Board
                                    </Link>
                                  </DropdownMenuItem>
                                  <DropdownMenuItem asChild>
                                    <Link href={`/project-plan?projectId=${p.id}`}>
                                      <Route className="mr-2 h-4 w-4" /> Open Project Planner
                                    </Link>
                                  </DropdownMenuItem>
                                  <DropdownMenuItem asChild>
                                    <Link href={`/projects/${p.id}/edit`}>
                                      <Pencil className="mr-2 h-4 w-4" /> Edit Project Details
                                    </Link>
                                  </DropdownMenuItem>
                                  <DropdownMenuItem onSelect={() => handleCreateTemplate(p)}>
                                    <FilePlus2 className="mr-2 h-4 w-4" /> Save as Template
                                  </DropdownMenuItem>
                                  <DropdownMenuSeparator />
                                  <DropdownMenuItem onClick={() => handleDelete(p)} className="text-destructive">
                                    <Trash2 className="mr-2 h-4 w-4" />Delete Project
                                  </DropdownMenuItem>
                                </DropdownMenuContent>
                              </DropdownMenu>
                              <Link
                                href={`/projects/${p.id}`}
                                aria-label={`Open ${p.name}`}
                                className="flex h-8 w-8 items-center justify-center rounded-lg text-primary/80 transition-transform duration-150 group-hover:translate-x-0.5 hover:bg-emerald-50 dark:hover:bg-emerald-950/40"
                              >
                                <ChevronRight className="h-4 w-4" />
                              </Link>
                            </div>
                          </TableCell>
                        </TableRow>
                      );
                    })
                  )}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      </div>

      <AlertDialog open={!!projectToDelete} onOpenChange={() => setProjectToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Are you absolutely sure?</AlertDialogTitle>
            <AlertDialogDescription>This will permanently delete the project "{projectToDelete?.name}" and all of its associated tasks and logs. This action cannot be undone.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleConfirmDelete} className="bg-destructive hover:bg-destructive/90">Confirm Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={isBulkDeleteAlertOpen} onOpenChange={setIsBulkDeleteAlertOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Confirm Bulk Deletion</AlertDialogTitle>
            <AlertDialogDescription>
              You are about to delete {selectedProjectIds.length} projects. All associated task boards and timelines will be destroyed. This is a permanent action.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleConfirmBulkDelete} className="bg-destructive hover:bg-destructive/90">
              Delete All Selected
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <ContactFormDialog
        isOpen={isContactFormOpen}
        onOpenChange={setIsContactFormOpen}
        contactToEdit={null}
        folders={contactFolders}
        onFoldersChange={setContactFolders}
        onSave={handleContactSave}
        companies={companies}
        onCompaniesChange={setCompanies}
        customIndustries={customIndustries}
        onCustomIndustriesChange={setCustomIndustries}
      />
      {contactToMerge && (
        <MergeContactsDialog
          isOpen={isMergeDialogOpen}
          onOpenChange={setIsMergeDialogOpen}
          sourceContact={contactToMerge}
          allContacts={contacts}
          onMergeConfirm={handleMergeConfirm}
        />
      )}
    </>
  );
}
