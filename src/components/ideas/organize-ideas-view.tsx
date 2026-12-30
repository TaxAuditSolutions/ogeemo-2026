
'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useDrag, useDrop } from 'react-dnd';
import { MoreHorizontal, Briefcase, Pencil, Trash2, Archive, LoaderCircle, GripVertical, ChevronRight, Plus, Calendar } from 'lucide-react';
import { OgeemoIcon, OgeemoInfoIcon as Info } from '@/components/icons/ogeemo-icons';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import EditIdeaDialog from './edit-idea-dialog';
import IdeaBoardInstructionsDialog from './idea-board-instructions-dialog';
import { useToast } from '@/hooks/use-toast';
import { archiveIdea } from '@/services/archive-service';
import { useAuth } from '@/context/auth-context';
import { cn } from '@/lib/utils';
import { Input } from '@/components/ui/input';
import { getIdeas, addIdea as saveIdea, updateIdea as updateIdeaInDb, deleteIdea as deleteIdeaFromDb, updateIdeaPositions } from '@/core/ideas-service';
import { type Idea, type Project, type Event as TaskEvent } from '@/types/calendar-types';
import { NewTaskDialog } from '@/components/tasks/NewTaskDialog';
import { getContacts, type Contact } from '@/services/contact-service';
import { addProject, addTask } from '@/services/project-service';
import { Textarea } from '../ui/textarea';
import { addMinutes } from 'date-fns';

const ItemTypes = {
    IDEA: 'idea',
};

interface IdeaCardProps {
    idea: Idea;
    ideas: Idea[];
    onDelete: (id: string) => void;
    onEdit: (idea: Idea) => void;
    onMakeProject: (idea: Idea) => void;
    onScheduleItem: (idea: Idea) => void;
    onArchive: (idea: Idea) => void;
    onMoveCard: (id: string, toIndex: number, toStatus: 'Yes' | 'No' | 'Maybe') => void;
}

const IdeaCard = ({ idea, ideas, onDelete, onEdit, onMakeProject, onScheduleItem, onArchive, onMoveCard }: IdeaCardProps) => {
    const ref = useRef<HTMLDivElement>(null);

    const [{ isDragging }, drag] = useDrag({
        type: ItemTypes.IDEA,
        item: () => ({ ...idea }),
        collect: (monitor) => ({
            isDragging: !!monitor.isDragging(),
        }),
    });

    const [, drop] = useDrop({
        accept: ItemTypes.IDEA,
        hover(item: Idea, monitor) {
            if (!ref.current || item.id === idea.id) {
                return;
            }
            const hoverIndex = ideas.findIndex(i => i.id === idea.id);
            onMoveCard(item.id, hoverIndex, idea.status);
        },
    });

    drag(drop(ref));

    return (
        <div
            ref={ref}
            style={{ opacity: isDragging ? 0.5 : 1 }}
            className="group cursor-grab active:cursor-grabbing rounded-xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 shadow-[0_1px_2px_rgba(15,23,42,0.03)] transition-all duration-150 hover:-translate-y-0.5 hover:border-[#0c6b53]/40 hover:shadow-[0_8px_20px_-10px_rgba(15,23,42,0.14)]"
        >
            <div className="flex items-start gap-2.5">
                <GripVertical className="mt-1 h-4 w-4 shrink-0 text-slate-300 dark:text-slate-600 group-hover:text-slate-400" />
                <OgeemoIcon name="idea-board" framed={false} className="mt-0.5 h-8 w-8 shrink-0" />
                <button
                    type="button"
                    onClick={() => onEdit(idea)}
                    className="min-w-0 flex-1 text-left focus-visible:outline-none"
                >
                    <p className="truncate text-[14px] font-semibold leading-snug text-slate-900 dark:text-slate-100 group-hover:text-[#0c6b53] dark:group-hover:text-emerald-300 transition-colors">
                        {idea.title}
                    </p>
                    {idea.description && (
                        <p className="mt-0.5 line-clamp-2 text-xs text-slate-500 dark:text-slate-400">
                            {idea.description}
                        </p>
                    )}
                </button>
                <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                        <Button
                            variant="ghost"
                            size="icon"
                            aria-label={`Actions for ${idea.title}`}
                            className="h-7 w-7 shrink-0 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                        >
                            <MoreHorizontal className="h-4 w-4" />
                        </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-52">
                        <DropdownMenuItem onSelect={() => onMakeProject(idea)}>
                            <Briefcase className="mr-2 h-4 w-4" />
                            <span>Convert to Project</span>
                        </DropdownMenuItem>
                        <DropdownMenuItem onSelect={() => onScheduleItem(idea)}>
                            <Calendar className="mr-2 h-4 w-4" />
                            <span>Schedule a Task</span>
                        </DropdownMenuItem>
                        <DropdownMenuItem onSelect={() => onArchive(idea)}>
                            <Archive className="mr-2 h-4 w-4" />
                            <span>Archive as Reference</span>
                        </DropdownMenuItem>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem onSelect={() => onEdit(idea)}>
                            <Pencil className="mr-2 h-4 w-4" />
                            <span>Edit Details</span>
                        </DropdownMenuItem>
                        <DropdownMenuItem
                            className="text-destructive focus:text-destructive"
                            onSelect={() => onDelete(idea.id)}
                        >
                            <Trash2 className="mr-2 h-4 w-4" />
                            <span>Delete</span>
                        </DropdownMenuItem>
                    </DropdownMenuContent>
                </DropdownMenu>
            </div>
        </div>
    );
};


