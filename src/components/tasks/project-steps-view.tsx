'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  LoaderCircle,
  Plus,
  GripVertical,
  Trash2,
  ArrowLeft,
  Edit,
  MoreHorizontal,
  BookOpen,
  Save,
  FilePlus,
  Pencil,
  Route,
  Briefcase,
  Archive,
  Calendar as CalendarIcon,
  ListTodo,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from '../ui/card';
import { Input } from '../ui/input';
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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useAuth } from '@/context/auth-context';
import { useToast } from '@/hooks/use-toast';
import { getProjectById, updateProject, addTask, updateTask, type Project, type ProjectStep, type ProjectTemplate, addProject, getTasksForProject, deleteTask, taskRemovalProblem, addProjectTemplate } from '@/services/project-service';
import { DraggableStep } from './DraggableStep';
import { cn } from '@/lib/utils';
import { ScrollArea } from '../ui/scroll-area';
import { type Event as TaskEvent } from '@/types/calendar-types';
import { addMinutes } from 'date-fns';
import { NewTaskDialog } from '@/components/tasks/NewTaskDialog';
import { getContacts, type Contact } from '@/services/contact-service';
import { archiveTask } from '@/services/archive-service';

export default function ProjectStepsView({ projectId, embedded = false }: { projectId: string; embedded?: boolean }) {
    const [project, setProject] = useState<Project | null>(null);
    const [steps, setSteps] = useState<Partial<ProjectStep>[]>([]);
    const [tasks, setTasks] = useState<TaskEvent[]>([]);
    const [newStepTitle, setNewStepTitle] = useState('');
    const [editingStepId, setEditingStepId] = useState<string | null>(null);
    const [editingStepText, setEditingStepText] = useState('');
    const [stepToDelete, setStepToDelete] = useState<Partial<ProjectStep> | null>(null);
    const [isLoading, setIsLoading] = useState(true);

    const [isStepDetailDialogOpen, setIsStepDetailDialogOpen] = useState(false);
    const [stepToDetail, setStepToDetail] = useState<Partial<ProjectStep> | null>(null);
    const [stepDetailDescription, setStepDetailDescription] = useState("");

    const [isNewProjectDialogOpen, setIsNewProjectDialogOpen] = useState(false);
    const [taskToConvert, setTaskToConvert] = useState<TaskEvent | null>(null);
    const [initialDialogData, setInitialDialogData] = useState({});
    const [contacts, setContacts] = useState<Contact[]>([]);

    const { user } = useAuth();
    const { toast } = useToast();
    const router = useRouter();

    const loadData = useCallback(async () => {
        if (!user || !projectId) {
            setIsLoading(false);
            return;
        }
        setIsLoading(true);
        try {
            const projectData = await getProjectById(projectId);

            if (!projectData) {
                toast({ variant: 'destructive', title: 'Error', description: 'Project not found.' });
                router.push('/projects');
                return;
            }
            const [tasksData, fetchedContacts] = await Promise.all([
                getTasksForProject(user.uid, projectData.id),
                getContacts(user.uid),
            ]);
            setProject(projectData);
            setSteps(projectData.steps || []);
            setTasks(tasksData);
            setContacts(fetchedContacts);
        } catch (error: any) {
            toast({ variant: 'destructive', title: 'Failed to load project data', description: error.message });
        } finally {
            setIsLoading(false);
        }
    }, [projectId, user, toast, router]);

    useEffect(() => {
        loadData();
    }, [loadData]);
    
    const handleSaveSteps = useCallback(async (updatedSteps: Partial<ProjectStep>[]) => {
        if (project) {
            try {
                // Ensure all steps have a real ID before saving
                const stepsToSave = updatedSteps.map(step => ({
                    ...step,
                    id: step.id && !step.id.startsWith('temp_') ? step.id : `step_${Date.now()}_${Math.random()}`
                }));
                setSteps(stepsToSave); // Update local state with real IDs
                await updateProject(project.id, { steps: stepsToSave });
                return stepsToSave;
            } catch (error) {
                console.error("Failed to save steps:", error);
                toast({ variant: "destructive", title: "Save failed", description: "Could not save the project plan." });
                return null;
            }
        }
        return null;
    }, [project, toast]);
    
    const handleAddStep = async () => {
        if (!newStepTitle.trim() || !user || !project) {
            setNewStepTitle('');
            return;
        }

        const newStep: Partial<ProjectStep> = {
            id: `temp_${Date.now()}`,
            title: newStepTitle.trim(),
            description: '',
            isCompleted: false,
        };
        
        const newSteps = [...steps, newStep];
        const savedSteps = await handleSaveSteps(newSteps);

        if (savedSteps) {
            const savedNewStep = savedSteps.find(s => s.title === newStep.title && s.id?.startsWith('step_'));
            if (savedNewStep && savedNewStep.id) {
                try {
                    const newTask = await addTask({
                        title: savedNewStep.title!,
                        description: savedNewStep.description,
                        status: 'todo',
                        position: tasks.filter(t => t.status === 'todo').length,
                        projectId: project.id,
                        stepId: savedNewStep.id,
                        userId: user.uid,
                    });
                    setTasks(prev => [...prev, newTask]);
                } catch (taskError: any) {
                    toast({ variant: 'destructive', title: 'Task Creation Failed', description: 'The step was saved, but the task could not be created.' });
                }
            }
        }
        
        setNewStepTitle('');
    };
    
    const handleOpenStepDetails = (step: Partial<ProjectStep>) => {
        setStepToDetail(step);
        setStepDetailDescription(step.description || '');
        setIsStepDetailDialogOpen(true);
    };
    
    const handleSaveStepDetails = async () => {
        if (!stepToDetail || !stepToDetail.title) {
            toast({ variant: "destructive", title: "Title is required." });
            return;
        }
        const updatedSteps = steps.map(s => 
            s.id === stepToDetail.id 
            ? { ...s, title: stepToDetail.title, description: stepDetailDescription } 
            : s
        );
        setSteps(updatedSteps);
        const savedSteps = await handleSaveSteps(updatedSteps);
        
        const correspondingTask = tasks.find(t => t.stepId === stepToDetail.id);
        if (correspondingTask && savedSteps) {
            const updatedStepInSaved = savedSteps.find(s => s.id === stepToDetail.id);
            if (updatedStepInSaved) {
                try {
                    await updateTask(correspondingTask.id, { title: updatedStepInSaved.title, description: updatedStepInSaved.description });
                    setTasks(prev => prev.map(t => t.id === correspondingTask.id ? {...t, title: updatedStepInSaved.title!, description: updatedStepInSaved.description} : t));
                } catch (error) {
                    toast({ variant: 'destructive', title: 'Task Sync Failed', description: 'Could not update the associated task.' });
                }
            }
        }
        setIsStepDetailDialogOpen(false);
    };

    const handleDeleteStep = async () => {
        if (!stepToDelete || !user) return;
        try {
            const taskToDelete = tasks.find(t => t.stepId === stepToDelete.id);
            if (taskToDelete) {
                await deleteTask(taskToDelete.id);
            }
            const updatedSteps = steps.filter(s => s.id !== stepToDelete.id);
            await handleSaveSteps(updatedSteps);
            toast({ title: 'Step Deleted' });
        } catch (error: any) {
            toast({ variant: 'destructive', title: 'Delete Failed', description: error?.message || 'Could not delete the step and associated task.' });
        } finally {
            setStepToDelete(null);
            loadData();
        }
    };

    const handleSaveToTemplates = async () => {
        if (!user || !project) return;
        try {
            const templateData: Omit<ProjectTemplate, 'id'> = {
                name: `${project.name} Template`,
                description: project.description || `Template based on project: ${project.name}`,
                tasks: tasks.map(task => ({
                    ...task,
                    id: task.id,
                    title: task.title,
                    status: task.status,
                    position: task.position,
                    userId: task.userId || user.uid,
                    projectId: task.projectId ?? null,
                    stepId: task.stepId ?? null,
                    contactId: task.contactId ?? null,
                    workerId: task.workerId ?? null,
                    isScheduled: task.isScheduled ?? false,
                    isTodoItem: task.isTodoItem ?? false,
                    duration: task.duration,
                    isBillable: task.isBillable ?? false,
                    billableRate: task.billableRate ?? 0,
                } as any)),
                userId: user.uid,
            };
            await addProjectTemplate(templateData);
            toast({
                title: 'Template Saved',
                description: `A new template based on "${project.name}" has been saved.`,
            });
        } catch (error: any) {
            toast({
                variant: 'destructive',
                title: 'Failed to Save Template',
                description: error.message
            });
        }
    };


    const moveStep = useCallback(async (dragIndex: number, hoverIndex: number) => {
        const newSteps = [...steps];
        const [draggedItem] = newSteps.splice(dragIndex, 1);
        newSteps.splice(hoverIndex, 0, draggedItem);
        setSteps(newSteps);
        await handleSaveSteps(newSteps);
    }, [steps, handleSaveSteps]);
    
    const handleStartEditStep = (step: Partial<ProjectStep>) => {
        setEditingStepId(step.id || null);
        setEditingStepText(step.title || '');
    };

    const handleUpdateStepTitle = () => {
        if (!editingStepId) return;
        const updatedSteps = steps.map(s => s.id === editingStepId ? { ...s, title: editingStepText } : s);
        setSteps(updatedSteps);
        handleSaveSteps(updatedSteps);
        
        const taskToUpdate = tasks.find(t => t.stepId === editingStepId);
        if(taskToUpdate) {
            updateTask(taskToUpdate.id, { title: editingStepText });
            setTasks(prev => prev.map(t => t.id === taskToUpdate.id ? {...t, title: editingStepText} : t));
        }

        setEditingStepId(null);
    };

    const handleMakeProject = (step: Partial<ProjectStep>) => {
      const task = tasks.find(t => t.stepId === step.id) || { title: step.title, description: step.description };
      setInitialDialogData({ name: task.title, description: task.description || '' });
      setTaskToConvert(task as TaskEvent);
      setIsNewProjectDialogOpen(true);
    };

    const handleProjectCreated = async (projectData: Omit<Project, 'id' | 'createdAt' | 'userId'>, tasks: []) => {
      if (!user || !taskToConvert) return;
      try {
          const lockedReason = taskToConvert?.id ? await taskRemovalProblem(taskToConvert.id) : null;
          if (lockedReason) { toast({ variant: 'destructive', title: 'Cannot turn this into a project', description: lockedReason }); return; }
          const newProject = await addProject({ ...projectData, status: 'planning', userId: user.uid, createdAt: new Date() });
          await deleteTask(taskToConvert.id);
          toast({ title: "Project Created", description: `"${newProject.name}" has been successfully created.` });
          loadData();
      } catch (error: any) {
          toast({ variant: "destructive", title: "Failed to create project", description: error.message });
      } finally {
          setIsNewProjectDialogOpen(false);
          setTaskToConvert(null);
      }
    };
    
    const handleScheduleStep = (step: Partial<ProjectStep>) => {
      const task = tasks.find(t => t.stepId === step.id);
      if (task) {
        router.push(`/event-manager?eventId=${task.id}`);
      } else {
        const startTime = new Date();
        const endTime = addMinutes(startTime, 30);
        router.push(`/event-manager?title=${encodeURIComponent(step.title || '')}&description=${encodeURIComponent(step.description || '')}&projectId=${projectId}&stepId=${step.id}&start=${startTime.toISOString()}&end=${endTime.toISOString()}`);
      }
    };
    
    const handleDeleteStepClick = (step: Partial<ProjectStep>) => {
        setStepToDelete(step);
    };

    const handleArchiveStep = async (step: Partial<ProjectStep>) => {
        const task = tasks.find(t => t.stepId === step.id);
        if (!user || !task) return;
        try {
            await archiveTask(task.id);
            toast({ title: 'Step Archived', description: 'Step content saved to File Manager.' });
            loadData();
        } catch (error: any) {
            toast({ variant: 'destructive', title: 'Archive Failed', description: error.message });
        }
    };
    
    const handleAddToTodoList = async (step: Partial<ProjectStep>) => {
        if (!user || !project) return;
        try {
            const newTaskData: Omit<TaskEvent, 'id'> = {
                title: `[${project.name}]: ${step.title}`,
                status: 'todo',
                position: 0,
                userId: user.uid,
                isTodoItem: true,
                projectId: null,
            };
            await addTask(newTaskData);
            toast({ title: "Added to Tasks", description: `A new entry for "${step.title}" has been created.`});
        } catch (error: any) {
            toast({ variant: 'destructive', title: 'Failed to add to Tasks', description: error.message });
        }
    };

    if (isLoading) {
        return (
            <div className="flex h-full w-full items-center justify-center p-4">
                <LoaderCircle className="h-10 w-10 animate-spin text-primary" />
            </div>
        );
    }
    
    if (!project) return null;

    return (
        <>
            <div className={cn("w-full flex-1 flex flex-col", embedded ? "max-w-none" : "max-w-4xl")}>
                <Card className={cn(
                    "flex-1 flex flex-col overflow-hidden",
                    embedded
                        ? "border-0 shadow-none bg-transparent"
                        : "rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.03)]"
                )}>
                    {!embedded && (
                        <div className="flex items-center justify-between gap-3 border-b border-slate-200/70 dark:border-slate-800 bg-[#eef5f2] dark:bg-slate-800/60 px-5 py-3.5">
                            <div className="flex items-center gap-2">
                                <h2 className="text-sm font-bold text-[#23433a] dark:text-slate-100">Project Plan</h2>
                                <span className="rounded-md bg-white/90 dark:bg-slate-900/70 px-2 py-0.5 text-xs font-semibold tabular-nums text-[#23433a] dark:text-slate-300">
                                    {steps.length} {steps.length === 1 ? 'step' : 'steps'}
                                </span>
                            </div>
                            <span className="text-xs text-[#23433a]/75 dark:text-slate-400">
                                Drag steps to reorder
                            </span>
                        </div>
                    )}
                    <CardHeader className={cn(embedded ? "px-1 pt-1 pb-4" : "px-5 pt-5 pb-4")}>
                        {embedded && (
                            <>
                                <CardTitle className="text-base font-bold text-slate-900 dark:text-slate-100">Project Plan</CardTitle>
                                <CardDescription className="text-xs text-slate-500 dark:text-slate-400">
                                    Add steps to your plan. A task will be automatically created on your board for each step.
                                </CardDescription>
                            </>
                        )}
                        <div className={cn("flex items-center gap-2", embedded ? "pt-2" : "")}>
                            <Input
                                placeholder="Add a new step to the plan..."
                                value={newStepTitle}
                                onChange={(e) => setNewStepTitle(e.target.value)}
                                onKeyDown={(e) => { if (e.key === 'Enter') handleAddStep(); }}
                                className="h-10 rounded-xl border-slate-200/90 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
                            />
                            <Button
                                onClick={handleAddStep}
                                className="h-10 rounded-xl bg-[#0c6b53] hover:bg-[#095542] text-white px-4 text-sm font-semibold shadow-xs whitespace-nowrap shrink-0"
                            >
                                <Plus className="mr-1.5 h-4 w-4" /> Add step
                            </Button>
                        </div>
                    </CardHeader>
                    <ScrollArea className="flex-1">
                        <CardContent className={cn("space-y-2", embedded ? "px-1" : "px-5")}>
                            {steps.length > 0 ? (
                                steps.map((step, index) => (
                                    <DraggableStep key={step.id || index} step={step} index={index} moveStep={moveStep}>
                                        <div className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900/80 transition-colors hover:border-[#0c6b53]/40 hover:bg-emerald-50/35 dark:hover:bg-emerald-950/20 group">
                                            <GripVertical className="h-4 w-4 text-slate-300 dark:text-slate-600 group-hover:text-slate-400 cursor-move shrink-0" />
                                            <span className="text-xs font-semibold tabular-nums text-slate-400 dark:text-slate-500 w-5 shrink-0">
                                                {index + 1}.
                                            </span>
                                            {editingStepId === step.id ? (
                                                <Input autoFocus value={editingStepText} onChange={e => setEditingStepText(e.target.value)} onBlur={handleUpdateStepTitle} onKeyDown={e => e.key === 'Enter' && handleUpdateStepTitle()} className="h-8 text-sm" />
                                            ) : (
                                                <button onClick={() => handleOpenStepDetails(step)} className="text-sm font-medium text-slate-900 dark:text-slate-100 flex-1 text-left truncate hover:text-[#0c6b53] dark:hover:text-emerald-300 transition-colors">
                                                    {step.title}
                                                </button>
                                            )}
                                            <DropdownMenu>
                                                <DropdownMenuTrigger asChild>
                                                    <Button variant="ghost" size="icon" className="h-7 w-7 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100">
                                                        <MoreHorizontal className="h-4 w-4" />
                                                    </Button>
                                                </DropdownMenuTrigger>
                                                <DropdownMenuContent align="end">
                                                    <DropdownMenuItem onSelect={() => handleOpenStepDetails(step)}><Pencil className="mr-2 h-4 w-4" /> Edit Details</DropdownMenuItem>
                                                    <DropdownMenuItem onSelect={() => handleStartEditStep(step)}><Edit className="mr-2 h-4 w-4" /> Rename</DropdownMenuItem>
                                                    <DropdownMenuSeparator />
                                                    <DropdownMenuItem onSelect={() => handleScheduleStep(step)}><CalendarIcon className="mr-2 h-4 w-4" /> Schedule to Calendar</DropdownMenuItem>
                                                    <DropdownMenuItem onSelect={() => handleAddToTodoList(step)}><ListTodo className="mr-2 h-4 w-4" /> Add to Tasks</DropdownMenuItem>
                                                    <DropdownMenuItem onSelect={() => handleArchiveStep(step)}><Archive className="mr-2 h-4 w-4" /> Archive</DropdownMenuItem>
                                                    <DropdownMenuSeparator />
                                                    <DropdownMenuItem onSelect={() => handleDeleteStepClick(step)} className="text-destructive"><Trash2 className="mr-2 h-4 w-4" /> Delete Step</DropdownMenuItem>
                                                </DropdownMenuContent>
                                            </DropdownMenu>
                                        </div>
                                    </DraggableStep>
                                ))
                            ) : (
                                <div className="text-center text-sm text-slate-500 dark:text-slate-400 p-8 border border-dashed border-slate-200 dark:border-slate-700 rounded-xl">
                                    <p>No steps defined yet. Add one above to start planning.</p>
                                </div>
                            )}
                        </CardContent>
                    </ScrollArea>
                    <CardFooter className={cn("pt-4 justify-end border-t border-slate-100 dark:border-slate-800/80 mt-4", embedded ? "px-1 pb-0" : "px-5 pb-5")}>
                        <Button
                            variant="outline"
                            onClick={handleSaveToTemplates}
                            className="h-9 rounded-xl border-slate-200/90 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-[#0c6b53] dark:text-emerald-300 hover:border-[#0c6b53]/40 hover:bg-emerald-50/70 hover:text-[#095542]"
                        >
                            <Save className="mr-1.5 h-3.5 w-3.5" /> Save to Templates
                        </Button>
                    </CardFooter>
                </Card>
            </div>
            
            <Dialog open={isStepDetailDialogOpen} onOpenChange={setIsStepDetailDialogOpen}>
                <DialogContent className="rounded-2xl">
                    <DialogHeader>
                        <DialogTitle className="font-headline">Edit Step Details</DialogTitle>
                    </DialogHeader>
                     <div className="py-4 space-y-4">
                        <div className="space-y-2">
                            <Label htmlFor="step-title">Step Title</Label>
                            <Input id="step-title" value={stepToDetail?.title || ''} onChange={(e) => setStepToDetail(p => p ? {...p, title: e.target.value} : null)} />
                        </div>
                        <div className="space-y-2">
                            <Label htmlFor="step-description">Description</Label>
                            <Textarea id="step-description" value={stepDetailDescription} onChange={(e) => setStepDetailDescription(e.target.value)} rows={8} placeholder="Add more details about this step..."/>
                        </div>
                    </div>
                    <DialogFooter className="justify-between">
                        <Button variant="destructive" className="rounded-xl" onClick={() => { setStepToDelete(stepToDetail); setIsStepDetailDialogOpen(false); }}>
                            <Trash2 className="mr-2 h-4 w-4"/> Delete Step
                        </Button>
                        <div className="flex gap-2">
                          <Button variant="ghost" className="rounded-xl" onClick={() => setIsStepDetailDialogOpen(false)}>Cancel</Button>
                          <Button onClick={handleSaveStepDetails} className="rounded-xl bg-[#0c6b53] hover:bg-[#095542] text-white font-semibold">Save</Button>
                        </div>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

             <AlertDialog open={!!stepToDelete} onOpenChange={() => setStepToDelete(null)}>
                <AlertDialogContent>
                <AlertDialogHeader>
                    <AlertDialogTitle>Are you sure?</AlertDialogTitle>
                    <AlertDialogDescription>This will permanently delete the step "{stepToDelete?.title}" and its associated task from the board. This action cannot be undone.</AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                    <AlertDialogCancel>Cancel</AlertDialogCancel>
                    <AlertDialogAction onClick={handleDeleteStep} className="bg-destructive hover:bg-destructive/90">
                    Delete
                    </AlertDialogAction>
                </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
            
            <NewTaskDialog
                isOpen={isNewProjectDialogOpen}
                onOpenChange={setIsNewProjectDialogOpen}
                onProjectCreate={handleProjectCreated}
                contacts={contacts}
                onContactsChange={setContacts}
                projectToEdit={null}
                initialData={initialDialogData}
            />
        </>
    );
}
