'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { format, isBefore, startOfDay } from 'date-fns';
import {
  CheckSquare,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  FilePlus2,
  FileText,
  ListChecks,
  MoreHorizontal,
  Pencil,
  Plus,
  Route,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { OgeemoIcon, OgeemoInfoIcon } from '@/components/icons/ogeemo-icons';
import { getProjectPath } from '@/lib/project-url';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Checkbox } from '@/components/ui/checkbox';
import { useAuth } from '@/context/auth-context';
import { subscribeToCopilotWorkflowEvent } from '@/lib/copilot-workflow-events';
import { useToast } from '@/hooks/use-toast';
import {
  getProjects,
  deleteProject,
  getTasksForProject,
  type Project,
  deleteProjects,
  addProjectTemplate,
  getTasksForUser,
} from '@/services/project-service';
import { getContacts, type Contact, mergeContacts } from '@/services/contact-service';
import { getWorkers, type Worker } from '@/services/payroll-service';
import { summarizeReassignments } from '@/lib/contact-merge';
import { cn } from '@/lib/utils';
import ContactFormDialog from '../contacts/contact-form-dialog';
import { getFolders as getContactFolders, type FolderData } from '@/services/contact-folder-service';
import { getCompanies, type Company } from '@/core/accounting-service';
import { getIndustries, type Industry } from '@/services/industry-service';
import { type Event as TaskEvent, type ProjectStatus } from '@/types/calendar-types';
import MergeContactsDialog from '../contacts/MergeContactsDialog';

type StatusFilterOption = 'open' | 'all' | ProjectStatus;
type SortKey = 'name' | 'lead' | 'status' | 'progress' | 'targetDate';

const STATUS_LABEL: Record<ProjectStatus, string> = {
  planning: 'Planning',
  active: 'Active',
  'on-hold': 'On hold',
  completed: 'Completed',
};

const STATUS_BADGE_CLASS: Record<ProjectStatus, string> = {
  active: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300',
  'on-hold': 'bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300',
  planning: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
  completed: 'bg-slate-100 text-slate-500 dark:bg-slate-800/70 dark:text-slate-400',
};

const STATUS_ORDER: Record<ProjectStatus, number> = {
  active: 0,
  planning: 1,
  'on-hold': 2,
  completed: 3,
};

function formatShortLeadName(fullName?: string | null): string {
  if (!fullName?.trim()) return 'Unassigned';
  const parts = fullName.trim().split(/\s+/);
  if (parts.length >= 2) {
    return `${parts[0][0].toUpperCase()}. ${parts[parts.length - 1]}`;
  }
  return parts[0];
}

function getContactDisplayName(contact?: Contact | null): string {
  if (!contact) return '';
  return contact.businessName?.trim() || contact.name?.trim() || '';
}

