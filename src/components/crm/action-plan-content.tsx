'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useDrag, useDrop } from 'react-dnd';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { ChevronLeft, Plus, MoreVertical, Edit, Trash2, LoaderCircle, Route, Calendar } from 'lucide-react';
import Link from 'next/link';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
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
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import { useAuth } from '@/context/auth-context';
import { type Action, getActionsForLead, addAction, updateAction, deleteAction, updateActionPositions } from '@/services/crm-action-service';
import { getContacts, type Contact } from '@/services/contact-service';

type Status = 'To Do' | 'In Progress' | 'Done';

const ItemTypes = {
  ACTION: 'action',
};

interface ActionCardProps {
  action: Action;
  index: number;
  moveCard: (dragId: string, hoverId: string) => void;
  onEdit: () => void;
  onDelete: () => void;
  onSchedule: () => void;
}

const ActionCard = ({ action, index, moveCard, onEdit, onDelete, onSchedule }: ActionCardProps) => {  
  const ref = useRef<HTMLDivElement>(null);

  const [{ isDragging }, drag] = useDrag({
    type: ItemTypes.ACTION,
    item: () => ({ ...action, index }),
    collect: (monitor: any) => ({
      isDragging: monitor.isDragging(),
    }),
  });
  
  const [, drop] = useDrop({
    accept: ItemTypes.ACTION,
    hover(item: Action & { index: number }, monitor: any) {
        if (!ref.current || item.id === action.id) {
            return;
        }
        moveCard(item.id, action.id);
    },
  });

  const setRefs = (node: HTMLDivElement | null) => {
    ref.current = node;
    drag(node);
    drop(node);
  };

  return (
    <div ref={setRefs} style={{ opacity: isDragging ? 0.5 : 1 }}>
        <Card className="mb-2.5 cursor-grab active:cursor-grabbing rounded-xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs transition-colors hover:border-[#0c6b53]/40 group">
            <CardContent className="flex items-start justify-between gap-2 p-3.5">
                <div className="min-w-0 flex-1" onClick={onEdit}>
                    <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">{action.title}</p>
                    {action.description && (
                      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 line-clamp-2">{action.description}</p>
                    )}
                </div>
                 <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon" className="h-7 w-7 shrink-0 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200">
                            <MoreVertical className="h-4 w-4" />
                        </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                        <DropdownMenuItem onSelect={onEdit}><Edit className="mr-2 h-4 w-4" /> Edit</DropdownMenuItem>
                        <DropdownMenuItem onSelect={onSchedule}><Calendar className="mr-2 h-4 w-4" /> Schedule Next Step</DropdownMenuItem>
                        <DropdownMenuItem onSelect={onDelete} className="text-destructive"><Trash2 className="mr-2 h-4 w-4" /> Delete</DropdownMenuItem>
                    </DropdownMenuContent>
                </DropdownMenu>
            </CardContent>
        </Card>
    </div>
  );
};

interface ActionColumnProps {
  title: Status;
  actions: Action[];
  moveCard: (dragId: string, hoverId: string) => void;
  onDropCard: (action: Action, targetStatus: Status) => void;
  onEditAction: (action: Action) => void;
  onDeleteAction: (action: Action) => void;
  onScheduleAction: (action: Action) => void;
}

const ActionColumn = ({ title, actions, moveCard, onDropCard, onEditAction, onDeleteAction, onScheduleAction }: ActionColumnProps) => {
    const [{ isOver }, drop] = useDrop({
        accept: ItemTypes.ACTION,
        drop: (item: Action) => onDropCard(item, title),
        collect: (monitor: any) => ({
            isOver: monitor.isOver(),
        }),
    });

    return (
        <Card
            ref={(node) => {
                drop(node as HTMLDivElement | null);
            }}
            className={cn(
                "flex h-full min-h-[420px] flex-col overflow-hidden rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40 shadow-[0_1px_2px_rgba(15,23,42,0.03)] transition-colors",
                isOver && 'border-[#0c6b53]/50 bg-emerald-50/40 dark:bg-emerald-950/25'
            )}
        >
            <CardHeader className="flex flex-row items-center justify-between border-b border-slate-200/70 dark:border-slate-800 bg-[#eef5f2] dark:bg-emerald-950/35 px-5 py-3.5">
                <CardTitle className="text-sm font-semibold text-[#23433a] dark:text-emerald-200">{title}</CardTitle>
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400 tabular-nums">{actions.length}</span>
            </CardHeader>
            <CardContent className="flex-1 p-3.5">
                {actions.map((action, index) => (
                    <ActionCard
                        key={action.id}
                        action={action}
                        index={index}
                        moveCard={moveCard}
                        onEdit={() => onEditAction(action)}
                        onDelete={() => onDeleteAction(action)}
                        onSchedule={() => onScheduleAction(action)}
                    />
                ))}
                {actions.length === 0 && (
                    <div className="flex h-36 items-center justify-center rounded-xl border border-dashed border-slate-200/80 dark:border-slate-800 text-xs text-slate-400 dark:text-slate-500">
                        <p>No items in this stage.</p>
                    </div>
                )}
            </CardContent>
        </Card>
    );
};

