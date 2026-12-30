
'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { MoreVertical, Pencil, Trash2, Archive, LoaderCircle, Plus, Briefcase, Calendar as CalendarIcon, ListChecks, ArrowDownUp, Check, ChevronsUpDown, Folder, GitMerge, ChevronLeft } from 'lucide-react';
import { OgeemoIcon } from '@/components/icons/ogeemo-icons';
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  DropdownMenuSub,
  DropdownMenuSubTrigger,
  DropdownMenuPortal,
  DropdownMenuSubContent,
  DropdownMenuSeparator,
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
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { Checkbox } from '@/components/ui/checkbox';
import { useAuth } from '@/context/auth-context';
import { useToast } from '@/hooks/use-toast';
import { getTasksForUser, addProject, updateTask, updateTaskPositions, deleteTask, taskRemovalProblem, deleteTodos } from '@/services/project-service';
import { updateTodosStatus } from '@/services/todo-service';
import { getProjects } from '@/services/project-service';
import { type Event as TaskEvent, type TaskStatus, type Project, type ProjectStep } from '@/types/calendar-types';
import { archiveTask } from '@/services/archive-service';
import { getContacts, type Contact } from '@/services/contact-service';
import { CreateTaskDialog } from '@/components/tasks/CreateTaskDialog';
import { NewTaskDialog } from '@/components/tasks/NewTaskDialog';
import { TaskColumn } from '../tasks/TaskColumn';
import { cn } from '@/lib/utils';
import { ProjectManagementHeader } from '../tasks/ProjectManagementHeader';
import { subscribeToCopilotWorkflowEvent } from '@/lib/copilot-workflow-events';
import { TrashBin, TrashDialog } from '@/components/tasks/todo-trash';
import { ToastAction } from '@/components/ui/toast';
import { getTrashedTasks, restoreTrashedTask, trashTasks } from '@/services/trash-service';
import { trashedMessage } from '@/lib/task-trash';


