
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
} from 'lucide-react';
import { OgeemoIcon } from '@/components/icons/ogeemo-icons';
import { Button } from '@/components/ui/button';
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
      <div className="p-4 sm:p-6 space-y-6">
        <header className="relative text-center mb-6">
          <div className="flex justify-center items-center gap-4 mb-2">
            <OgeemoIcon name="projects" className="h-11 w-11" />
            <h1 className="text-4xl font-bold font-headline text-primary">
              Project List
            </h1>
          </div>
          <p className="text-muted-foreground max-w-2xl mx-auto">
            Review and organize all of your multi-step projects.
          </p>
          <div className="mt-4">
            <ProjectManagementHeader />
          </div>
          <div className="absolute top-0 right-0">
            <Button asChild variant="ghost" size="icon">
              <Link href="/action-manager" aria-label="Close">
                <X className="h-5 w-5" />
              </Link>
            </Button>
          </div>
        </header>

        <Card>
          <CardHeader className="flex flex-row justify-between items-center">
            <CardTitle>Master Project Register</CardTitle>
            <div className="flex items-center gap-2">
              {selectedProjectIds.length > 0 && (
                <Button variant="destructive" size="sm" onClick={handleDeleteSelected}>
                  <Trash2 className="mr-2 h-4 w-4" /> Delete Selected
                </Button>
              )}
              <Button asChild>
                <Link href="/projects/create">
                  <Plus className="mr-2 h-4 w-4" /> Create New Project
                </Link>
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            <div className="border rounded-md">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-12 text-center">
                      <Checkbox
                        onCheckedChange={() => {
                          if (selectedProjectIds.length === projects.length) {
                            setSelectedProjectIds([]);
                          } else {
                            setSelectedProjectIds(projects.map(p => p.id));
                          }
                        }}
                        checked={projects.length > 0 && selectedProjectIds.length === projects.length}
                        aria-label="Select all projects"
                      />
                    </TableHead>
                    <TableHead>
                      <Button variant="ghost" size="sm" className="h-8 px-2 font-semibold" onClick={() => requestSort('name')}>
                        Project Name {sortIcon('name')}
                      </Button>
                    </TableHead>
                    <TableHead>
                      <Button variant="ghost" size="sm" className="h-8 px-2 font-semibold" onClick={() => requestSort('contact')}>
                        Contact (Client/Lead) {sortIcon('contact')}
                      </Button>
                    </TableHead>
                    <TableHead>
                      <Button variant="ghost" size="sm" className="h-8 px-2 font-semibold" onClick={() => requestSort('status')}>
                        Current Status {sortIcon('status')}
                      </Button>
                    </TableHead>
                    <TableHead>
                      <Button variant="ghost" size="sm" className="h-8 px-2 font-semibold" onClick={() => requestSort('worker')}>
                        Employee {sortIcon('worker')}
                      </Button>
                    </TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {projects.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={6} className="text-center h-24 text-muted-foreground">
                        No projects found. Use the button above to start your first project.
                      </TableCell>
                    </TableRow>
                  ) : (
                    sortedProjects.map(p => {
                      const contact = contacts.find(c => c.id === p.contactId);
                      return (
                        <TableRow key={p.id}>
                          <TableCell className="text-center">
                            <Checkbox
                              onCheckedChange={() => handleToggleSelect(p.id)}
                              checked={selectedProjectIds.includes(p.id)}
                              aria-label={`Select project ${p.name}`}
                            />
                          </TableCell>
                          <TableCell className="font-medium">
                            <Link href={`/projects/${p.id}/tasks`} className="hover:underline">
                              {p.name}
                            </Link>
                          </TableCell>
                          <TableCell>{contact?.name || 'Unassigned'}</TableCell>
                          <TableCell>
                            <Badge variant="outline">{statusDisplayMap[p.status || 'planning']}</Badge>
                          </TableCell>
                          <TableCell className="text-muted-foreground text-sm">
                            {(workerNamesByProject.get(p.id) || []).join(', ') || '—'}
                          </TableCell>
                          <TableCell className="text-right">
                            <DropdownMenu>
                              <DropdownMenuTrigger asChild>
                                <Button variant="ghost" size="icon" className="h-8 w-8"><MoreVertical className="h-4 w-4" /></Button>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align="end">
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
                                <DropdownMenuItem onClick={() => handleDelete(p)} className="text-destructive"><Trash2 className="mr-2 h-4 w-4" />Delete Project</DropdownMenuItem>
                              </DropdownMenuContent>
                            </DropdownMenu>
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
