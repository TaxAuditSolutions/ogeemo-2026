'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { ProjectViewsHeader } from '@/components/projects/project-views-header';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { OgeemoIcon } from '@/components/icons/ogeemo-icons';
import { Plus, MoreVertical, Trash2, Briefcase, ListChecks, LoaderCircle, Pencil, Archive, Calendar, ArrowLeft, X, MessageSquare } from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useAuth } from '@/context/auth-context';
import { useToast } from '@/hooks/use-toast';
import { getIdeas, addIdea, deleteIdea, updateIdea } from '@/core/ideas-service';
import { type Idea, type Project, type Event as TaskEvent } from '@/types/calendar-types';
import { archiveIdea } from '@/services/archive-service';
import { addProject, addTask } from '@/services/project-service';
import { getContacts, type Contact } from '@/services/contact-service';
import { NewTaskDialog } from '@/components/tasks/NewTaskDialog';
import { Textarea } from '../ui/textarea';
import { addMinutes } from 'date-fns';
import EditIdeaDialog from './edit-idea-dialog';

export function IdeaListView({ embedded = false }: { embedded?: boolean } = {}) {
  const [ideas, setIdeas] = useState<Idea[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  
  const [showNewIdeaCard, setShowNewIdeaCard] = useState(false);
  const [newIdeaTitle, setNewIdeaTitle] = useState('');
  const [newIdeaDescription, setNewIdeaDescription] = useState('');

  const [isNewProjectDialogOpen, setIsNewProjectDialogOpen] = useState(false);
  const [initialDialogData, setInitialDialogData] = useState({});
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [taskToConvert, setTaskToConvert] = useState<Idea | null>(null);

  const [ideaToEdit, setIdeaToEdit] = useState<Idea | null>(null);
  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false);

  const router = useRouter();
  const { user } = useAuth();
  const { toast } = useToast();

  const loadData = useCallback(async () => {
    if (!user) {
      setIsLoading(false);
      return;
    }
    setIsLoading(true);
    try {
      const [userIdeas, userContacts] = await Promise.all([
        getIdeas(user.uid),
        getContacts(user.uid),
      ]);
      setIdeas(userIdeas);
      setContacts(userContacts);
    } catch (error) {
      console.error("Failed to load ideas:", error);
      toast({
        variant: 'destructive',
        title: 'Failed to load items',
        description: 'Could not retrieve your idea list.',
      });
    } finally {
      setIsLoading(false);
    }
  }, [user, toast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleAddIdea = async () => {
    if (!newIdeaTitle.trim() || !user) {
        setShowNewIdeaCard(false);
        return;
    }

    try {
      const savedIdea = await addIdea({
        title: newIdeaTitle.trim(),
        description: newIdeaDescription.trim(),
        status: 'Maybe', 
        position: ideas.length,
        userId: user.uid,
        createdAt: new Date(),
      });
      setIdeas(prev => [...prev, savedIdea]);
      setNewIdeaTitle('');
      setNewIdeaDescription('');
      setShowNewIdeaCard(false);
      toast({ title: 'Idea Captured' });
    } catch (error: any) {
        toast({ variant: 'destructive', title: 'Error', description: 'Could not save new idea.' });
    }
  };

  const handleDeleteIdea = async (id: string) => {
    const originalIdeas = [...ideas];
    setIdeas(ideas.filter(idea => idea.id !== id));
    try {
      await deleteIdea(id);
    } catch (error) {
      setIdeas(originalIdeas);
      toast({ variant: 'destructive', title: 'Error', description: 'Could not delete the idea.' });
    }
  };
  
  const handleStartEdit = (idea: Idea) => {
    setIdeaToEdit(idea);
    setIsEditDialogOpen(true);
  };
  
  const handleSaveEditedIdea = async (updatedIdea: Idea) => {
    const originalIdeas = [...ideas];
    setIdeas(prev => prev.map(i => i.id === updatedIdea.id ? updatedIdea : i));
    
    try {
      const { id, ...dataToUpdate } = updatedIdea;
      await updateIdea(id, dataToUpdate);
      toast({ title: 'Idea Updated' });
    } catch (error) {
      setIdeas(originalIdeas);
      toast({ variant: 'destructive', title: 'Error', description: 'Could not update item.' });
    } finally {
      setIdeaToEdit(null);
    }
  };
  
  const handleMakeProject = (idea: Idea) => {
    const query = new URLSearchParams({
        title: idea.title,
        description: idea.description || '',
    }).toString();
    router.push(`/projects/create?${query}`);
  };
  
  const handleScheduleTask = async (idea: Idea) => {
    if (!user) {
        toast({ variant: "destructive", title: "You must be logged in." });
        return;
    }
    try {
        const now = new Date();
        const newTaskData: Omit<TaskEvent, 'id'> = {
            title: `From Idea: ${idea.title}`,
            description: idea.description || "",
            start: now,
            end: addMinutes(now, 30),
            status: 'todo',
            position: 0,
            userId: user.uid,
            isScheduled: true,
        };
        await addTask(newTaskData);
        await deleteIdea(idea.id);
        setIdeas(prev => prev.filter(i => i.id !== idea.id));
        toast({
            title: "Idea Scheduled",
            description: `A new task for "${idea.title}" has been created.`,
        });
        router.push('/calendar');
    } catch (error: any) {
        toast({
            variant: "destructive",
            title: "Scheduling Failed",
            description: "Could not create a task from this idea.",
        });
    }
  };

  const handleProjectCreated = async (projectData: Omit<Project, 'id' | 'createdAt' | 'userId'>, tasks: Omit<TaskEvent, 'id' | 'userId' | 'projectId'>[]) => {
    if (!user || !taskToConvert) return;
    try {
        const newProject = await addProject({ ...projectData, status: 'planning', userId: user.uid, createdAt: new Date() });
        if (taskToConvert) {
          await deleteIdea(taskToConvert.id);
        }
        toast({ title: "Project Created", description: `"${newProject.name}" has been successfully created.` });
        router.push(`/project-plan?projectId=${newProject.id}`);
    } catch (error: any) {
        toast({ variant: "destructive", title: "Failed to create project", description: error.message });
    } finally {
        setIsNewProjectDialogOpen(false);
        setTaskToConvert(null);
    }
  };
  
  const handleArchive = async (idea: Idea) => {
    if (!user) return;
    try {
      await archiveIdea(idea.id);
      loadData();
      toast({ title: 'Archived', description: 'Idea saved to File Manager.' });
    } catch (error: any) {
      toast({ variant: 'destructive', title: 'Archive Failed', description: error.message });
    }
  };

  return (
    <>
      <div
        className={
          embedded
            ? 'w-full space-y-5'
            : 'mx-auto flex min-h-full w-full max-w-[1280px] flex-col space-y-6 px-4 py-6 sm:px-6 lg:px-8'
        }
      >
        {!embedded && (
          <ProjectViewsHeader
            activeView="ideas"
            extraAction={
              <Button
                asChild
                variant="outline"
                className="h-10 rounded-xl border-slate-200/90 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 text-sm font-semibold text-[#0c6b53] dark:text-emerald-300 shadow-[0_1px_2px_rgba(15,23,42,0.03)] hover:border-[#0c6b53]/40 hover:bg-emerald-50/70 hover:text-[#0c6b53] whitespace-nowrap"
              >
                <Link href="/idea-board/organize">Organize Ideas</Link>
              </Button>
            }
          />
        )}

        <section
          aria-label="My Project Ideas"
          className={
            embedded
              ? 'w-full overflow-hidden rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900'
              : 'w-full overflow-hidden rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.03)]'
          }
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/80 dark:border-slate-800 bg-[#eef5f2] dark:bg-slate-800/60 px-5 py-3.5">
            <div className="flex items-center gap-2.5">
              <h2 className="text-base font-bold tracking-tight text-[#23433a] dark:text-slate-100">
                My Project Ideas
              </h2>
              <span className="text-xs font-medium tabular-nums text-slate-500 dark:text-slate-400">
                {ideas.length} {ideas.length === 1 ? 'idea' : 'ideas'}
              </span>
            </div>
            {!showNewIdeaCard && (
              <Button
                size="sm"
                className="h-9 rounded-xl bg-[#0c6b53] hover:bg-[#095542] text-white px-4 text-xs sm:text-sm font-semibold shadow-xs whitespace-nowrap"
                onClick={() => setShowNewIdeaCard(true)}
              >
                <Plus className="mr-1.5 h-4 w-4" /> Record New Idea
              </Button>
            )}
          </div>

          {showNewIdeaCard && (
            <div className="border-b border-slate-200/80 dark:border-slate-800 bg-[#f6faf8] dark:bg-slate-800/40 px-5 py-4 space-y-3">
              <Input
                autoFocus
                placeholder="Enter a short title for your idea..."
                value={newIdeaTitle}
                onChange={e => setNewIdeaTitle(e.target.value)}
                onKeyDown={e => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    void handleAddIdea();
                  }
                }}
                className="h-10 rounded-xl border-slate-200/90 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
              />
              <Textarea
                placeholder="Details or context (optional)..."
                value={newIdeaDescription}
                onChange={e => setNewIdeaDescription(e.target.value)}
                rows={2}
                className="rounded-xl border-slate-200/90 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
              />
              <div className="flex justify-end gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  className="h-9 rounded-xl border-slate-200/90 dark:border-slate-700"
                  onClick={() => setShowNewIdeaCard(false)}
                >
                  Cancel
                </Button>
                <Button
                  size="sm"
                  className="h-9 rounded-xl bg-[#0c6b53] hover:bg-[#095542] text-white px-4 font-semibold"
                  onClick={handleAddIdea}
                >
                  Save idea
                </Button>
              </div>
            </div>
          )}

          {isLoading ? (
            <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {[0, 1, 2].map((i) => (
                <div key={i} className="flex items-center justify-between gap-4 px-5 py-4 animate-pulse">
                  <div className="flex items-center gap-3.5">
                    <div className="h-9 w-9 rounded-lg bg-slate-200/75 dark:bg-slate-800" />
                    <div className="space-y-2">
                      <div className="h-4 w-52 rounded bg-slate-200/80 dark:bg-slate-800" />
                      <div className="h-3 w-36 rounded bg-slate-100 dark:bg-slate-800/70" />
                    </div>
                  </div>
                  <div className="h-8 w-8 rounded-lg bg-slate-100 dark:bg-slate-800" />
                </div>
              ))}
            </div>
          ) : ideas.length > 0 ? (
            <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {ideas.map(idea => (
                <div
                  key={idea.id}
                  className="group flex items-center justify-between gap-4 px-5 py-4 transition-colors duration-150 hover:bg-emerald-50/35 dark:hover:bg-emerald-950/20"
                >
                  <button
                    type="button"
                    onClick={() => handleStartEdit(idea)}
                    className="flex min-w-0 flex-1 items-center gap-3.5 text-left focus-visible:outline-none"
                  >
                    <OgeemoIcon name="idea-board" framed={false} className="h-9 w-9 shrink-0" />
                    <div className="min-w-0">
                      <p className="truncate text-[15px] font-semibold text-slate-900 dark:text-slate-100 group-hover:text-[#0c6b53] dark:group-hover:text-emerald-300 transition-colors">
                        {idea.title}
                      </p>
                      {idea.description ? (
                        <p className="mt-0.5 truncate text-xs sm:text-[13px] text-slate-500 dark:text-slate-400">
                          {idea.description}
                        </p>
                      ) : (
                        <p className="mt-0.5 text-xs text-slate-400 dark:text-slate-500">
                          Click to add details or promote to a project
                        </p>
                      )}
                    </div>
                  </button>

                  <div className="flex shrink-0 items-center gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => handleMakeProject(idea)}
                      className="hidden sm:inline-flex h-8 rounded-lg border-slate-200/90 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-xs font-semibold text-[#0c6b53] dark:text-emerald-300 hover:border-[#0c6b53]/40 hover:bg-emerald-50/70 whitespace-nowrap"
                    >
                      <Briefcase className="mr-1.5 h-3.5 w-3.5" />
                      Convert to Project
                    </Button>

                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={`More actions for ${idea.title}`}
                          className="h-8 w-8 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                        >
                          <MoreVertical className="h-4 w-4" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" className="w-52">
                        <DropdownMenuItem onSelect={() => handleMakeProject(idea)}>
                          <Briefcase className="mr-2 h-4 w-4" />
                          <span>Convert to Project</span>
                        </DropdownMenuItem>
                        <DropdownMenuItem onSelect={() => handleScheduleTask(idea)}>
                          <Calendar className="mr-2 h-4 w-4" />
                          <span>Schedule a Task</span>
                        </DropdownMenuItem>
                        <DropdownMenuItem onSelect={() => handleArchive(idea)}>
                          <Archive className="mr-2 h-4 w-4" />
                          <span>Archive</span>
                        </DropdownMenuItem>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem onSelect={() => handleStartEdit(idea)}>
                          <Pencil className="mr-2 h-4 w-4" /> Edit Details
                        </DropdownMenuItem>
                        <DropdownMenuItem onSelect={() => handleDeleteIdea(idea.id)} className="text-destructive focus:text-destructive">
                          <Trash2 className="mr-2 h-4 w-4" /> Delete Permanently
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                </div>
              ))}
            </div>
          ) : !showNewIdeaCard ? (
            <div className="flex flex-col items-center justify-center gap-3 px-6 py-12 text-center">
              <OgeemoIcon name="idea-board" framed={false} className="h-11 w-11 opacity-85" />
              <div className="space-y-1">
                <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  No ideas captured yet
                </p>
                <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 max-w-md">
                  Capture new ideas here before turning promising ones into full projects or scheduled tasks.
                </p>
              </div>
              <Button
                size="sm"
                className="mt-1 rounded-xl bg-[#0c6b53] hover:bg-[#095542] text-white font-semibold"
                onClick={() => setShowNewIdeaCard(true)}
              >
                <Plus className="mr-1.5 h-4 w-4" /> Record New Idea
              </Button>
            </div>
          ) : null}
        </section>
      </div>
       <NewTaskDialog
            isOpen={isNewProjectDialogOpen}
            onOpenChange={setIsNewProjectDialogOpen}
            onProjectCreate={handleProjectCreated}
            contacts={contacts}
            onContactsChange={setContacts}
            projectToEdit={null}
            initialData={initialDialogData}
        />
        <EditIdeaDialog
            isOpen={isEditDialogOpen}
            onOpenChange={setIsEditDialogOpen}
            idea={ideaToEdit}
            onSave={handleSaveEditedIdea}
        />
    </>
  );
}