export function ToDoListView() {
  const [tasks, setTasks] = useState<TaskEvent[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [taskToEdit, setTaskToEdit] = useState<TaskEvent | null>(null);
  const [taskToDelete, setTaskToDelete] = useState<TaskEvent | null>(null);
  const [isNewTaskDialogOpen, setIsNewTaskDialogOpen] = useState(false);
  const [initialDialogData, setInitialDialogData] = useState({});
  const [isNewProjectDialogOpen, setIsNewProjectDialogOpen] = useState(false);
  const [taskToConvert, setTaskToConvert] = useState<TaskEvent | null>(null);
  const [contacts, setContacts] = useState<Contact[]>([]);

  const [selectedProjectId, setSelectedProjectId] = useState<string | null>('all');
  const [isProjectPopoverOpen, setIsProjectPopoverOpen] = useState(false);
  const [selectedTaskIds, setSelectedTaskIds] = useState<string[]>([]);
  const [isBulkDeleteAlertOpen, setIsBulkDeleteAlertOpen] = useState(false);
  const [isTrashOpen, setIsTrashOpen] = useState(false);
  const [trashCount, setTrashCount] = useState(0);

  const router = useRouter();
  const { user } = useAuth();
  const { toast } = useToast();

  // `quiet` reloads without the full-page spinner, so something open on top of the page (the trash) stays open.
  const loadData = useCallback(async (quiet: boolean = false) => {
    if (!user) {
      setIsLoading(false);
      return;
    }
    if (!quiet) setIsLoading(true);
    try {
      const userTasks = await getTasksForUser(user.uid);
      const userProjects = await getProjects(user.uid).catch(() => []);
      const userContacts = await getContacts(user.uid).catch(() => []);

      setTasks(userTasks.filter(task => !task.ritualType));
      setProjects(userProjects);
      setContacts(userContacts);
    } catch (error) {
      console.error("Failed to load data:", error);
      toast({
        variant: 'destructive',
        title: 'Failed to load items',
        description: 'Could not retrieve your tasks and projects.',
      });
    } finally {
      setIsLoading(false);
    }
  }, [user, toast]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  // How many items are in the trash, for the number on the bin. A failure just leaves the old number.
  const loadTrashCount = useCallback(async () => {
    if (!user) return;
    try {
      setTrashCount((await getTrashedTasks()).length);
    } catch (error) {
      console.warn('Could not count the trash:', error);
    }
  }, [user]);

  useEffect(() => {
    void loadTrashCount();
  }, [loadTrashCount]);

  const handleTrashed = useCallback(async (taskIds: string[]) => {
    try {
      const { trashIds, titles } = await trashTasks(taskIds);
      if (trashIds.length === 0) {
        toast({ variant: 'destructive', title: 'Nothing was moved', description: 'Those items no longer exist.' });
        return;
      }
      setSelectedTaskIds((current) => current.filter((id) => !taskIds.includes(id)));
      await Promise.all([loadData(true), loadTrashCount()]);
      toast({
        title: 'Moved to the trash',
        description: trashedMessage(titles),
        action: (
          <ToastAction
            altText="Undo moving to the trash"
            onClick={async () => {
              try {
                for (const id of trashIds) await restoreTrashedTask(id);
                await Promise.all([loadData(true), loadTrashCount()]);
              } catch (error: any) {
                toast({ variant: 'destructive', title: 'Could not undo', description: error?.message || 'Open the trash and restore it from there.' });
              }
            }}
          >
            Undo
          </ToastAction>
        ),
      });
    } catch (error: any) {
      toast({ variant: 'destructive', title: 'Cannot move to the trash', description: error?.message || 'Please try again.' });
    }
  }, [toast, loadData, loadTrashCount]);

  const handleTrashTask = useCallback((task: TaskEvent) => { void handleTrashed([task.id]); }, [handleTrashed]);

  // The Co-Pilot just made a to-do (to-dos and calendar events are the same records, so the Calendar signal covers it):
  // reload, so the new one shows without refreshing the page.
  useEffect(() => subscribeToCopilotWorkflowEvent('copilot:data_changed', ({ areas }) => {
    if (areas.includes('calendar')) void loadData();
  }), [loadData]);

  const filteredTasks = useMemo(() => {
    if (selectedProjectId === 'all') return tasks;
    if (selectedProjectId === 'unassigned') return tasks.filter(t => !t.projectId || t.projectId === 'inbox');
    return tasks.filter(t => t.projectId === selectedProjectId);
  }, [tasks, selectedProjectId]);

  const tasksByStatus = useMemo(() => {
    const sortedTasks = [...filteredTasks].sort((a, b) => a.position - b.position);
    return {
      todo: sortedTasks.filter(t => t.status === 'todo'),
      inProgress: sortedTasks.filter(t => t.status === 'inProgress'),
      done: sortedTasks.filter(t => t.status === 'done'),
    };
  }, [filteredTasks]);

  const onDropTask = useCallback(async (item: TaskEvent | Partial<ProjectStep>, newStatus: TaskStatus) => {
    if (!('status' in item) || !item.id) return;
    if (item.status === newStatus) return;
    const originalTasks = [...tasks];
    setTasks(prev => prev.map(t => t.id === item.id ? { ...t, status: newStatus } : t));
    try {
      await updateTask(item.id, { status: newStatus });
    } catch (error) {
      setTasks(originalTasks);
      toast({ variant: 'destructive', title: 'Update Failed', description: 'Could not move the task.' });
    }
  }, [tasks, toast]);

  const onMoveCard = useCallback(async (dragId: string, hoverId: string) => {
    const dragTask = tasks.find(t => t.id === dragId);
    const hoverTask = tasks.find(t => t.id === hoverId);
    if (!dragTask || !hoverTask || dragTask.status !== hoverTask.status) return;

    const dragIndex = tasks.findIndex(t => t.id === dragId);
    const hoverIndex = tasks.findIndex(t => t.id === hoverId);

    const newTasks = [...tasks];
    const [draggedItem] = newTasks.splice(dragIndex, 1);
    newTasks.splice(hoverIndex, 0, draggedItem);

    const tasksInColumn = newTasks.filter(t => t.status === dragTask.status);
    const updates = tasksInColumn.map((task, index) => ({
      id: task.id,
      position: index,
      status: task.status,
    }));

    setTasks(newTasks);
    await updateTaskPositions(updates);
  }, [tasks]);

  const handleAddTask = (initialData: Partial<TaskEvent> = {}) => {
    setTaskToEdit(null);
    setInitialDialogData(initialData);
    setIsNewTaskDialogOpen(true);
  };

  const handleTaskSaved = () => {
    loadData();
    setIsNewTaskDialogOpen(false);
  };

  const handleEditTask = (task: TaskEvent) => {
    setTaskToEdit(task);
    setIsNewTaskDialogOpen(true);
  };

  const handleDeleteTask = (taskId: string) => {
    const task = tasks.find(t => t.id === taskId);
    if (task) setTaskToDelete(task);
  };

  const handleConfirmDelete = async () => {
    if (!taskToDelete) return;
    try {
      await deleteTask(taskToDelete.id);
      loadData();
      toast({ title: 'Task Deleted' });
    } catch (error: any) {
      toast({ variant: 'destructive', title: 'Cannot delete this activity', description: error?.message || 'Could not delete the task.' });
    } finally {
      setTaskToDelete(null);
    }
  };

  const handleMakeProject = (task: TaskEvent) => {
    setInitialDialogData({ name: task.title, description: task.description || '' });
    setTaskToConvert(task);
    setIsNewProjectDialogOpen(true);
  };

  const handleProjectCreated = async (projectData: Omit<Project, 'id' | 'createdAt' | 'userId'>, tasks: Omit<TaskEvent, 'id' | 'userId' | 'projectId'>[]) => {
    if (!user) return;
    try {
      const lockedReason = taskToConvert?.id ? await taskRemovalProblem(taskToConvert.id) : null;
      if (lockedReason) { toast({ variant: 'destructive', title: 'Cannot turn this into a project', description: lockedReason }); return; }
      const newProject = await addProject({ ...projectData, status: 'planning', userId: user.uid, createdAt: new Date() });
      if (taskToConvert) {
        await deleteTask(taskToConvert.id);
      }
      toast({ title: "Project Created", description: `"${newProject.name}" has been successfully created.` });
      loadData(); // Refresh both projects and todos
    } catch (error: any) {
      toast({ variant: "destructive", title: "Failed to create project", description: error.message });
    } finally {
      setIsNewProjectDialogOpen(false);
      setTaskToConvert(null);
    }
  };

  const handleArchive = async (task: TaskEvent) => {
    if (!user) return;
    try {
      await archiveTask(task.id);
      loadData();
      toast({ title: 'Archived', description: 'Task saved to File Manager.' });
    } catch (error: any) {
      toast({ variant: 'destructive', title: 'Archive Failed', description: error.message });
    }
  };

  const handleAddToTodoList = async (task: TaskEvent) => {
    try {
      await updateTask(task.id, {
        projectId: null,
        status: 'todo',
        isTodoItem: true,
      });
      toast({ title: 'Added to Tasks' });
      loadData();
    } catch (error: any) {
      toast({ variant: 'destructive', title: 'Failed to add to Tasks', description: error.message });
    }
  };

  const handleToggleSelect = (taskId: string, event?: React.MouseEvent) => {
    event?.stopPropagation();
    setSelectedTaskIds(prev =>
      prev.includes(taskId)
        ? prev.filter(id => id !== taskId)
        : [...prev, taskId]
    );
  };

  const handleToggleSelectAll = (status: TaskStatus) => {
    const columnTasks = tasksByStatus[status];
    const columnTaskIds = columnTasks.map(t => t.id);
    const selectedInColumn = selectedTaskIds.filter(id => columnTaskIds.includes(id));

    if (selectedInColumn.length === columnTasks.length) {
      setSelectedTaskIds(prev => prev.filter(id => !columnTaskIds.includes(id)));
    } else {
      setSelectedTaskIds(prev => [...new Set([...prev, ...columnTaskIds])]);
    }
  };


  const handleDeleteSelected = async () => {
    if (selectedTaskIds.length > 0) {
      setIsBulkDeleteAlertOpen(true);
    }
  };

  const handleConfirmBulkDelete = async () => {
    try {
      await deleteTodos(selectedTaskIds);
      toast({ title: `${selectedTaskIds.length} tasks deleted.` });
      setSelectedTaskIds([]);
      loadData();
    } catch (error: any) {
      toast({ variant: 'destructive', title: 'Bulk delete failed.', description: error.message });
    } finally {
      setIsBulkDeleteAlertOpen(false);
    }
  };

  const handleToggleComplete = async (taskId: string) => {
    const task = tasks.find(t => t.id === taskId);
    if (!task) return;
    const newStatus = task.status === 'done' ? 'todo' : 'done';
    onDropTask(task, newStatus);
  };

  const projectOptions = [{ id: 'all', name: 'All Tasks' }, { id: 'unassigned', name: 'Unassigned Tasks' }, ...projects];

  if (isLoading) {
    return (
      <div className="flex min-h-[50vh] w-full items-center justify-center p-4">
        <LoaderCircle className="h-9 w-9 animate-spin text-[#0c6b53] dark:text-emerald-400" />
      </div>
    );
  }

  return (
    <>
      <div className="mx-auto flex w-full max-w-7xl flex-col space-y-6 px-4 py-6 sm:px-8 sm:py-8">
        <div className="print:hidden">
          <Link
            href="/event-manager"
            className="inline-flex items-center gap-1 text-sm font-medium text-[#0c6b53] dark:text-emerald-400 transition-opacity hover:opacity-80"
          >
            <ChevronLeft className="h-4 w-4" />
            Back to Event Manager
          </Link>
        </div>

        <header className="print:hidden space-y-4">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-4">
              <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-2 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
                <OgeemoIcon name="to-do-list" className="h-10 w-10" framed={false} />
              </div>
              <div>
                <h1 className="text-2xl sm:text-3xl font-bold font-headline tracking-tight text-slate-900 dark:text-slate-100 leading-tight">
                  Tasks
                </h1>
                <p className="mt-1 text-sm sm:text-base text-slate-500 dark:text-slate-400">
                  Organize work across columns and drag cards to update status.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <TrashBin count={trashCount} onDropTask={handleTrashTask} onOpen={() => setIsTrashOpen(true)} />
              <Button
                onClick={() => handleAddTask({ isTodoItem: true, projectId: selectedProjectId === 'all' || selectedProjectId === 'unassigned' ? null : selectedProjectId })}
                className="h-10 rounded-xl bg-[#0c6b53] hover:bg-[#095542] text-white px-4 font-medium shadow-xs"
              >
                <Plus className="mr-2 h-4 w-4" /> Add task
              </Button>
            </div>
          </div>
          <div>
            <ProjectManagementHeader />
          </div>
        </header>

        <div className="w-full flex-1 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-3 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
            <div className="flex flex-wrap items-center gap-2.5">
              <Popover open={isProjectPopoverOpen} onOpenChange={setIsProjectPopoverOpen}>
                <PopoverTrigger asChild>
                  <Button
                    variant="outline"
                    role="combobox"
                    className="h-10 w-64 justify-between rounded-xl border-slate-200/90 dark:border-slate-700 bg-white dark:bg-slate-950 font-normal"
                  >
                    <span className="truncate">
                      {projectOptions.find(p => p.id === selectedProjectId)?.name || "Select a project..."}
                    </span>
                    <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-[--radix-popover-trigger-width] p-0">
                  <Command><CommandInput placeholder="Search projects..." /><CommandList><CommandEmpty>No project found.</CommandEmpty><CommandGroup>{projectOptions.map(p => (<CommandItem key={p.id} value={p.name} onSelect={() => { setSelectedProjectId(p.id); setIsProjectPopoverOpen(false); }}> <Check className={cn("mr-2 h-4 w-4", selectedProjectId === p.id ? "opacity-100" : "opacity-0")} />{p.name}</CommandItem>))}</CommandGroup></CommandList></Command>
                </PopoverContent>
              </Popover>
              {selectedTaskIds.length > 0 && (
                <Button variant="destructive" size="sm" onClick={handleDeleteSelected} className="h-10 rounded-xl px-3.5">
                  <Trash2 className="mr-2 h-4 w-4" /> Delete (<span className="tabular-nums">{selectedTaskIds.length}</span>)
                </Button>
              )}
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {filteredTasks.length} {filteredTasks.length === 1 ? 'task' : 'tasks'} shown
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <TaskColumn
              status="todo"
              tasks={tasksByStatus.todo}
              onAddTask={() => handleAddTask({ status: 'todo' })}
              onDropTask={onDropTask}
              onMoveCard={onMoveCard}
              onTaskDelete={handleDeleteTask}
              onToggleComplete={handleToggleComplete}
              onEdit={handleEditTask}
              onArchive={handleArchive}
              selectedTaskIds={selectedTaskIds}
              onToggleSelect={handleToggleSelect}
              onToggleSelectAll={handleToggleSelectAll}
              onMakeProject={handleMakeProject}
              onAddToTodoList={handleAddToTodoList}
              onTrash={handleTrashTask}
            />
            <TaskColumn
              status="inProgress"
              tasks={tasksByStatus.inProgress}
              onDropTask={onDropTask}
              onMoveCard={onMoveCard}
              onTaskDelete={handleDeleteTask}
              onToggleComplete={handleToggleComplete}
              onEdit={handleEditTask}
              onArchive={handleArchive}
              selectedTaskIds={selectedTaskIds}
              onToggleSelect={handleToggleSelect}
              onToggleSelectAll={handleToggleSelectAll}
              onMakeProject={handleMakeProject}
              onAddToTodoList={handleAddToTodoList}
              onTrash={handleTrashTask}
            />
            <TaskColumn
              status="done"
              tasks={tasksByStatus.done}
              onDropTask={onDropTask}
              onMoveCard={onMoveCard}
              onTaskDelete={handleDeleteTask}
              onToggleComplete={handleToggleComplete}
              onEdit={handleEditTask}
              onArchive={handleArchive}
              selectedTaskIds={selectedTaskIds}
              onToggleSelect={handleToggleSelect}
              onToggleSelectAll={handleToggleSelectAll}
              onMakeProject={handleMakeProject}
              onAddToTodoList={handleAddToTodoList}
              onTrash={handleTrashTask}
            />
          </div>
        </div>
      </div>
      <TrashDialog
        open={isTrashOpen}
        onOpenChange={setIsTrashOpen}
        onChanged={() => { void loadData(true); void loadTrashCount(); }}
      />
      <CreateTaskDialog
        isOpen={isNewTaskDialogOpen}
        onOpenChange={(open) => {
          setIsNewTaskDialogOpen(open);
          if (!open) {
            setTaskToEdit(null);
          }
        }}
        onTaskCreate={handleTaskSaved}
        onTaskUpdate={handleTaskSaved}
        taskToEdit={taskToEdit}
        projects={projects}
        initialData={initialDialogData}
      />

      <NewTaskDialog
        isOpen={isNewProjectDialogOpen}
        onOpenChange={setIsNewProjectDialogOpen}
        onProjectCreate={handleProjectCreated}
        contacts={contacts}
        onContactsChange={setContacts}
        projectToEdit={null}
        initialData={initialDialogData}
      />

      <AlertDialog open={!!taskToDelete} onOpenChange={() => setTaskToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Are you sure?</AlertDialogTitle>
            <AlertDialogDescription>This will permanently delete the task "{taskToDelete?.title}".</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleConfirmDelete} className="bg-destructive hover:bg-destructive/90">Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={isBulkDeleteAlertOpen} onOpenChange={setIsBulkDeleteAlertOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Are you sure?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete {selectedTaskIds.length} task(s). This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleConfirmBulkDelete} className="bg-destructive hover:bg-destructive/90">
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