function parseProjectDate(value?: Date | string | null): Date | null {
  if (!value) return null;
  const d = value instanceof Date ? value : new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function ProjectListView() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [workers, setWorkers] = useState<Worker[]>([]);
  const [events, setEvents] = useState<TaskEvent[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  // Filters & sorting (defaults match Julie's mockup: Open projects, sorted by Target date)
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilterOption>('open');
  const [customerFilter, setCustomerFilter] = useState<string>('all');
  const [leadFilter, setLeadFilter] = useState<string>('all');
  const [sortConfig, setSortConfig] = useState<{ key: SortKey; direction: 'asc' | 'desc' }>({
    key: 'targetDate',
    direction: 'asc',
  });

  // Bulk selection mode (hidden by default to keep table uncluttered, toggleable via Select)
  const [isSelectMode, setIsSelectMode] = useState(false);
  const [selectedProjectIds, setSelectedProjectIds] = useState<string[]>([]);
  const [projectToDelete, setProjectToDelete] = useState<Project | null>(null);
  const [isBulkDeleteAlertOpen, setIsBulkDeleteAlertOpen] = useState(false);

  // Supporting dialogs preserved from previous implementation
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

      const [fetchedFolders, fetchedCompanies, fetchedIndustries] = await Promise.all([
        getContactFolders(user.uid).catch(() => []),
        getCompanies(user.uid).catch(() => []),
        getIndustries(user.uid).catch(() => []),
      ]);

      setProjects(fetchedProjects);
      setContacts(fetchedContacts);
      setWorkers(fetchedWorkers);
      setEvents(fetchedEvents);
      setContactFolders(fetchedFolders);
      setCompanies(fetchedCompanies);
      setCustomIndustries(fetchedIndustries);
    } catch (error: any) {
      toast({ variant: 'destructive', title: 'Failed to load projects', description: error.message });
    } finally {
      setIsLoading(false);
    }
  }, [user, toast]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(
    () =>
      subscribeToCopilotWorkflowEvent('copilot:data_changed', ({ areas }) => {
        if (areas.includes('projects') || areas.includes('calendar')) void loadData();
      }),
    [loadData],
  );

  // Lookups
  const contactById = useMemo(() => new Map(contacts.map((c) => [c.id, c])), [contacts]);

  const workerNameById = useMemo(() => {
    const map = new Map<string, string>();
    workers.forEach((w) => {
      if (w.id && w.name) map.set(w.id, w.name);
    });
    if (user?.uid && !map.has(user.uid)) {
      map.set(user.uid, user.displayName || 'You');
    }
    return map;
  }, [workers, user]);

  // Task progress per project (real tasks only — excluding rituals and file notes)
  const taskProgressByProject = useMemo(() => {
    const stats = new Map<string, { completed: number; total: number; fallbackWorkerId: string | null }>();
    for (const ev of events) {
      if (!ev.projectId || ev.ritualType || ev.activityType === 'note') continue;
      const current = stats.get(ev.projectId) ?? { completed: 0, total: 0, fallbackWorkerId: null };
      current.total += 1;
      if (ev.status === 'done') current.completed += 1;
      if (!current.fallbackWorkerId && ev.workerId) current.fallbackWorkerId = ev.workerId;
      stats.set(ev.projectId, current);
    }
    return stats;
  }, [events]);

  // Resolved row models
  const enrichedProjects = useMemo(() => {
    const todayStart = startOfDay(new Date());
    return projects.map((project) => {
      const contactId = project.contactId || project.clientId || null;
      const contact = contactId ? contactById.get(contactId) ?? null : null;
      const customerName = getContactDisplayName(contact);

      const progress = taskProgressByProject.get(project.id) ?? {
        completed: 0,
        total: 0,
        fallbackWorkerId: null,
      };

      const leadId = project.projectManagerId || progress.fallbackWorkerId || null;
      const fullLeadName = leadId ? workerNameById.get(leadId) || '' : '';
      const shortLeadName = fullLeadName ? formatShortLeadName(fullLeadName) : 'Unassigned';

      const statusKey: ProjectStatus = project.status || 'planning';
      const targetDate = parseProjectDate(project.endDate);
      const isOverdue = Boolean(
        targetDate && statusKey !== 'completed' && isBefore(startOfDay(targetDate), todayStart),
      );

      const completionRatio = progress.total > 0 ? progress.completed / progress.total : -1;

      return {
        project,
        contactId,
        customerName,
        leadId,
        fullLeadName,
        shortLeadName,
        statusKey,
        completedTasks: progress.completed,
        totalTasks: progress.total,
        completionRatio,
        targetDate,
        isOverdue,
      };
    });
  }, [projects, contactById, taskProgressByProject, workerNameById]);

  // Filter dropdown options
  const customerOptions = useMemo(() => {
    const map = new Map<string, string>();
    let hasUnassigned = false;
    for (const row of enrichedProjects) {
      if (row.contactId && row.customerName) {
        map.set(row.contactId, row.customerName);
      } else {
        hasUnassigned = true;
      }
    }
    const sorted = Array.from(map.entries())
      .map(([id, name]) => ({ id, name }))
      .sort((a, b) => a.name.localeCompare(b.name));
    return { items: sorted, hasUnassigned };
  }, [enrichedProjects]);

  const leadOptions = useMemo(() => {
    const map = new Map<string, string>();
    let hasUnassigned = false;
    for (const row of enrichedProjects) {
      if (row.leadId && row.fullLeadName) {
        map.set(row.leadId, row.shortLeadName);
      } else {
        hasUnassigned = true;
      }
    }
    const sorted = Array.from(map.entries())
      .map(([id, label]) => ({ id, label }))
      .sort((a, b) => a.label.localeCompare(b.label));
    return { items: sorted, hasUnassigned };
  }, [enrichedProjects]);

  // Filtered + sorted list
  const visibleRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = enrichedProjects.filter((row) => {
      if (statusFilter === 'open' && row.statusKey === 'completed') return false;
      if (statusFilter !== 'open' && statusFilter !== 'all' && row.statusKey !== statusFilter) {
        return false;
      }
      if (customerFilter === 'unassigned') {
        if (row.contactId) return false;
      } else if (customerFilter !== 'all' && row.contactId !== customerFilter) {
        return false;
      }
      if (leadFilter === 'unassigned') {
        if (row.leadId) return false;
      } else if (leadFilter !== 'all' && row.leadId !== leadFilter) {
        return false;
      }
      if (!q) return true;
      return (
        row.project.name.toLowerCase().includes(q) ||
        row.customerName.toLowerCase().includes(q) ||
        row.fullLeadName.toLowerCase().includes(q) ||
        row.shortLeadName.toLowerCase().includes(q) ||
        (row.project.location || '').toLowerCase().includes(q)
      );
    });

    const dir = sortConfig.direction === 'asc' ? 1 : -1;
    return [...filtered].sort((a, b) => {
      switch (sortConfig.key) {
        case 'name':
          return a.project.name.localeCompare(b.project.name) * dir;
        case 'lead': {
          const aEmpty = !a.leadId;
          const bEmpty = !b.leadId;
          if (aEmpty && !bEmpty) return 1;
          if (!aEmpty && bEmpty) return -1;
          return a.shortLeadName.localeCompare(b.shortLeadName) * dir || a.project.name.localeCompare(b.project.name);
        }
        case 'status':
          return (STATUS_ORDER[a.statusKey] - STATUS_ORDER[b.statusKey]) * dir || a.project.name.localeCompare(b.project.name);
        case 'progress': {
          if (a.totalTasks === 0 && b.totalTasks > 0) return 1;
          if (a.totalTasks > 0 && b.totalTasks === 0) return -1;
          return (a.completionRatio - b.completionRatio) * dir || a.project.name.localeCompare(b.project.name);
        }
        case 'targetDate':
        default: {
          if (!a.targetDate && b.targetDate) return 1;
          if (a.targetDate && !b.targetDate) return -1;
          if (!a.targetDate && !b.targetDate) return a.project.name.localeCompare(b.project.name);
          return ((a.targetDate!.getTime() - b.targetDate!.getTime()) * dir) || a.project.name.localeCompare(b.project.name);
        }
      }
    });
  }, [enrichedProjects, searchQuery, statusFilter, customerFilter, leadFilter, sortConfig]);

  const hasActiveFilters =
    searchQuery.trim() !== '' ||
    statusFilter !== 'open' ||
    customerFilter !== 'all' ||
    leadFilter !== 'all';

  const requestSort = (key: SortKey) => {
    setSortConfig((prev) =>
      prev.key === key
        ? { key, direction: prev.direction === 'asc' ? 'desc' : 'asc' }
        : { key, direction: 'asc' },
    );
  };

  const renderSortChevron = (key: SortKey) => {
    if (sortConfig.key !== key) return null;
    return sortConfig.direction === 'asc' ? (
      <ChevronDown className="ml-1 inline h-3.5 w-3.5 text-slate-500" />
    ) : (
      <ChevronUp className="ml-1 inline h-3.5 w-3.5 text-slate-500" />
    );
  };

  // Handlers
  const handleToggleSelectMode = () => {
    if (isSelectMode) {
      setIsSelectMode(false);
      setSelectedProjectIds([]);
    } else {
      setIsSelectMode(true);
    }
  };

  const handleToggleSelect = (projectId: string) => {
    setSelectedProjectIds((prev) =>
      prev.includes(projectId) ? prev.filter((id) => id !== projectId) : [...prev, projectId],
    );
  };

  const handleConfirmBulkDelete = async () => {
    if (!user || selectedProjectIds.length === 0) return;
    try {
      await deleteProjects(selectedProjectIds);
      toast({ title: `${selectedProjectIds.length} project(s) deleted.` });
      setSelectedProjectIds([]);
      setIsSelectMode(false);
      void loadData();
    } catch (error: any) {
      toast({ variant: 'destructive', title: 'Bulk delete failed', description: error.message });
    } finally {
      setIsBulkDeleteAlertOpen(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!projectToDelete || !user) return;
    try {
      const tasksToDelete = await getTasksForProject(user.uid, projectToDelete.id);
      await deleteProject(
        projectToDelete.id,
        tasksToDelete.map((t) => t.id),
      );
      setProjects((prev) => prev.filter((p) => p.id !== projectToDelete.id));
      setSelectedProjectIds((prev) => prev.filter((id) => id !== projectToDelete.id));
      toast({ title: 'Project deleted' });
    } catch (error: any) {
      toast({ variant: 'destructive', title: 'Failed to delete project', description: error.message });
    } finally {
      setProjectToDelete(null);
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
        title: 'Template saved',
        description: `Saved "${project.name} Template" for reuse when creating new projects.`,
      });
    } catch (error: any) {
      toast({ variant: 'destructive', title: 'Failed to save template', description: error.message });
    }
  };

  const handleContactSave = (savedContact: Contact, isEditing: boolean) => {
    if (isEditing) {
      setContacts((prev) => prev.map((c) => (c.id === savedContact.id ? savedContact : c)));
    } else {
      setContacts((prev) => [savedContact, ...prev]);
    }
    setIsContactFormOpen(false);
  };

  const handleMergeConfirm = async (sourceContactId: string, masterContactId: string) => {
    try {
      const result = await mergeContacts(sourceContactId, masterContactId);
      setContacts((prev) => prev.filter((c) => c.id !== sourceContactId));
      void loadData();
      toast({
        title: 'Merge successful',
        description: `Moved to master contact: ${summarizeReassignments(result.reassigned)}.`,
      });
    } catch (error: any) {
      toast({ variant: 'destructive', title: 'Merge failed', description: error.message });
    } finally {
      setIsMergeDialogOpen(false);
      setContactToMerge(null);
    }
  };

  if (isLoading) {
    return (
      <div className="mx-auto w-full max-w-[1280px] space-y-5 px-4 py-6 sm:px-6 lg:px-8 animate-pulse">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3.5">
            <div className="h-12 w-12 rounded-xl bg-slate-200/80 dark:bg-slate-800" />
            <div className="h-8 w-36 rounded bg-slate-200/80 dark:bg-slate-800" />
          </div>
          <div className="h-10 w-36 rounded-xl bg-slate-200/80 dark:bg-slate-800" />
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
          <div className="h-10 rounded-xl bg-slate-200/70 dark:bg-slate-800 sm:col-span-2" />
          <div className="h-10 rounded-xl bg-slate-200/70 dark:bg-slate-800" />
          <div className="h-10 rounded-xl bg-slate-200/70 dark:bg-slate-800" />
        </div>
        <div className="h-96 rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900" />
      </div>
    );
  }

  return (
    <>
      <div className="mx-auto w-full max-w-[1280px] space-y-5 px-4 py-6 sm:px-6 lg:px-8">
        {/* Clean Header matching Julie's Projects landing page */}
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
              <OgeemoIcon name="projects" className="h-8 w-8" framed={false} />
            </div>
            <h1 className="text-2xl sm:text-[28px] font-bold tracking-tight text-slate-900 dark:text-slate-100">
              Projects
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {/* Compact view switcher preserving Project Board, Idea Board, and Help */}
            <nav
              aria-label="Project views"
              className="inline-flex items-center rounded-xl border border-slate-200/85 dark:border-slate-800 bg-slate-100/70 dark:bg-slate-900 p-1"
            >
              <span className="rounded-lg bg-white dark:bg-slate-800 px-3 py-1 text-xs font-semibold text-slate-900 dark:text-slate-100 shadow-[0_1px_2px_rgba(15,23,42,0.06)] whitespace-nowrap">
                List
              </span>
              <Link
                href="/project-status"
                className="rounded-lg px-3 py-1 text-xs font-medium text-slate-600 dark:text-slate-400 transition-colors hover:text-slate-900 dark:hover:text-slate-100 whitespace-nowrap"
              >
                Board
              </Link>
              <Link
                href="/idea-board"
                className="rounded-lg px-3 py-1 text-xs font-medium text-slate-600 dark:text-slate-400 transition-colors hover:text-slate-900 dark:hover:text-slate-100 whitespace-nowrap"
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

        {/* Single-Row Filter Toolbar matching Julie's mockup */}
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-primary/75" />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search projects or customers..."
              className="h-10 rounded-xl border-slate-200/90 dark:border-slate-700 bg-white dark:bg-slate-900 pl-9 pr-8 text-sm"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <Select
            value={statusFilter}
            onValueChange={(v) => setStatusFilter(v as StatusFilterOption)}
          >
            <SelectTrigger className="h-10 w-[160px] rounded-xl border-slate-200/90 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="open">Open projects</SelectItem>
              <SelectItem value="all">All projects</SelectItem>
              <SelectItem value="active">Active</SelectItem>
              <SelectItem value="planning">Planning</SelectItem>
              <SelectItem value="on-hold">On hold</SelectItem>
              <SelectItem value="completed">Completed</SelectItem>
            </SelectContent>
          </Select>

          <Select value={customerFilter} onValueChange={setCustomerFilter}>
            <SelectTrigger className="h-10 w-[170px] rounded-xl border-slate-200/90 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm">
              <SelectValue placeholder="All customers" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All customers</SelectItem>
              {customerOptions.items.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.name}
                </SelectItem>
              ))}
              {customerOptions.hasUnassigned && (
                <SelectItem value="unassigned">No customer</SelectItem>
              )}
            </SelectContent>
          </Select>

          <Select value={leadFilter} onValueChange={setLeadFilter}>
            <SelectTrigger className="h-10 w-[175px] rounded-xl border-slate-200/90 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm">
              <SelectValue placeholder="All project leads" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All project leads</SelectItem>
              {leadOptions.items.map((l) => (
                <SelectItem key={l.id} value={l.id}>
                  {l.label}
                </SelectItem>
              ))}
              {leadOptions.hasUnassigned && (
                <SelectItem value="unassigned">Unassigned</SelectItem>
              )}
            </SelectContent>
          </Select>

          <Button
            type="button"
            variant={isSelectMode ? 'secondary' : 'outline'}
            onClick={handleToggleSelectMode}
            className="h-10 rounded-xl border-slate-200/90 dark:border-slate-700 px-3 text-sm font-medium whitespace-nowrap"
          >
            <CheckSquare className="mr-1.5 h-4 w-4" />
            {isSelectMode ? 'Done' : 'Select'}
          </Button>

          {isSelectMode && selectedProjectIds.length > 0 && (
            <Button
              type="button"
              variant="destructive"
              onClick={() => setIsBulkDeleteAlertOpen(true)}
              className="h-10 rounded-xl px-3.5 text-sm font-medium whitespace-nowrap"
            >
              <Trash2 className="mr-1.5 h-4 w-4" />
              Delete ({selectedProjectIds.length})
            </Button>
          )}
        </div>

        {/* Projects Table Card */}
        <section className="overflow-hidden rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="bg-[#f4f7f5] dark:bg-slate-800/60 hover:bg-[#f4f7f5] dark:hover:bg-slate-800/60 border-b border-slate-200/80 dark:border-slate-800">
                  {isSelectMode && (
                    <TableHead className="w-11 pl-4 text-center">
                      <Checkbox
                        onCheckedChange={() => {
                          if (
                            visibleRows.length > 0 &&
                            selectedProjectIds.length === visibleRows.length
                          ) {
                            setSelectedProjectIds([]);
                          } else {
                            setSelectedProjectIds(visibleRows.map((r) => r.project.id));
                          }
                        }}
                        checked={
                          visibleRows.length > 0 &&
                          selectedProjectIds.length === visibleRows.length
                        }
                        aria-label="Select all visible projects"
                      />
                    </TableHead>
                  )}

                  <TableHead className={cn('py-3.5', !isSelectMode && 'pl-5')}>
                    <button
                      type="button"
                      onClick={() => requestSort('name')}
                      className="inline-flex items-center text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-100 transition-colors"
                    >
                      Project / Customer
                      {renderSortChevron('name')}
                    </button>
                  </TableHead>

                  <TableHead className="hidden md:table-cell py-3.5">
                    <button
                      type="button"
                      onClick={() => requestSort('lead')}
                      className="inline-flex items-center text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-100 transition-colors"
                    >
                      Project lead
                      {renderSortChevron('lead')}
                    </button>
                  </TableHead>

                  <TableHead className="py-3.5">
                    <button
                      type="button"
                      onClick={() => requestSort('status')}
                      className="inline-flex items-center text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-100 transition-colors"
                    >
                      Status
                      {renderSortChevron('status')}
                    </button>
                  </TableHead>

                  <TableHead className="hidden lg:table-cell py-3.5">
                    <button
                      type="button"
                      onClick={() => requestSort('progress')}
                      className="inline-flex items-center text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-100 transition-colors"
                    >
                      Tasks completed
                      {renderSortChevron('progress')}
                    </button>
                  </TableHead>

                  <TableHead className="py-3.5">
                    <button
                      type="button"
                      onClick={() => requestSort('targetDate')}
                      className="inline-flex items-center text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-100 transition-colors whitespace-nowrap"
                    >
                      Target date
                      {renderSortChevron('targetDate')}
                    </button>
                  </TableHead>

                  <TableHead className="w-[76px] pr-4 text-right">
                    <span className="sr-only">Actions</span>
                  </TableHead>
                </TableRow>
              </TableHeader>

              <TableBody>
                {visibleRows.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={isSelectMode ? 7 : 6}
                      className="py-14 text-center"
                    >
                      {projects.length === 0 ? (
                        <div className="space-y-3">
                          <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
                            No projects yet
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            Create your first project to track tasks, timelines, notes, and documents in one workspace.
                          </p>
                          <Button asChild size="sm" className="rounded-lg">
                            <Link href="/projects/create">
                              <Plus className="mr-1.5 h-4 w-4" /> New project
                            </Link>
                          </Button>
                        </div>
                      ) : (
                        <div className="space-y-3">
                          <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
                            {statusFilter === 'open' && !hasActiveFilters
                              ? 'No open projects right now.'
                              : 'No projects match your current filters.'}
                          </p>
                          <div className="flex items-center justify-center gap-2">
                            {statusFilter === 'open' && (
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                className="rounded-lg"
                                onClick={() => setStatusFilter('all')}
                              >
                                Show all projects ({projects.length})
                              </Button>
                            )}
                            {hasActiveFilters && (
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                className="rounded-lg"
                                onClick={() => {
                                  setSearchQuery('');
                                  setStatusFilter('all');
                                  setCustomerFilter('all');
                                  setLeadFilter('all');
                                }}
                              >
                                Clear filters
                              </Button>
                            )}
                          </div>
                        </div>
                      )}
                    </TableCell>
                  </TableRow>
                ) : (
                  visibleRows.map((row) => {
                    const { project } = row;
                    const progressPercent =
                      row.totalTasks > 0
                        ? Math.round((row.completedTasks / row.totalTasks) * 100)
                        : 0;
                    const projectHref = getProjectPath(project);

                    return (
                      <TableRow
                        key={project.id}
                        onClick={() => {
                          if (isSelectMode) {
                            handleToggleSelect(project.id);
                          } else {
                            router.push(projectHref);
                          }
                        }}
                        className="group cursor-pointer border-b border-slate-100 dark:border-slate-800/80 last:border-b-0 transition-colors hover:bg-emerald-50/35 dark:hover:bg-emerald-950/20"
                      >
                        {isSelectMode && (
                          <TableCell
                            className="pl-4 text-center"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <Checkbox
                              checked={selectedProjectIds.includes(project.id)}
                              onCheckedChange={() => handleToggleSelect(project.id)}
                              aria-label={`Select project ${project.name}`}
                            />
                          </TableCell>
                        )}

                        {/* Project / Customer */}
                        <TableCell className={cn('py-4', !isSelectMode && 'pl-5')}>
                          <Link
                            href={projectHref}
                            onClick={(e) => {
                              if (isSelectMode) {
                                e.preventDefault();
                                handleToggleSelect(project.id);
                              } else {
                                e.stopPropagation();
                              }
                            }}
                            className="block text-[15px] font-semibold leading-snug text-slate-900 dark:text-slate-100 transition-colors group-hover:text-primary"
                          >
                            {project.name}
                          </Link>
                          <span className="mt-0.5 block text-xs text-slate-500 dark:text-slate-400">
                            {row.customerName || 'No customer'}
                          </span>
                        </TableCell>

                        {/* Project lead */}
                        <TableCell className="hidden md:table-cell py-4 text-sm">
                          <span
                            className={cn(
                              row.leadId
                                ? 'text-slate-700 dark:text-slate-200'
                                : 'text-slate-400 dark:text-slate-500',
                            )}
                          >
                            {row.shortLeadName}
                          </span>
                        </TableCell>

                        {/* Status */}
                        <TableCell className="py-4">
                          <span
                            className={cn(
                              'inline-flex items-center justify-center rounded-full px-3 py-1 text-xs font-medium whitespace-nowrap',
                              STATUS_BADGE_CLASS[row.statusKey],
                            )}
                          >
                            {STATUS_LABEL[row.statusKey]}
                          </span>
                        </TableCell>

                        {/* Tasks completed */}
                        <TableCell className="hidden lg:table-cell py-4">
                          {row.totalTasks > 0 ? (
                            <div className="w-36 space-y-1.5">
                              <div className="text-xs font-medium text-slate-600 dark:text-slate-300 tabular-nums">
                                {row.completedTasks} of {row.totalTasks}{' '}
                                {row.totalTasks === 1 ? 'task' : 'tasks'}
                              </div>
                              <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200/80 dark:bg-slate-800">
                                <div
                                  className="h-full rounded-full bg-primary transition-all duration-200"
                                  style={{ width: `${progressPercent}%` }}
                                />
                              </div>
                            </div>
                          ) : (
                            <span className="text-xs text-slate-400 dark:text-slate-500">
                              No tasks yet
                            </span>
                          )}
                        </TableCell>

                        {/* Target date */}
                        <TableCell className="py-4">
                          {row.targetDate ? (
                            <div>
                              <span className="block text-sm font-medium text-slate-700 dark:text-slate-200 tabular-nums whitespace-nowrap">
                                {format(row.targetDate, 'MMM d, yyyy')}
                              </span>
                              {row.isOverdue && (
                                <span className="mt-0.5 block text-xs font-semibold text-red-700 dark:text-red-400">
                                  Overdue
                                </span>
                              )}
                            </div>
                          ) : (
                            <span className="text-sm text-slate-400 dark:text-slate-500">
                              Not set
                            </span>
                          )}
                        </TableCell>

                        {/* Actions: subtle ••• menu + emerald > chevron */}
                        <TableCell
                          className="py-4 pr-4 text-right"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="inline-flex items-center justify-end gap-0.5">
                            <DropdownMenu>
                              <DropdownMenuTrigger asChild>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon"
                                  aria-label={`More actions for ${project.name}`}
                                  className="h-8 w-8 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                                >
                                  <MoreHorizontal className="h-4 w-4" />
                                </Button>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align="end" className="w-52">
                                <DropdownMenuItem asChild>
                                  <Link href={projectHref}>
                                    <ListChecks className="mr-2 h-4 w-4" /> Open Project Workspace
                                  </Link>
                                </DropdownMenuItem>
                                <DropdownMenuItem asChild>
                                  <Link href={`${projectHref}?tab=notes-documents`}>
                                    <FileText className="mr-2 h-4 w-4" /> Notes &amp; Documents
                                  </Link>
                                </DropdownMenuItem>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem asChild>
                                  <Link href={`${projectHref}/tasks`}>
                                    <ListChecks className="mr-2 h-4 w-4" /> Go to Project Board
                                  </Link>
                                </DropdownMenuItem>
                                <DropdownMenuItem asChild>
                                  <Link href={`/project-plan?projectId=${project.id}`}>
                                    <Route className="mr-2 h-4 w-4" /> Open Project Planner
                                  </Link>
                                </DropdownMenuItem>
                                <DropdownMenuItem asChild>
                                  <Link href={`${projectHref}/edit`}>
                                    <Pencil className="mr-2 h-4 w-4" /> Edit Project Details
                                  </Link>
                                </DropdownMenuItem>
                                <DropdownMenuItem onSelect={() => void handleCreateTemplate(project)}>
                                  <FilePlus2 className="mr-2 h-4 w-4" /> Save as Template
                                </DropdownMenuItem>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem
                                  onSelect={() => setProjectToDelete(project)}
                                  className="text-destructive focus:text-destructive"
                                >
                                  <Trash2 className="mr-2 h-4 w-4" /> Delete Project
                                </DropdownMenuItem>
                              </DropdownMenuContent>
                            </DropdownMenu>

                            <Link
                              href={projectHref}
                              aria-label={`Open ${project.name}`}
                              className="flex h-8 w-8 items-center justify-center rounded-lg text-primary transition-transform duration-150 group-hover:translate-x-0.5 hover:bg-emerald-50 dark:hover:bg-emerald-950/40"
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
        </section>
      </div>

      {/* Single Delete Confirmation */}
      <AlertDialog open={!!projectToDelete} onOpenChange={(open) => { if (!open) setProjectToDelete(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete project?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete &ldquo;{projectToDelete?.name}&rdquo; and all of its associated tasks and logs. This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleConfirmDelete}
              className="bg-destructive hover:bg-destructive/90"
            >
              Confirm Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Bulk Delete Confirmation */}
      <AlertDialog open={isBulkDeleteAlertOpen} onOpenChange={setIsBulkDeleteAlertOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Confirm Bulk Deletion</AlertDialogTitle>
            <AlertDialogDescription>
              You are about to delete {selectedProjectIds.length} project(s). All associated task boards and timelines will be permanently removed.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleConfirmBulkDelete}
              className="bg-destructive hover:bg-destructive/90"
            >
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