export function OrganizeIdeasView() {
    const [ideas, setIdeas] = useState<Idea[]>([]);
    const [ideaToEdit, setIdeaToEdit] = useState<Idea | null>(null);
    const [isEditDialogOpen, setIsEditDialogOpen] = useState(false);
    const [isInstructionsOpen, setIsInstructionsOpen] = useState(false);
    
    const [showNewIdeaCard, setShowNewIdeaCard] = useState(false);
    const [newIdeaTitle, setNewIdeaTitle] = useState('');
    const [newIdeaDescription, setNewIdeaDescription] = useState('');

    const [isLoading, setIsLoading] = useState(true);
    
    const [isNewProjectDialogOpen, setIsNewProjectDialogOpen] = useState(false);
    const [initialDialogData, setInitialDialogData] = useState({});
    const [contacts, setContacts] = useState<Contact[]>([]);
    const [taskToConvert, setTaskToConvert] = useState<Idea | null>(null);

    const router = useRouter();
    const { toast } = useToast();
    const { user } = useAuth();
    
    useEffect(() => {
        async function loadData() {
            if (!user) {
                setIsLoading(false);
                return;
            };
            setIsLoading(true);
            try {
                const [fetchedIdeas, fetchedContacts] = await Promise.all([
                    getIdeas(user.uid),
                    getContacts(user.uid),
                ]);
                setIdeas(fetchedIdeas);
                setContacts(fetchedContacts);
            } catch (error) {
                console.error("Failed to load ideas from Firestore", error);
                toast({ variant: 'destructive', title: 'Error', description: 'Could not load your ideas.' });
            } finally {
                setIsLoading(false);
            }
        }
        loadData();
    }, [user, toast]);

    const addIdea = async (status: 'Yes' | 'No' | 'Maybe') => {
        if (!newIdeaTitle.trim() || !user) {
            setShowNewIdeaCard(false);
            return;
        }
        const position = ideas.filter(i => i.status === status).length;
        try {
            const newIdeaData: Omit<Idea, 'id'> = {
                title: newIdeaTitle.trim(),
                description: newIdeaDescription.trim(),
                status,
                position,
                userId: user.uid,
                createdAt: new Date(),
            };
            const savedIdea = await saveIdea(newIdeaData);
            setIdeas(prevIdeas => [...prevIdeas, savedIdea]);
        } catch (error) {
            toast({ variant: 'destructive', title: 'Error', description: 'Could not save the new idea.' });
        } finally {
            setNewIdeaTitle('');
            setNewIdeaDescription('');
            setShowNewIdeaCard(false);
        }
    };

    const deleteIdea = async (idToDelete: string) => {
        const originalIdeas = ideas;
        setIdeas(prevIdeas => prevIdeas.filter(idea => idea.id !== idToDelete));
        try {
            await deleteIdeaFromDb(idToDelete);
        } catch (error) {
            setIdeas(originalIdeas);
            toast({ variant: 'destructive', title: 'Error', description: 'Could not delete the idea.' });
        }
    };

    const handleEdit = (idea: Idea) => {
        setIdeaToEdit(idea);
        setIsEditDialogOpen(true);
    };

    const handleSave = async (updatedIdea: Idea) => {
        const originalIdeas = ideas;
        setIdeas(prevIdeas => prevIdeas.map(idea => idea.id === updatedIdea.id ? updatedIdea : idea));
        try {
            const { id, ...dataToUpdate } = updatedIdea;
            await updateIdeaInDb(id, dataToUpdate);
            toast({ title: "Idea Updated" });
        } catch (error) {
            setIdeas(originalIdeas);
            toast({ variant: 'destructive', title: 'Error', description: 'Could not save your changes.' });
        }
    };
    
    const handleMakeProject = (idea: Idea) => {
        const query = new URLSearchParams({
            title: idea.title,
            description: idea.description || '',
        }).toString();
        router.push(`/projects/create?${query}`);
    };
    
    const handleScheduleItem = async (idea: Idea) => {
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
            await deleteIdeaFromDb(idea.id);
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
              await deleteIdeaFromDb(taskToConvert.id);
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
        if (!user) {
            toast({ variant: "destructive", title: "You must be logged in to archive ideas." });
            return;
        }
        try {
            await archiveIdea(idea.id);
            setIdeas(prev => prev.filter(i => i.id !== idea.id));
            toast({ title: 'Archived', description: 'Idea saved to File Manager.' });
        } catch (error: any) {
            toast({ variant: 'destructive', title: 'Archive Failed', description: error.message });
        }
    };

    const moveCard = useCallback((id: string, toIndex: number, toStatus: 'Yes' | 'No' | 'Maybe') => {
        setIdeas(prev => {
            const ideaToMove = prev.find(i => i.id === id);
            if (!ideaToMove) return prev;
            
            const listWithoutItem = prev.filter(i => i.id !== id);
            
            listWithoutItem.splice(toIndex, 0, { ...ideaToMove, status: toStatus });

            const positionUpdates = listWithoutItem.map((idea, index) => ({
                id: idea.id,
                position: index,
                status: idea.status
            }));
            
            updateIdeaPositions(positionUpdates);
            
            return listWithoutItem;
        });
    }, []);

    const columnBadgeClass: Record<'Yes' | 'No' | 'Maybe', string> = {
        Yes: 'bg-[#e6f4ee] text-[#0c6b53] dark:bg-emerald-950/60 dark:text-emerald-300',
        Maybe: 'bg-[#fdf1dc] text-[#9a6314] dark:bg-amber-950/60 dark:text-amber-300',
        No: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
    };

    const renderColumn = (status: 'Yes' | 'No' | 'Maybe') => {
        const columnIdeas = ideas.filter(idea => idea.status === status).sort((a,b) => a.position - b.position);
        
        const [{ isOver, canDrop }, drop] = useDrop(() => ({
            accept: ItemTypes.IDEA,
            drop: (item: Idea) => {
                if (item.status !== status) {
                    moveCard(item.id, columnIdeas.length, status);
                }
            },
            collect: (monitor) => ({
                isOver: monitor.isOver(),
                canDrop: monitor.canDrop(),
            }),
        }));
        
        return (
            <section
                ref={(node) => { drop(node); }}
                className={cn(
                    'flex min-h-[380px] flex-col overflow-hidden rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.03)] transition-colors',
                    isOver && canDrop && 'border-[#0c6b53]/50 bg-emerald-50/35 dark:bg-emerald-950/20',
                )}
            >
                <div className="flex items-center justify-between gap-2 border-b border-slate-200/75 dark:border-slate-800 bg-[#eef5f2] dark:bg-slate-800/60 px-4 py-3">
                    <span
                        className={cn(
                            'inline-flex min-w-[68px] items-center justify-center rounded-full px-3 py-0.5 text-xs font-semibold',
                            columnBadgeClass[status],
                        )}
                    >
                        {status}
                    </span>
                    <div className="flex items-center gap-2">
                        <span className="text-xs font-semibold tabular-nums text-[#23433a] dark:text-slate-300">
                            {columnIdeas.length} {columnIdeas.length === 1 ? 'idea' : 'ideas'}
                        </span>
                        {status === 'Maybe' && (
                            <Button
                                type="button"
                                size="icon"
                                variant="ghost"
                                onClick={() => setShowNewIdeaCard(true)}
                                aria-label="Add idea to Maybe"
                                className="h-7 w-7 rounded-lg text-[#0c6b53] hover:bg-emerald-100/70 dark:text-emerald-300 dark:hover:bg-emerald-950/40"
                            >
                                <Plus className="h-4 w-4" />
                            </Button>
                        )}
                    </div>
                </div>

                <div className="flex-1 space-y-3 p-3.5">
                    {status === 'Maybe' && showNewIdeaCard && (
                        <div className="rounded-xl border border-slate-200/85 dark:border-slate-800 bg-[#f6faf8] dark:bg-slate-800/40 p-3.5 space-y-2.5">
                            <Input
                                autoFocus
                                placeholder="New idea title..."
                                value={newIdeaTitle}
                                onChange={e => setNewIdeaTitle(e.target.value)}
                                className="h-9 rounded-lg bg-white dark:bg-slate-900 text-sm"
                            />
                            <Textarea
                                placeholder="Details (optional)..."
                                value={newIdeaDescription}
                                onChange={e => setNewIdeaDescription(e.target.value)}
                                rows={2}
                                className="rounded-lg bg-white dark:bg-slate-900 text-sm"
                            />
                            <div className="flex justify-end gap-2">
                                <Button size="sm" variant="outline" className="h-8 rounded-lg" onClick={() => setShowNewIdeaCard(false)}>
                                    Cancel
                                </Button>
                                <Button size="sm" className="h-8 rounded-lg bg-[#0c6b53] hover:bg-[#095542] text-white" onClick={() => addIdea('Maybe')}>
                                    Save
                                </Button>
                            </div>
                        </div>
                    )}
                    {isLoading ? (
                        <div className="flex items-center justify-center py-12">
                            <LoaderCircle className="h-6 w-6 animate-spin text-[#0c6b53]" />
                        </div>
                    ) : columnIdeas.length === 0 ? (
                        <div className="flex h-28 items-center justify-center rounded-xl border border-dashed border-slate-200/90 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/30 px-4 text-center text-xs text-slate-400 dark:text-slate-500">
                            Drop an idea here
                        </div>
                    ) : (
                        columnIdeas.map((idea) => (
                            <IdeaCard
                                key={idea.id}
                                idea={idea}
                                ideas={columnIdeas}
                                onDelete={deleteIdea}
                                onEdit={handleEdit}
                                onMakeProject={handleMakeProject}
                                onScheduleItem={handleScheduleItem}
                                onArchive={handleArchive}
                                onMoveCard={moveCard}
                            />
                        ))
                    )}
                </div>
            </section>
        );
    };

    return (
        <>
            <div className="mx-auto flex min-h-full w-full max-w-[1280px] flex-col space-y-6 px-4 py-6 sm:px-6 lg:px-8">
                <div className="space-y-3 border-b border-slate-200/80 dark:border-slate-800 pb-6">
                    <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs sm:text-[13px] font-medium">
                        <Link href="/projects" className="text-[#0c6b53] dark:text-emerald-400 transition-opacity hover:opacity-80">
                            Projects
                        </Link>
                        <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
                        <Link href="/idea-board" className="text-[#0c6b53] dark:text-emerald-400 transition-opacity hover:opacity-80">
                            Idea Board
                        </Link>
                        <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
                        <span className="text-slate-500 dark:text-slate-400">Organize Ideas</span>
                    </nav>

                    <header className="flex flex-wrap items-center justify-between gap-4">
                        <div className="flex min-w-0 items-center gap-4">
                            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-2 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
                                <OgeemoIcon name="idea-board" framed={false} className="h-10 w-10" />
                            </div>
                            <div className="min-w-0">
                                <h1 className="text-2xl sm:text-3xl font-bold font-headline tracking-tight leading-tight text-slate-900 dark:text-slate-100">
                                    Organize Ideas
                                </h1>
                                <p className="mt-0.5 text-sm sm:text-base text-slate-500 dark:text-slate-400">
                                    Drag and drop ideas into Yes, Maybe, or No before converting them into projects.
                                </p>
                            </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2.5">
                            <Button
                                asChild
                                variant="outline"
                                className="h-10 rounded-xl border-slate-200/90 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 text-sm font-semibold text-[#0c6b53] dark:text-emerald-300 shadow-[0_1px_2px_rgba(15,23,42,0.03)] hover:border-[#0c6b53]/40 hover:bg-emerald-50/70 whitespace-nowrap"
                            >
                                <Link href="/idea-board">Idea List</Link>
                            </Button>

                            <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                onClick={() => setIsInstructionsOpen(true)}
                                aria-label="How to organize ideas"
                                className="h-10 w-10 rounded-xl text-slate-500 hover:bg-emerald-50/70 hover:text-[#0c6b53] dark:hover:bg-emerald-950/30"
                            >
                                <Info className="h-4.5 w-4.5" />
                            </Button>

                            <Button
                                type="button"
                                onClick={() => setShowNewIdeaCard(true)}
                                className="h-10 rounded-xl bg-[#0c6b53] hover:bg-[#095542] text-white px-4 text-sm font-semibold shadow-xs whitespace-nowrap"
                            >
                                <Plus className="mr-1.5 h-4 w-4" /> Record New Idea
                            </Button>
                        </div>
                    </header>
                </div>

                <div className="grid flex-1 grid-cols-1 gap-4 md:grid-cols-3">
                    {renderColumn('Yes')}
                    {renderColumn('Maybe')}
                    {renderColumn('No')}
                </div>
            </div>
            <EditIdeaDialog 
                isOpen={isEditDialogOpen}
                onOpenChange={setIsEditDialogOpen}
                idea={ideaToEdit}
                onSave={handleSave}
            />
            <IdeaBoardInstructionsDialog
                isOpen={isInstructionsOpen}
                onOpenChange={setIsInstructionsOpen}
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
        </>
    );
}
