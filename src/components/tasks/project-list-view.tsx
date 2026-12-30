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
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import { OgeemoIcon } from '@/components/icons/ogeemo-icons';
import { getProjectPath } from '@/lib/project-url';
import { recordRecentProjectVisit } from '@/lib/recent-projects';
import { ProjectViewsHeader } from '@/components/projects/project-views-header';
import { EditProjectDialog } from '@/components/projects/edit-project-dialog';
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
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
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
  active: 'bg-[#e6f4ee] text-[#0c6b53] dark:bg-emerald-950/60 dark:text-emerald-300',
  'on-hold': 'bg-[#fdf1dc] text-[#9a6314] dark:bg-amber-950/60 dark:text-amber-300',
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
  const [projectToEdit, setProjectToEdit] = useState<Project | null>(null);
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
        <div className="flex items-center justify-between border-b border-slate-200/80 dark:border-slate-800 pb-6">
          <div className="flex items-center gap-4">
            <div className="h-14 w-14 rounded-2xl bg-slate-200/80 dark:bg-slate-800" />
            <div className="space-y-2">
              <div className="h-7 w-40 rounded-lg bg-slate-200/80 dark:bg-slate-800" />
              <div className="h-4 w-56 rounded bg-slate-200/70 dark:bg-slate-800" />
            </div>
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
        <ProjectViewsHeader activeView="list" />

        {/* Manage Projects Sub-header Row */}
        <div className="flex flex-wrap items-baseline justify-between gap-2 pt-1">
          <h2 className="text-lg sm:text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Manage Projects
          </h2>
          <div className="flex items-center gap-3">
            <span className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
              {statusFilter === 'open' && customerFilter === 'all' && leadFilter === 'all' && !searchQuery.trim()
                ? 'Showing open projects'
                : statusFilter === 'all' && customerFilter === 'all' && leadFilter === 'all' && !searchQuery.trim()
                  ? 'Showing all projects'
                  : statusFilter !== 'open' && statusFilter !== 'all' && customerFilter === 'all' && leadFilter === 'all' && !searchQuery.trim()
                    ? `Showing ${STATUS_LABEL[statusFilter].toLowerCase()} projects`
                    : `Showing ${visibleRows.length} filtered ${visibleRows.length === 1 ? 'project' : 'projects'}`}
            </span>
            {isSelectMode && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleToggleSelectMode}
                className="h-8 rounded-lg text-xs"
              >
                Done selecting
              </Button>
            )}
            {isSelectMode && selectedProjectIds.length > 0 && (
              <Button
                type="button"
                variant="destructive"
                size="sm"
                onClick={() => setIsBulkDeleteAlertOpen(true)}
                className="h-8 rounded-lg px-3 text-xs font-medium whitespace-nowrap"
              >
                <Trash2 className="mr-1.5 h-3.5 w-3.5" />
                Delete ({selectedProjectIds.length})
              </Button>
            )}
          </div>
        </div>

        {/* Full-Width Search + Compact Filters Popover (Julie's Projects List design) */}
        <div className="flex items-center gap-2.5">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search projects or clients..."
              className="h-11 rounded-xl border-slate-200/90 dark:border-slate-700 bg-white dark:bg-slate-900 pl-10 pr-9 text-sm"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          <Popover>
            <PopoverTrigger asChild>
              <Button
                type="button"
                variant="outline"
                className={cn(
                  'h-11 rounded-xl border-slate-200/90 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0',
                  (statusFilter !== 'open' || customerFilter !== 'all' || leadFilter !== 'all' || isSelectMode) &&
                    'border-[#0c6b53]/50 text-[#0c6b53] dark:text-emerald-300',
                )}
              >
                <SlidersHorizontal className="mr-2 h-4 w-4" />
                <span>Filters</span>
                {(statusFilter !== 'open' ? 1 : 0) +
                  (customerFilter !== 'all' ? 1 : 0) +
                  (leadFilter !== 'all' ? 1 : 0) >
                  0 && (
                  <span className="ml-1.5 font-mono tabular-nums text-xs font-semibold">
                    (
                    {(statusFilter !== 'open' ? 1 : 0) +
                      (customerFilter !== 'all' ? 1 : 0) +
                      (leadFilter !== 'all' ? 1 : 0)}
                    )
                  </span>
                )}
              </Button>
            </PopoverTrigger>
            <PopoverContent align="end" className="w-80 space-y-4 rounded-xl border-slate-200 dark:border-slate-800 p-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Filter projects
                </h3>
                {(statusFilter !== 'open' || customerFilter !== 'all' || leadFilter !== 'all' || searchQuery) && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setStatusFilter('open');
                      setCustomerFilter('all');
                      setLeadFilter('all');
                    }}
                    className="text-xs font-medium text-[#0c6b53] dark:text-emerald-400 hover:underline"
                  >
                    Reset
                  </button>
                )}
              </div>

              <div className="space-y-3">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-slate-600 dark:text-slate-400">
                    Status
                  </label>
                  <Select
                    value={statusFilter}
                    onValueChange={(v) => setStatusFilter(v as StatusFilterOption)}
                  >
                    <SelectTrigger className="h-9 rounded-lg text-xs">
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
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-slate-600 dark:text-slate-400">
                    Client
                  </label>
                  <Select value={customerFilter} onValueChange={setCustomerFilter}>
                    <SelectTrigger className="h-9 rounded-lg text-xs">
                      <SelectValue placeholder="All clients" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All clients</SelectItem>
                      {customerOptions.items.map((c) => (
                        <SelectItem key={c.id} value={c.id}>
                          {c.name}
                        </SelectItem>
                      ))}
                      {customerOptions.hasUnassigned && (
                        <SelectItem value="unassigned">Internal / No client</SelectItem>
                      )}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-slate-600 dark:text-slate-400">
                    Project lead
                  </label>
                  <Select value={leadFilter} onValueChange={setLeadFilter}>
                    <SelectTrigger className="h-9 rounded-lg text-xs">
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
                </div>
              </div>

              <div className="border-t border-slate-100 dark:border-slate-800 pt-3">
                <Button
                  type="button"
                  variant={isSelectMode ? 'secondary' : 'outline'}
                  size="sm"
                  onClick={handleToggleSelectMode}
                  className="w-full justify-center rounded-lg text-xs font-medium"
                >
                  <CheckSquare className="mr-1.5 h-3.5 w-3.5" />
                  {isSelectMode ? 'Exit bulk selection' : 'Select multiple projects'}
                </Button>
              </div>
            </PopoverContent>
          </Popover>
        </div>

        {/* Projects Table Card */}
        <section className="overflow-hidden rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="bg-[#eef5f2] dark:bg-slate-800/60 hover:bg-[#eef5f2] dark:hover:bg-slate-800/60 border-b border-slate-200/80 dark:border-slate-800">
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
                      className="inline-flex items-center text-xs font-semibold text-[#23433a] dark:text-slate-200 hover:text-slate-900 dark:hover:text-slate-100 transition-colors"
                    >
                      Project / Client
                      {renderSortChevron('name')}
                    </button>
                  </TableHead>

                  <TableHead className="hidden md:table-cell py-3.5">
                    <button
                      type="button"
                      onClick={() => requestSort('lead')}
                      className="inline-flex items-center text-xs font-semibold text-[#23433a] dark:text-slate-200 hover:text-slate-900 dark:hover:text-slate-100 transition-colors"
                    >
                      Project lead
                      {renderSortChevron('lead')}
                    </button>
                  </TableHead>

                  <TableHead className="py-3.5">
                    <button
                      type="button"
                      onClick={() => requestSort('status')}
                      className="inline-flex items-center text-xs font-semibold text-[#23433a] dark:text-slate-200 hover:text-slate-900 dark:hover:text-slate-100 transition-colors"
                    >
                      Status
                      {renderSortChevron('status')}
                    </button>
                  </TableHead>

                  <TableHead className="hidden lg:table-cell py-3.5">
                    <button
                      type="button"
                      onClick={() => requestSort('progress')}
                      className="inline-flex items-center text-xs font-semibold text-[#23433a] dark:text-slate-200 hover:text-slate-900 dark:hover:text-slate-100 transition-colors"
                    >
                      Tasks completed
                      {renderSortChevron('progress')}
                    </button>
                  </TableHead>

                  <TableHead className="py-3.5">
                    <button
                      type="button"
                      onClick={() => requestSort('targetDate')}
                      className="inline-flex items-center text-xs font-semibold text-[#23433a] dark:text-slate-200 hover:text-slate-900 dark:hover:text-slate-100 transition-colors whitespace-nowrap"
                    >
                      Target date
                      {renderSortChevron('targetDate')}
                    </button>
                  </TableHead>

                  <TableHead className="w-[76px] py-3.5 pr-4 text-right">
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
                        <div className="flex flex-col items-center space-y-2.5">
                          <OgeemoIcon name="projects" framed={false} className="h-11 w-11 opacity-85" />
                          <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                            No projects yet
                          </p>
                          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 max-w-md">
                            Create your first project to organize tasks, schedules, time records, notes, and documents in one Project Workspace.
                          </p>
                          <Button asChild size="sm" className="mt-1 rounded-xl bg-[#0c6b53] hover:bg-[#095542] text-white">
                            <Link href="/projects/create">
                              <Plus className="mr-1.5 h-4 w-4" /> Create a Project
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
                            recordRecentProjectVisit(project.id, user?.uid);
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

                        {/* Project / Client */}
                        <TableCell className={cn('py-4', !isSelectMode && 'pl-5')}>
                          <div className="flex min-w-0 items-center gap-3.5">
                            <OgeemoIcon name="projects" framed={false} className="h-9 w-9 shrink-0" />
                            <div className="min-w-0">
                              <Link
                                href={projectHref}
                                onClick={(e) => {
                                  if (isSelectMode) {
                                    e.preventDefault();
                                    handleToggleSelect(project.id);
                                  } else {
                                    e.stopPropagation();
                                    recordRecentProjectVisit(project.id, user?.uid);
                                  }
                                }}
                                className="block truncate text-[15px] font-semibold leading-snug text-slate-900 dark:text-slate-100 transition-colors group-hover:text-[#0c6b53] dark:group-hover:text-emerald-300"
                              >
                                {project.name}
                              </Link>
                              <span className="mt-0.5 block truncate text-xs sm:text-[13px] text-slate-500 dark:text-slate-400">
                                {row.customerName || 'Internal project'}
                              </span>
                            </div>
                          </div>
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
                              'inline-flex min-w-[82px] items-center justify-center rounded-full px-3 py-1 text-xs font-medium whitespace-nowrap',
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
                              <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#e3efe9] dark:bg-slate-800">
                                <div
                                  className="h-full rounded-full bg-[#0c6b53] dark:bg-emerald-500 transition-all duration-200"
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
                                <span className="mt-0.5 block text-xs font-semibold text-rose-700 dark:text-rose-400">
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
                              <DropdownMenuContent align="end" className="w-56">
                                <DropdownMenuItem asChild>
                                  <Link href={projectHref}>
                                    <OgeemoIcon name="projects" framed={false} className="mr-2 h-4 w-4 shrink-0" />
                                    Open Project Workspace
                                  </Link>
                                </DropdownMenuItem>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem asChild>
                                  <Link href={`${projectHref}?tab=tasks`}>
                                    <OgeemoIcon name="to-do-list" framed={false} className="mr-2 h-4 w-4 shrink-0" />
                                    Tasks &amp; assignments
                                  </Link>
                                </DropdownMenuItem>
                                <DropdownMenuItem asChild>
                                  <Link href={`${projectHref}?tab=schedule`}>
                                    <OgeemoIcon name="calendar" framed={false} className="mr-2 h-4 w-4 shrink-0" />
                                    Schedule
                                  </Link>
                                </DropdownMenuItem>
                                <DropdownMenuItem asChild>
                                  <Link href={`${projectHref}?tab=progress`}>
                                    <OgeemoIcon name="project-status" framed={false} className="mr-2 h-4 w-4 shrink-0" />
                                    Progress
                                  </Link>
                                </DropdownMenuItem>
                                <DropdownMenuItem asChild>
                                  <Link href={`${projectHref}?tab=time`}>
                                    <OgeemoIcon name="employee-time-log-report" framed={false} className="mr-2 h-4 w-4 shrink-0" />
                                    Time &amp; work records
                                  </Link>
                                </DropdownMenuItem>
                                <DropdownMenuItem asChild>
                                  <Link href={`${projectHref}?tab=notes-documents`}>
                                    <OgeemoIcon name="user-notes" framed={false} className="mr-2 h-4 w-4 shrink-0" />
                                    Notes &amp; documents
                                  </Link>
                                </DropdownMenuItem>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem onSelect={() => setProjectToEdit(project)}>
                                  <Pencil className="mr-2 h-4 w-4" /> Edit Project Details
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
                              onClick={() => recordRecentProjectVisit(project.id, user?.uid)}
                              aria-label={`Open ${project.name} Project Workspace`}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-emerald-50 hover:text-[#0c6b53] dark:hover:bg-emerald-950/40 dark:hover:text-emerald-300"
                            >
                              <ChevronRight className="h-4.5 w-4.5 transition-transform duration-150 group-hover:translate-x-0.5" />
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

          {/* Table Count Footer matching Julie's Projects List mockup */}
          <div className="flex items-center justify-between border-t border-slate-100 dark:border-slate-800/80 px-5 py-3 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            <span>
              {visibleRows.length} {visibleRows.length === 1 ? 'project' : 'projects'}
            </span>
            <span>
              {visibleRows.length > 0
                ? `1–${visibleRows.length} of ${visibleRows.length}`
                : '0 of 0'}
            </span>
          </div>
        </section>
      </div>

      {/* Unified Edit Project Dialog */}
      {projectToEdit && (
        <EditProjectDialog
          open={Boolean(projectToEdit)}
          onOpenChange={(open) => {
            if (!open) setProjectToEdit(null);
          }}
          project={projectToEdit}
          contacts={contacts}
          workers={workers}
          onSaved={() => {
            setProjectToEdit(null);
            void loadData();
          }}
        />
      )}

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