export default function ActionPlanContent() {
    const router = useRouter();
    const searchParams = useSearchParams();
    const leadName = searchParams.get('leadName') || 'New Plan';
    const { user } = useAuth();
    const { toast } = useToast();

    const [actions, setActions] = useState<Action[]>([]);
    const [contacts, setContacts] = useState<Contact[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [actionToEdit, setActionToEdit] = useState<Action | null>(null);
    const [actionToDelete, setActionToDelete] = useState<Action | null>(null);
    const [isDialogOpen, setIsDialogOpen] = useState(false);
    
    // Dialog state
    const [dialogTitle, setDialogTitle] = useState('');
    const [dialogDesc, setDialogDesc] = useState('');

    useEffect(() => {
        if (!user) { setIsLoading(false); return; }
        const fetchActions = async () => {
            setIsLoading(true);
            try {
                const [fetchedActions, fetchedContacts] = await Promise.all([
                    getActionsForLead(user.uid, leadName),
                    getContacts(user.uid),
                ]);
                setActions(fetchedActions);
                setContacts(fetchedContacts);
            } catch (error: any) {
                toast({ variant: 'destructive', title: 'Failed to load actions', description: error.message });
            } finally {
                setIsLoading(false);
            }
        };
        fetchActions();
    }, [user, leadName, toast]);

    const handleSaveAction = async () => {
        if (!user || !dialogTitle.trim()) return;

        try {
            if (actionToEdit) {
                const updatedActionData = { ...actionToEdit, title: dialogTitle, description: dialogDesc };
                await updateAction(actionToEdit.id, { title: dialogTitle, description: dialogDesc });
                setActions(prev => prev.map(a => a.id === actionToEdit.id ? updatedActionData : a));
                toast({ title: 'Action Updated' });
            } else {
                const newActionData: Omit<Action, 'id'> = {
                    title: dialogTitle,
                    description: dialogDesc,
                    status: 'To Do',
                    position: actions.filter(a => a.status === 'To Do').length,
                    leadName,
                    userId: user.uid,
                };
                const newAction = await addAction(newActionData);
                setActions(prev => [...prev, newAction]);
                toast({ title: 'Action Added' });
            }
            setIsDialogOpen(false);
        } catch (error: any) {
            toast({ variant: 'destructive', title: 'Save Failed', description: error.message });
        }
    };

    const handleConfirmDelete = async () => {
        if (!actionToDelete) return;
        try {
            await deleteAction(actionToDelete.id);
            setActions(prev => prev.filter(a => a.id !== actionToDelete.id));
            toast({ title: 'Action Deleted' });
        } catch (error: any) {
            toast({ variant: 'destructive', title: 'Delete Failed', description: error.message });
        } finally {
            setActionToDelete(null);
        }
    };
    
    const handleScheduleAction = (action: Action) => {
        const contact = contacts.find(c => c.name === leadName);
        const query = new URLSearchParams({
            title: `CRM: ${action.title} for ${leadName}`,
            notes: action.description || '',
            contactId: contact?.id || '',
        }).toString();
        router.push(`/event-manager?${query}`);
    };

    const onDropCard = useCallback(async (action: Action, targetStatus: Status) => {
        if (action.status === targetStatus) return;
        setActions(prev => prev.map(a => a.id === action.id ? { ...a, status: targetStatus } : a));
        try {
            await updateAction(action.id, { status: targetStatus });
        } catch(error: any) {
            loadData();
            toast({ variant: 'destructive', title: 'Move Failed', description: error.message });
        }
    }, [toast, user, leadName]);
    
    const moveCard = useCallback(async (dragId: string, hoverId: string) => {
        const dragIndex = actions.findIndex(a => a.id === dragId);
        const hoverIndex = actions.findIndex(a => a.id === hoverId);
        const newActions = [...actions];
        const [draggedItem] = newActions.splice(dragIndex, 1);
        newActions.splice(hoverIndex, 0, draggedItem);
        setActions(newActions);
        const updates = newActions.map((action, index) => ({ id: action.id, position: index, status: action.status }));
        await updateActionPositions(updates);
    }, [actions]);

    const loadData = () => { if(user) getActionsForLead(user.uid, leadName).then(setActions); };

    if (isLoading) {
        return (
            <div className="flex min-h-[50vh] items-center justify-center p-12">
                <LoaderCircle className="h-9 w-9 animate-spin text-[#0c6b53] dark:text-emerald-400" />
            </div>
        );
    }

    return (
        <>
            <div className="mx-auto flex w-full max-w-6xl flex-col space-y-6 px-4 py-6 sm:px-8 sm:py-8">
                <div>
                    <Link
                        href="/crm/plan"
                        className="inline-flex items-center gap-1 text-sm font-medium text-[#0c6b53] dark:text-emerald-400 transition-opacity hover:opacity-80"
                    >
                        <ChevronLeft className="h-4 w-4" />
                        Back to CRM
                    </Link>
                </div>

                <header className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex items-center gap-4">
                        <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-2 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
                            <Route className="h-7 w-7 text-[#0c6b53] dark:text-emerald-400" />
                        </div>
                        <div>
                            <h1 className="text-2xl sm:text-3xl font-bold font-headline tracking-tight text-slate-900 dark:text-slate-100 leading-tight">
                                Prospect Action Plan: {leadName}
                            </h1>
                            <p className="mt-1 text-sm sm:text-base text-slate-500 dark:text-slate-400">
                                Plan and track concrete next steps to win this client.
                            </p>
                        </div>
                    </div>
                    <Button
                        onClick={() => { setActionToEdit(null); setDialogTitle(''); setDialogDesc(''); setIsDialogOpen(true); }}
                        className="h-10 shrink-0 rounded-xl bg-[#0c6b53] hover:bg-[#095542] text-white px-4 font-medium shadow-xs"
                    >
                        <Plus className="mr-2 h-4 w-4" /> Add action
                    </Button>
                </header>

                <div className="flex-1 grid grid-cols-1 gap-6 md:grid-cols-3 items-start">
                    {(['To Do', 'In Progress', 'Done'] as Status[]).map(status => (
                        <ActionColumn
                            key={status}
                            title={status}
                            actions={actions.filter(a => a.status === status).sort((a, b) => a.position - b.position)}
                            moveCard={moveCard}
                            onDropCard={onDropCard}
                            onEditAction={(a) => { setActionToEdit(a); setDialogTitle(a.title); setDialogDesc(a.description || ''); setIsDialogOpen(true); }}
                            onDeleteAction={setActionToDelete}
                            onScheduleAction={handleScheduleAction}
                        />
                    ))}
                </div>
            </div>
            <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
                <DialogContent className="rounded-2xl">
                    <DialogHeader><DialogTitle>{actionToEdit ? 'Edit Action' : 'Add a New Action'}</DialogTitle></DialogHeader>
                    <div className="py-4 space-y-4">
                        <div className="space-y-2">
                            <Label htmlFor="action-title">Action Title</Label>
                            <Input id="action-title" value={dialogTitle} onChange={(e) => setDialogTitle(e.target.value)} className="h-10 rounded-xl" />
                        </div>
                        <div className="space-y-2">
                            <Label htmlFor="action-description">Description</Label>
                            <Textarea id="action-description" value={dialogDesc} onChange={(e) => setDialogDesc(e.target.value)} className="rounded-xl" />
                        </div>
                    </div>
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setIsDialogOpen(false)} className="rounded-xl">Cancel</Button>
                        <Button onClick={handleSaveAction} className="rounded-xl bg-[#0c6b53] hover:bg-[#095542] text-white">Save action</Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
            <AlertDialog open={!!actionToDelete} onOpenChange={() => setActionToDelete(null)}>
                <AlertDialogContent className="rounded-2xl">
                    <AlertDialogHeader><AlertDialogTitle>Are you sure?</AlertDialogTitle><AlertDialogDescription>Permanently delete "{actionToDelete?.title}"?</AlertDialogDescription></AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel className="rounded-xl">Cancel</AlertDialogCancel>
                        <AlertDialogAction onClick={handleConfirmDelete} className="rounded-xl bg-destructive hover:bg-destructive/90">Delete</AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </>
    );
}
