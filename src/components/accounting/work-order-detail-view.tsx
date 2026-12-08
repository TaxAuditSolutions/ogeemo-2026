'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { useRouter, useParams } from 'next/navigation';
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from '@/components/ui/card';
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { CustomCalendar } from '@/components/ui/custom-calendar';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import {
    LoaderCircle, ArrowLeft, Calendar, User, CheckCircle, FileDigit, Clock,
    PlayCircle, XCircle, Briefcase, FileText, MapPin, Plus, Trash2, RotateCcw
} from 'lucide-react';
import { format } from 'date-fns';
import { useAuth } from '@/context/auth-context';
import { useToast } from '@/hooks/use-toast';
import {
    getWorkOrderById,
    getWorkOrderLineItems,
    updateWorkOrderStatus,
    updateWorkOrderFields,
    updateWorkOrderWithLineItems,
    convertWorkOrderToInvoice,
    addJobVisit,
    updateJobVisit,
    getJobVisits,
    type WorkOrder,
    type WorkOrderLineItem,
    type WorkOrderStatus,
    type JobVisit,
} from '@/core/accounting-service';
import { getWorkers, type Worker } from '@/services/payroll-service';
import { getTimeLogs, type TimeLog } from '@/services/timelog-service';
import { addTask } from '@/services/project-service';
import { type Event as TaskEvent } from '@/types/calendar-types';
import { AccountingPageHeader } from './page-header';
import { cn, formatTime } from '@/lib/utils';
import { canMoveWorkOrder, isInvoiced } from '@/lib/work-orders';
import { areAllVisitsDone, shouldStartWorkOrderFromVisits } from '@/lib/work-order-visits';
import { calculateDocumentTotals } from '@/lib/document-totals';

const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(amount);
};

const statusConfig: Record<WorkOrderStatus, { label: string; color: string; icon: React.ElementType }> = {
    pending: { label: 'Pending', color: 'bg-yellow-100 text-yellow-800 border-yellow-200', icon: Clock },
    scheduled: { label: 'Scheduled', color: 'bg-blue-100 text-blue-800 border-blue-200', icon: Calendar },
    in_progress: { label: 'In Progress', color: 'bg-purple-100 text-purple-800 border-purple-200', icon: PlayCircle },
    completed: { label: 'Completed', color: 'bg-green-100 text-green-800 border-green-200', icon: CheckCircle },
    cancelled: { label: 'Cancelled', color: 'bg-red-100 text-red-800 border-red-200', icon: XCircle },
};

interface WorkOrderDetailViewProps {
    workOrderId?: string;
    onBack?: () => void;
    onBackDisabled?: boolean;
}

export function WorkOrderDetailView({ workOrderId: embeddedWorkOrderId, onBack, onBackDisabled = false }: WorkOrderDetailViewProps = {}) {
    const router = useRouter();
    const params = useParams();
    const workOrderId = embeddedWorkOrderId ?? (typeof params.id === 'string' ? params.id : '');
    const isEmbedded = Boolean(onBack);

    const [workOrder, setWorkOrder] = useState<WorkOrder | null>(null);
    const [lineItems, setLineItems] = useState<WorkOrderLineItem[]>([]);
    const [jobVisits, setJobVisits] = useState<JobVisit[]>([]);
    const [workOrderTimeLogs, setWorkOrderTimeLogs] = useState<TimeLog[]>([]);
    const [workers, setWorkers] = useState<Worker[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [isUpdating, setIsUpdating] = useState(false);
    const [isConverting, setIsConverting] = useState(false);
    const [scheduledDate, setScheduledDate] = useState<Date | undefined>(undefined);
    const [scheduledStartTime, setScheduledStartTime] = useState('09:00');
    const [scheduledEndTime, setScheduledEndTime] = useState('11:00');
    const [selectedEmployeeIds, setSelectedEmployeeIds] = useState<string[]>([]);
    const [visitStage, setVisitStage] = useState('');
    const [locationName, setLocationName] = useState('');
    const [accessNotes, setAccessNotes] = useState('');
    const [isCalendarOpen, setIsCalendarOpen] = useState(false);
    const [showScheduleForm, setShowScheduleForm] = useState(false);
    const [newItemDescription, setNewItemDescription] = useState('');
    const [newItemQuantity, setNewItemQuantity] = useState('1');
    const [newItemPrice, setNewItemPrice] = useState('');
    const [isSavingItems, setIsSavingItems] = useState(false);

    const { user, isEditor } = useAuth();
    const { toast } = useToast();

    const loadData = useCallback(async () => {
        if (!user || !workOrderId) {
            setIsLoading(false);
            return;
        }
        setIsLoading(true);
        setLoadError(null);
        try {
            const [wo, items, fetchedWorkers, visits, allLogs] = await Promise.all([
                getWorkOrderById(workOrderId),
                getWorkOrderLineItems(user.uid, workOrderId),
                getWorkers(user.uid).catch(() => []),
                getJobVisits(workOrderId),
                getTimeLogs(user.uid).catch(() => []),
            ]);
            setWorkOrder(wo);
            setLineItems(items);
            setWorkers(fetchedWorkers);
            setJobVisits(visits);
            setWorkOrderTimeLogs(allLogs.filter((l) => l.workOrderId === workOrderId));
            if (wo) {
                setScheduledDate(wo.scheduledDate ? new Date(wo.scheduledDate) : undefined);
                setSelectedEmployeeIds(wo.assignedEmployeeIds?.length ? wo.assignedEmployeeIds : (wo.assignedWorkerId ? [wo.assignedWorkerId] : []));
                setLocationName(wo.locationName || '');
                if (wo.scheduledStart) setScheduledStartTime(format(new Date(wo.scheduledStart), 'HH:mm'));
                if (wo.scheduledEnd) setScheduledEndTime(format(new Date(wo.scheduledEnd), 'HH:mm'));
            }
        } catch (error: any) {
            setLoadError(error.message || 'Could not load this work order.');
            toast({ variant: 'destructive', title: 'Load Failed', description: error.message });
        } finally {
            setIsLoading(false);
        }
    }, [user, workOrderId, toast]);

    useEffect(() => {
        loadData();
    }, [loadData]);

    const handleSchedule = async () => {
        if (!user || !workOrder || !scheduledDate) return;
        if (selectedEmployeeIds.length === 0) {
            toast({ variant: 'destructive', title: 'Assign employees', description: 'Schedule the visit with at least one employee.' });
            return;
        }
        const dateKey = format(scheduledDate, 'yyyy-MM-dd');
        const scheduledStart = new Date(`${dateKey}T${scheduledStartTime}`);
        const scheduledEnd = new Date(`${dateKey}T${scheduledEndTime}`);
        if (!Number.isFinite(scheduledStart.getTime()) || !Number.isFinite(scheduledEnd.getTime()) || scheduledEnd <= scheduledStart) {
            toast({ variant: 'destructive', title: 'Check the visit time', description: 'End time must be after start time.' });
            return;
        }
        setIsUpdating(true);
        try {
            const nextVisitNumber = jobVisits.length + 1;
            const baseTitle = workOrder.title || workOrder.companyName;
            const resolvedVisitTitle = visitStage.trim()
                ? `${baseTitle} — ${visitStage.trim()}`
                : nextVisitNumber > 1
                  ? `${baseTitle} — Visit #${nextVisitNumber}`
                  : baseTitle;

            const visit = await addJobVisit({
                orgId: workOrder.orgId || '',
                workOrderId: workOrder.id,
                contactId: workOrder.contactId,
                locationId: workOrder.locationId || null,
                locationName: locationName.trim() || null,
                title: resolvedVisitTitle,
                notes: workOrder.notes,
                accessNotes: accessNotes.trim(),
                status: 'scheduled',
                scheduledStart,
                scheduledEnd,
                assignedEmployeeIds: selectedEmployeeIds,
                crewId: null,
                calendarEventId: null,
                userId: user.uid,
            });
            const taskTitle =
                nextVisitNumber > 1 || visitStage.trim()
                    ? `${workOrder.workOrderNumber} (Visit #${nextVisitNumber}${visitStage.trim() ? `: ${visitStage.trim()}` : ''}) - ${workOrder.companyName}`
                    : `${workOrder.workOrderNumber} - ${workOrder.companyName}`;
            const taskData: Omit<TaskEvent, 'id'> = {
                title: taskTitle,
                description: workOrder.notes || `Work order scheduled for ${workOrder.companyName}`,
                start: scheduledStart,
                end: scheduledEnd,
                status: 'todo',
                position: 0,
                projectId: null,
                stepId: null,
                userId: user.uid,
                attendees: [],
                contactId: workOrder.contactId,
                workerId: selectedEmployeeIds[0] || undefined,
                isScheduled: true,
                isTodoItem: false,
                workOrderId: workOrder.id,
                jobVisitId: visit.id,
            };
            const task = await addTask(taskData);
            await updateJobVisit(visit.id, { calendarEventId: task.id });

            const activeVisits = [
                ...jobVisits.filter((v) => v.status !== 'cancelled' && v.status !== 'completed'),
                visit,
            ].sort((a, b) => new Date(a.scheduledStart).getTime() - new Date(b.scheduledStart).getTime());
            const primaryVisit = activeVisits[0] ?? visit;
            const mergedEmployeeIds = Array.from(
                new Set([
                    ...(workOrder.assignedEmployeeIds ?? []),
                    ...selectedEmployeeIds,
                ]),
            );
            const mergedEmployeeNames = workers
                .filter((w) => mergedEmployeeIds.includes(w.id))
                .map((w) => w.name);

            await updateWorkOrderFields(workOrder.id, {
                status: workOrder.status === 'pending' ? 'scheduled' : workOrder.status,
                scheduledDate: new Date(primaryVisit.scheduledStart),
                scheduledStart: new Date(primaryVisit.scheduledStart),
                scheduledEnd: new Date(primaryVisit.scheduledEnd),
                assignedWorkerId: mergedEmployeeIds[0] || null,
                assignedWorkerName: mergedEmployeeNames.join(', '),
                assignedEmployeeIds: mergedEmployeeIds,
                locationName: locationName.trim(),
            });

            setVisitStage('');
            setShowScheduleForm(false);
            toast({
                title: `Visit #${nextVisitNumber} Scheduled`,
                description: `Calendar task and job visit created for ${format(scheduledDate, 'PPP')}.`,
            });
            loadData();
        } catch (error: any) {
            toast({ variant: 'destructive', title: 'Schedule Failed', description: error.message });
        } finally {
            setIsUpdating(false);
        }
    };

    const handleUpdateVisitStatus = async (visit: JobVisit, nextStatus: 'in_progress' | 'completed' | 'cancelled') => {
        if (!user || !workOrder) return;
        setIsUpdating(true);
        try {
            const now = new Date();
            await updateJobVisit(visit.id, {
                status: nextStatus,
                ...(nextStatus === 'in_progress' ? { startedAt: now, arrivedAt: visit.arrivedAt || now } : {}),
                ...(nextStatus === 'completed' ? { completedAt: now, departedAt: now } : {}),
            });
            const updatedVisits = jobVisits.map((v) => (v.id === visit.id ? { ...v, status: nextStatus } : v));
            if (shouldStartWorkOrderFromVisits(workOrder.status, updatedVisits)) {
                await updateWorkOrderStatus(workOrder.id, 'in_progress', user.uid);
            }
            toast({
                title: `Visit ${nextStatus.replace(/_/g, ' ')}`,
                description: nextStatus === 'completed' && workOrder.status === 'in_progress' && areAllVisitsDone(updatedVisits)
                    ? 'All visits are done. Mark the work order as completed when you are ready.'
                    : `${visit.title} marked ${nextStatus.replace(/_/g, ' ')}.`,
            });
            await loadData();
        } catch (error: any) {
            toast({ variant: 'destructive', title: 'Could not update visit', description: error.message });
        } finally {
            setIsUpdating(false);
        }
    };

    const handleCancelWorkOrder = async () => {
        if (!user || !workOrder) return;
        setIsUpdating(true);
        try {
            await updateWorkOrderStatus(workOrder.id, 'cancelled', user.uid);
            toast({ title: 'Work Order Cancelled', description: 'This job has been marked as cancelled.' });
            loadData();
        } catch (error: any) {
            toast({ variant: 'destructive', title: 'Cancel Failed', description: error.message });
        } finally {
            setIsUpdating(false);
        }
    };

    const handleReopenWorkOrder = async () => {
        if (!user || !workOrder) return;
        setIsUpdating(true);
        try {
            await updateWorkOrderStatus(workOrder.id, 'pending', user.uid);
            toast({ title: 'Work Order Reopened', description: 'This job is back in Pending status and ready for dispatch.' });
            loadData();
        } catch (error: any) {
            toast({ variant: 'destructive', title: 'Reopen Failed', description: error.message });
        } finally {
            setIsUpdating(false);
        }
    };

    const saveUpdatedLineItems = async (nextItems: Omit<WorkOrderLineItem, 'id' | 'workOrderId' | 'userId'>[]) => {
        if (!user || !workOrder) return false;
        setIsSavingItems(true);
        try {
            const totals = calculateDocumentTotals(nextItems);
            await updateWorkOrderWithLineItems(
                workOrder.id,
                { totalAmount: totals.subtotal + totals.tax },
                nextItems,
                user.uid,
            );
            toast({ title: 'Line Items Updated', description: 'Work order totals have been recalculated.' });
            await loadData();
            return true;
        } catch (error: any) {
            toast({ variant: 'destructive', title: 'Could not update line items', description: error.message });
            return false;
        } finally {
            setIsSavingItems(false);
        }
    };

    const handleAddLineItem = async () => {
        if (!newItemDescription.trim()) {
            toast({ variant: 'destructive', title: 'Description required', description: 'Enter a service, labor, or material description.' });
            return;
        }
        const qty = Number(newItemQuantity) > 0 ? Number(newItemQuantity) : 1;
        const price = Number(newItemPrice) >= 0 ? Number(newItemPrice) : 0;
        const existingClean = lineItems.map(({ id: _id, workOrderId: _woId, userId: _uId, ...rest }) => rest);
        const nextItems = [
            ...existingClean,
            {
                description: newItemDescription.trim(),
                quantity: qty,
                price,
                totalAmount: qty * price,
                preTaxAmount: qty * price,
                taxAmount: 0,
                itemType: 'service' as const,
            },
        ];
        if (await saveUpdatedLineItems(nextItems)) {
            setNewItemDescription('');
            setNewItemQuantity('1');
            setNewItemPrice('');
        }
    };

    const handleRemoveLineItem = async (removeIdx: number) => {
        const existingClean = lineItems
            .filter((_, idx) => idx !== removeIdx)
            .map(({ id: _id, workOrderId: _woId, userId: _uId, ...rest }) => rest);
        await saveUpdatedLineItems(existingClean);
    };

    const handleAddTimeLogToLineItems = async (log: TimeLog) => {
        const hours = Math.max(0.25, Math.round((log.durationSeconds / 3600) * 100) / 100);
        const rate = log.billableRate && log.billableRate > 0 ? log.billableRate : 85;
        const existingClean = lineItems.map(({ id: _id, workOrderId: _woId, userId: _uId, ...rest }) => rest);
        const nextItems = [
            ...existingClean,
            {
                description: `Field Labor: ${log.workerName} (${format(new Date(log.startTime), 'MMM d, yyyy')}${log.location ? ` @ ${log.location}` : ''})`,
                quantity: hours,
                price: rate,
                totalAmount: hours * rate,
                preTaxAmount: hours * rate,
                taxAmount: 0,
                itemType: 'service' as const,
            },
        ];
        await saveUpdatedLineItems(nextItems);
    };

    const handleStartWork = async () => {
        if (!user || !workOrder) return;
        setIsUpdating(true);
        try {
            await updateWorkOrderStatus(workOrder.id, 'in_progress', user.uid);
            toast({ title: 'Work Started', description: 'Work order is now in progress.' });
            loadData();
        } catch (error: any) {
            toast({ variant: 'destructive', title: 'Update Failed', description: error.message });
        } finally {
            setIsUpdating(false);
        }
    };

    const handleComplete = async () => {
        if (!user || !workOrder) return;
        setIsUpdating(true);
        try {
            await updateWorkOrderStatus(workOrder.id, 'completed', user.uid);
            toast({ title: 'Work Completed', description: 'Work order has been marked as completed.' });
            loadData();
        } catch (error: any) {
            toast({ variant: 'destructive', title: 'Update Failed', description: error.message });
        } finally {
            setIsUpdating(false);
        }
    };

    const handleConvertToInvoice = async () => {
        if (!user || !workOrder) return;
        setIsConverting(true);
        try {
            const invoice = await convertWorkOrderToInvoice(workOrder.id, user.uid);
            toast({ title: 'Invoice Created', description: `Invoice ${invoice.invoiceNumber} created — opening it for review.` });
            localStorage.setItem('editInvoiceId', invoice.id);
            router.push('/accounting/invoices/create');
        } catch (error: any) {
            toast({ variant: 'destructive', title: 'Conversion Failed', description: error.message });
        } finally {
            setIsConverting(false);
        }
    };

    if (isLoading) {
        return (
            <div className={cn("flex w-full flex-col items-center justify-center gap-4", isEmbedded ? "min-h-48" : "h-screen")}>
                <LoaderCircle className="h-10 w-10 animate-spin text-primary" />
                {onBack && (
                    <Button variant="outline" onClick={onBack} disabled={isUpdating || isSavingItems || isConverting || onBackDisabled}>
                        <ArrowLeft className="mr-2 h-4 w-4" /> Back to Jobs
                    </Button>
                )}
            </div>
        );
    }

    if (loadError || !workOrder) {
        return (
            <div className="p-6 text-center">
                <p className="text-muted-foreground">{loadError || 'Work order not found.'}</p>
                {loadError && <Button variant="outline" className="mt-4 mr-2" onClick={() => void loadData()}>Retry</Button>}
                <Button variant="outline" className="mt-4" onClick={onBack ?? (() => router.push('/accounting/work-orders'))} disabled={onBackDisabled}>
                    <ArrowLeft className="mr-2 h-4 w-4" /> {isEmbedded ? 'Back to Jobs' : 'Back to Work Orders'}
                </Button>
            </div>
        );
    }

    const config = statusConfig[workOrder.status];
    const StatusIcon = config.icon;
    const { subtotal, tax } = calculateDocumentTotals(lineItems);
    const activeVisits = jobVisits.filter((v) => v.status !== 'cancelled' && v.status !== 'completed');
    const nextVisit = activeVisits[0];
    const visitEmployeeNames = Array.from(new Set(
        jobVisits
            .filter((v) => v.status !== 'cancelled')
            .flatMap((v) => v.assignedEmployeeIds)
            .map((id) => workers.find((w) => w.id === id)?.name)
            .filter(Boolean) as string[],
    ));
    const assignedEmployeesLabel = visitEmployeeNames.length > 0 ? visitEmployeeNames.join(', ') : (workOrder.assignedWorkerName || 'Unassigned');
    const allVisitsDone = areAllVisitsDone(jobVisits);

    return (
        <div className={cn("space-y-6 max-w-6xl mx-auto", !isEmbedded && "p-4 sm:p-6")}>
            {!isEmbedded && <AccountingPageHeader pageTitle={`Work Order ${workOrder.workOrderNumber}`} />}
            <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                    <Button variant="outline" size="sm" onClick={onBack ?? (() => router.push('/accounting/work-orders'))} disabled={isUpdating || isSavingItems || isConverting || onBackDisabled}>
                        <ArrowLeft className="mr-2 h-4 w-4" /> {isEmbedded ? 'Back to Jobs' : 'Back to Work Orders'}
                    </Button>
                    {!isEmbedded && (<>
                    <Button variant="outline" size="sm" onClick={() => router.push('/field-operations')}>
                        <MapPin className="mr-2 h-4 w-4" /> Field Operations Hub
                    </Button>
                    <Button variant="outline" size="sm" onClick={() => router.push('/field-operations/dispatch')}>
                        Dispatch Board
                    </Button>
                    <Button variant="outline" size="sm" onClick={() => router.push('/accounting/quotes')}>
                        <FileText className="mr-2 h-4 w-4" /> Quote Manager
                    </Button>
                    {workOrder.quoteId && (
                        <Button variant="outline" size="sm" onClick={() => router.push(`/accounting/quotes/${workOrder.quoteId}/tracking`)}>
                            Quote Tracking
                        </Button>
                    )}
                    </>)}
                </div>
                <Badge variant="outline" className={cn(config.color, 'text-sm px-3 py-1')}>
                    <StatusIcon className="h-4 w-4 mr-2" />
                    {config.label}
                </Badge>
            </div>

            {isEmbedded && !isEditor && <p className="text-sm text-muted-foreground">Your access is read-only. Ask an administrator if you need to make changes.</p>}
            <fieldset disabled={(isEmbedded && !isEditor) || onBackDisabled} className="min-w-0">
            <div className={cn("grid grid-cols-1 gap-6", !isEmbedded && "lg:grid-cols-3")}>
                <div className={cn("space-y-6", !isEmbedded && "lg:col-span-2")}>
                    <Card className="shadow-lg">
                        <CardHeader className="bg-primary/5 border-b">
                            <div className="flex justify-between items-start">
                                <div>
                                    <CardTitle className="text-2xl">{workOrder.workOrderNumber}</CardTitle>
                                    <CardDescription className="text-lg font-medium text-foreground mt-1">
                                        {workOrder.title ? `${workOrder.title} — ${workOrder.companyName}` : workOrder.companyName}
                                    </CardDescription>
                                </div>
                                <div className="text-right">
                                    <p className="text-sm text-muted-foreground">Total Amount</p>
                                    <p className="text-2xl font-bold font-mono text-primary">{formatCurrency(workOrder.totalAmount)}</p>
                                </div>
                            </div>
                        </CardHeader>
                        <CardContent className="pt-6">
                            <div className="grid grid-cols-2 gap-4 mb-6">
                                <div>
                                    <p className="text-xs font-bold uppercase text-muted-foreground mb-1">Created</p>
                                    <p className="text-sm">{workOrder.createdAt ? format(new Date(workOrder.createdAt), 'PPP') : '—'}</p>
                                </div>
                                <div>
                                    <p className="text-xs font-bold uppercase text-muted-foreground mb-1">Next Visit</p>
                                    <p className="text-sm">
                                        {nextVisit
                                            ? `${format(new Date(nextVisit.scheduledStart), 'PPP p')} – ${format(new Date(nextVisit.scheduledEnd), 'p')}`
                                            : workOrder.scheduledStart
                                                ? `${format(new Date(workOrder.scheduledStart), 'PPP p')}${workOrder.scheduledEnd ? ` – ${format(new Date(workOrder.scheduledEnd), 'p')}` : ''}`
                                                : 'Not scheduled'}
                                    </p>
                                </div>
                                <div>
                                    <p className="text-xs font-bold uppercase text-muted-foreground mb-1">Assigned Employee/s</p>
                                    <p className="text-sm">{assignedEmployeesLabel}</p>
                                </div>
                                <div>
                                    <p className="text-xs font-bold uppercase text-muted-foreground mb-1">Work Location</p>
                                    <p className="text-sm">{workOrder.locationName || 'Not set'}</p>
                                </div>
                                <div>
                                    <p className="text-xs font-bold uppercase text-muted-foreground mb-1">Completed</p>
                                    <p className="text-sm">{workOrder.completedDate ? format(new Date(workOrder.completedDate), 'PPP') : '—'}</p>
                                </div>
                            </div>

                            {workOrder.notes && (
                                <div className="mb-6">
                                    <p className="text-xs font-bold uppercase text-muted-foreground mb-1">Notes</p>
                                    <p className="text-sm text-muted-foreground whitespace-pre-wrap">{workOrder.notes}</p>
                                </div>
                            )}

                            <Separator className="my-4" />

                            <h3 className="font-bold text-lg mb-3">Line Items</h3>
                            <Table>
                                <TableHeader>
                                    <TableRow>
                                        <TableHead>Description</TableHead>
                                        <TableHead className="text-center">Qty</TableHead>
                                        <TableHead className="text-right">Price</TableHead>
                                        <TableHead className="text-right">Total</TableHead>
                                        {!isInvoiced(workOrder) && <TableHead className="w-12" />}
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {lineItems.length > 0 ? lineItems.map((item, idx) => (
                                        <TableRow key={item.id || idx}>
                                            <TableCell className="font-medium">{item.description}</TableCell>
                                            <TableCell className="text-center">{item.quantity}</TableCell>
                                            <TableCell className="text-right font-mono">{formatCurrency(item.price)}</TableCell>
                                            <TableCell className="text-right font-mono font-bold">{formatCurrency(item.quantity * item.price)}</TableCell>
                                            {!isInvoiced(workOrder) && (
                                                <TableCell className="text-right">
                                                    <Button
                                                        variant="ghost"
                                                        size="icon"
                                                        className="h-7 w-7 text-muted-foreground hover:text-destructive"
                                                        onClick={() => handleRemoveLineItem(idx)}
                                                        disabled={isSavingItems}
                                                    >
                                                        <Trash2 className="h-3.5 w-3.5" />
                                                    </Button>
                                                </TableCell>
                                            )}
                                        </TableRow>
                                    )) : (
                                        <TableRow>
                                            <TableCell colSpan={!isInvoiced(workOrder) ? 5 : 4} className="text-center text-muted-foreground italic py-6">
                                                No line items yet. Add services, labor, or materials below.
                                            </TableCell>
                                        </TableRow>
                                    )}
                                </TableBody>
                            </Table>

                            {!isInvoiced(workOrder) && workOrder.status !== 'cancelled' && (
                                <div className="mt-4 rounded-lg border bg-muted/20 p-3 space-y-3">
                                    <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Add Service, Labor, or Material Line Item</p>
                                    <div className="grid gap-2 sm:grid-cols-12">
                                        <div className="sm:col-span-6">
                                            <Input
                                                placeholder="Description (e.g. On-site repair, replacement valve)"
                                                value={newItemDescription}
                                                onChange={(e) => setNewItemDescription(e.target.value)}
                                            />
                                        </div>
                                        <div className="sm:col-span-2">
                                            <Input
                                                type="number"
                                                min="0.25"
                                                step="0.25"
                                                placeholder="Qty"
                                                value={newItemQuantity}
                                                onChange={(e) => setNewItemQuantity(e.target.value)}
                                            />
                                        </div>
                                        <div className="sm:col-span-2">
                                            <Input
                                                type="number"
                                                min="0"
                                                step="0.01"
                                                placeholder="Price ($)"
                                                value={newItemPrice}
                                                onChange={(e) => setNewItemPrice(e.target.value)}
                                            />
                                        </div>
                                        <div className="sm:col-span-2">
                                            <Button
                                                type="button"
                                                size="sm"
                                                className="w-full h-10"
                                                onClick={handleAddLineItem}
                                                disabled={isSavingItems}
                                            >
                                                {isSavingItems ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Plus className="mr-1 h-4 w-4" />}
                                                Add
                                            </Button>
                                        </div>
                                    </div>
                                </div>
                            )}

                            <div className="flex justify-end mt-4">
                                <div className="w-full max-w-xs space-y-2">
                                    <div className="flex justify-between text-sm">
                                        <span className="text-muted-foreground">Subtotal:</span>
                                        <span className="font-mono">{formatCurrency(subtotal)}</span>
                                    </div>
                                    <div className="flex justify-between text-sm">
                                        <span className="text-muted-foreground">Tax:</span>
                                        <span className="font-mono">{formatCurrency(tax)}</span>
                                    </div>
                                    <Separator />
                                    <div className="flex justify-between font-bold text-lg">
                                        <span>Total:</span>
                                        <span className="font-mono text-primary">{formatCurrency(subtotal + tax)}</span>
                                    </div>
                                </div>
                            </div>
                        </CardContent>
                    </Card>
                    <Card className="shadow-lg">
                        <CardHeader className="bg-primary/5 border-b flex flex-row items-center justify-between gap-2">
                            <div>
                                <CardTitle className="text-base">
                                    Job Visits {jobVisits.length > 0 ? `(${jobVisits.length})` : ''}
                                </CardTitle>
                                <CardDescription>Scheduled work windows and assigned employees for this job.</CardDescription>
                            </div>
                            {workOrder.status !== 'completed' && workOrder.status !== 'cancelled' && (
                                <Button
                                    variant="outline"
                                    size="sm"
                                    onClick={() => setShowScheduleForm(true)}
                                    disabled={isUpdating}
                                >
                                    <Plus className="mr-1.5 h-3.5 w-3.5" />
                                    {jobVisits.length > 0 ? 'Add Another Visit' : 'Schedule First Visit'}
                                </Button>
                            )}
                        </CardHeader>
                        <CardContent className="pt-4">
                            {jobVisits.length === 0 ? (
                                <p className="text-sm text-muted-foreground">No job visits have been created yet. Schedule the first visit to assign employees and add it to the calendar.</p>
                            ) : (
                                <div className="space-y-3">
                                    {jobVisits.map((visit, idx) => (
                                        <div key={visit.id} className="rounded-md border p-3 space-y-2">
                                            <div className="flex flex-wrap items-start justify-between gap-3">
                                                <div>
                                                    <div className="flex items-center gap-2">
                                                        <Badge variant="secondary" className="text-[11px] font-bold">
                                                            Visit #{idx + 1}
                                                        </Badge>
                                                        <p className="font-medium">{visit.title}</p>
                                                    </div>
                                                    <p className="mt-1 text-xs text-muted-foreground">
                                                        {format(new Date(visit.scheduledStart), 'PPP p')} – {format(new Date(visit.scheduledEnd), 'p')}
                                                    </p>
                                                </div>
                                                <Badge variant="outline" className="capitalize">
                                                    {visit.status.replace(/_/g, ' ')}
                                                </Badge>
                                            </div>
                                            {visit.locationName && <p className="text-sm text-muted-foreground">Location: {visit.locationName}</p>}
                                            {visit.accessNotes && <p className="text-xs text-muted-foreground">Access: {visit.accessNotes}</p>}
                                            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                                                <p className="text-xs text-muted-foreground">
                                                    {visit.assignedEmployeeIds.length > 0
                                                        ? visit.assignedEmployeeIds
                                                              .map((id) => workers.find((w) => w.id === id)?.name)
                                                              .filter(Boolean)
                                                              .join(', ') || `${visit.assignedEmployeeIds.length} employee(s) assigned`
                                                        : 'Unassigned'}
                                                </p>
                                                {visit.status !== 'completed' && visit.status !== 'cancelled' && (
                                                    <div className="flex items-center gap-1.5">
                                                        {visit.status !== 'in_progress' && (
                                                            <Button
                                                                variant="outline"
                                                                size="sm"
                                                                className="h-7 px-2 text-xs"
                                                                onClick={() => handleUpdateVisitStatus(visit, 'in_progress')}
                                                                disabled={isUpdating}
                                                            >
                                                                Start Visit
                                                            </Button>
                                                        )}
                                                        <Button
                                                            variant="outline"
                                                            size="sm"
                                                            className="h-7 px-2 text-xs text-green-700 border-green-200 hover:bg-green-50"
                                                            onClick={() => handleUpdateVisitStatus(visit, 'completed')}
                                                            disabled={isUpdating}
                                                        >
                                                            Mark Visit Done
                                                        </Button>
                                                        <Button
                                                            variant="ghost"
                                                            size="sm"
                                                            className="h-7 px-2 text-xs text-muted-foreground hover:text-destructive"
                                                            onClick={() => handleUpdateVisitStatus(visit, 'cancelled')}
                                                            disabled={isUpdating}
                                                        >
                                                            Cancel
                                                        </Button>
                                                    </div>
                                                )}
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </CardContent>
                    </Card>
                    <Dialog open={showScheduleForm} onOpenChange={(open) => { if (!isUpdating) setShowScheduleForm(open); }}>
                        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
                            <DialogHeader>
                                <DialogTitle>{`Schedule Visit #${jobVisits.length + 1}`}</DialogTitle>
                                <DialogDescription>Pick a date, time and crew. A calendar task is created for the visit.</DialogDescription>
                            </DialogHeader>
                            <div className="space-y-3">
                                {jobVisits.length > 0 && (
                                    <div>
                                        <label className="text-xs font-medium text-muted-foreground block mb-1" htmlFor="work-order-visit-stage">
                                            Visit Stage / Purpose (Optional)
                                        </label>
                                        <Input
                                            id="work-order-visit-stage"
                                            value={visitStage}
                                            onChange={(e) => setVisitStage(e.target.value)}
                                            placeholder={`e.g. Day ${jobVisits.length + 1} Installation, Follow-up, Final Inspection`}
                                        />
                                    </div>
                                )}
                                <Popover open={isCalendarOpen} onOpenChange={setIsCalendarOpen}>
                                    <PopoverTrigger asChild>
                                        <Button variant="outline" className="w-full justify-start">
                                            <Calendar className="mr-2 h-4 w-4" />
                                            {scheduledDate ? format(scheduledDate, 'PPP') : 'Pick a date'}
                                        </Button>
                                    </PopoverTrigger>
                                    <PopoverContent className="w-auto p-0">
                                        <CustomCalendar
                                            mode="single"
                                            selected={scheduledDate}
                                            onSelect={(date) => {
                                                if (date) {
                                                    setScheduledDate(date);
                                                    setIsCalendarOpen(false);
                                                }
                                            }}
                                            initialFocus
                                        />
                                    </PopoverContent>
                                </Popover>
                                <div className="grid grid-cols-2 gap-2">
                                    <div>
                                        <label className="text-sm font-bold mb-2 block" htmlFor="work-order-start">Start time</label>
                                        <Input id="work-order-start" type="time" value={scheduledStartTime} onChange={(event) => setScheduledStartTime(event.target.value)} />
                                    </div>
                                    <div>
                                        <label className="text-sm font-bold mb-2 block" htmlFor="work-order-end">End time</label>
                                        <Input id="work-order-end" type="time" value={scheduledEndTime} onChange={(event) => setScheduledEndTime(event.target.value)} />
                                    </div>
                                </div>
                                <div>
                                    <label className="text-sm font-bold mb-2 block" htmlFor="work-order-location">Work location</label>
                                    <Input id="work-order-location" value={locationName} onChange={(event) => setLocationName(event.target.value)} placeholder="Street address or site name" />
                                </div>
                                <div>
                                    <label className="text-sm font-bold mb-2 block" htmlFor="work-order-access">Access / site instructions</label>
                                    <Textarea id="work-order-access" value={accessNotes} onChange={(event) => setAccessNotes(event.target.value)} placeholder="Gate code, parking, key, contact, and safety notes" rows={3} />
                                </div>
                                <div>
                                    <label className="text-sm font-bold flex items-center gap-2 mb-2">
                                        <User className="h-4 w-4" /> Assign Employees
                                    </label>
                                    {workers.length === 0 ? (
                                        <p className="rounded-md border p-3 text-sm text-muted-foreground">No employees are configured yet.</p>
                                    ) : (
                                        <div className="space-y-2">
                                            {workers.map(employee => (
                                                <label key={employee.id} className="flex items-center gap-2 rounded-md border p-2 text-sm">
                                                    <Checkbox
                                                        checked={selectedEmployeeIds.includes(employee.id)}
                                                        onCheckedChange={(checked) => setSelectedEmployeeIds(current => checked ? [...current, employee.id] : current.filter(id => id !== employee.id))}
                                                    />
                                                    <span>{employee.name}{employee.employeeNumber ? ` (${employee.employeeNumber})` : ''}</span>
                                                </label>
                                            ))}
                                        </div>
                                    )}
                                </div>
                                <div className="flex flex-col gap-2">
                                    <Button className="w-full" onClick={handleSchedule} disabled={!scheduledDate || isUpdating}>
                                        {isUpdating ? <LoaderCircle className="mr-2 h-4 w-4 animate-spin" /> : <Calendar className="mr-2 h-4 w-4" />}
                                        {workOrder.status === 'pending' ? 'Schedule & Create Calendar Task' : 'Save Visit & Update Schedule'}
                                    </Button>
                                    <Button variant="ghost" size="sm" onClick={() => setShowScheduleForm(false)} disabled={isUpdating}>
                                        Cancel
                                    </Button>
                                </div>
                            </div>
                        </DialogContent>
                    </Dialog>
                    <Card className="shadow-lg">
                        <CardHeader className="bg-primary/5 border-b">
                            <CardTitle className="text-base">Recorded Field Time Logs</CardTitle>
                            <CardDescription>Clocked sessions from the Field App or Time Log linked to this work order.</CardDescription>
                        </CardHeader>
                        <CardContent className="pt-4">
                            {workOrderTimeLogs.length === 0 ? (
                                <p className="text-sm text-muted-foreground">No field time sessions have been logged for this job yet.</p>
                            ) : (
                                <div className="space-y-3">
                                    {workOrderTimeLogs.map((log) => (
                                        <div key={log.id} className="flex flex-wrap items-center justify-between gap-3 rounded-md border p-3">
                                            <div>
                                                <p className="font-medium text-sm">{log.workerName} — {formatTime(log.durationSeconds)}</p>
                                                <p className="text-xs text-muted-foreground">
                                                    {format(new Date(log.startTime), 'PPP p')} – {format(new Date(log.endTime), 'p')}
                                                    {log.location ? ` · ${log.location}` : ''}
                                                </p>
                                                {log.notes && <p className="mt-1 text-xs text-muted-foreground">{log.notes}</p>}
                                            </div>
                                            {!isInvoiced(workOrder) && workOrder.status !== 'cancelled' && (
                                                <Button
                                                    variant="outline"
                                                    size="sm"
                                                    onClick={() => handleAddTimeLogToLineItems(log)}
                                                    disabled={isSavingItems}
                                                >
                                                    <Plus className="mr-1.5 h-3.5 w-3.5" /> Add to Line Items
                                                </Button>
                                            )}
                                        </div>
                                    ))}
                                </div>
                            )}
                        </CardContent>
                    </Card>
                </div>

                <div className="space-y-4">
                    <Card className="shadow-lg">
                        <CardHeader className="bg-primary/5 border-b">
                            <CardTitle className="text-base">Status</CardTitle>
                        </CardHeader>
                        <CardContent className="space-y-4">
                            {workOrder.status === 'pending' && (
                                <Button
                                    className="w-full"
                                    onClick={() => setShowScheduleForm(true)}
                                    disabled={isUpdating}
                                >
                                    <Calendar className="mr-2 h-4 w-4" />
                                    Schedule First Visit
                                </Button>
                            )}

                            {workOrder.status === 'scheduled' && (
                                <Button
                                    className="w-full"
                                    variant="default"
                                    onClick={handleStartWork}
                                    disabled={isUpdating}
                                >
                                    {isUpdating ? <LoaderCircle className="mr-2 h-4 w-4 animate-spin" /> : <PlayCircle className="mr-2 h-4 w-4" />}
                                    Start Work
                                </Button>
                            )}

                            {workOrder.status === 'in_progress' && allVisitsDone && (
                                <p className="rounded-md border border-green-200 bg-green-50 p-3 text-sm text-green-900">
                                    All visits are done. You can mark this work order completed.
                                </p>
                            )}

                            {workOrder.status === 'in_progress' && (
                                <Button
                                    className="w-full"
                                    variant="default"
                                    onClick={handleComplete}
                                    disabled={isUpdating}
                                >
                                    {isUpdating ? <LoaderCircle className="mr-2 h-4 w-4 animate-spin" /> : <CheckCircle className="mr-2 h-4 w-4" />}
                                    Mark as Completed
                                </Button>
                            )}

                            {canMoveWorkOrder(workOrder.status, 'cancelled') && (
                                <Button
                                    variant="outline"
                                    className="w-full text-destructive hover:text-destructive"
                                    onClick={handleCancelWorkOrder}
                                    disabled={isUpdating}
                                >
                                    <XCircle className="mr-2 h-4 w-4" />
                                    Cancel Work Order
                                </Button>
                            )}

                            {workOrder.status === 'cancelled' && (
                                <Button
                                    variant="outline"
                                    className="w-full"
                                    onClick={handleReopenWorkOrder}
                                    disabled={isUpdating}
                                >
                                    <RotateCcw className="mr-2 h-4 w-4" />
                                    Reopen Work Order
                                </Button>
                            )}

                            {workOrder.status === 'completed' && isInvoiced(workOrder) && (
                                <p className="rounded-md border border-purple-200 bg-purple-50 p-3 text-sm text-purple-900">
                                    Invoiced as <strong>{workOrder.invoiceNumber}</strong>. Open it from Accounts Receivable.
                                </p>
                            )}

                            {workOrder.status === 'completed' && !isInvoiced(workOrder) && (
                                <Button
                                    className="w-full"
                                    variant="default"
                                    onClick={handleConvertToInvoice}
                                    disabled={isConverting}
                                >
                                    {isConverting ? <LoaderCircle className="mr-2 h-4 w-4 animate-spin" /> : <FileDigit className="mr-2 h-4 w-4" />}
                                    Convert to Invoice
                                </Button>
                            )}

                            <div className="pt-4 border-t">
                                <h4 className="text-xs font-bold uppercase text-muted-foreground mb-3">Status Timeline</h4>
                                <div className="space-y-2">
                                    {(['pending', 'scheduled', 'in_progress', 'completed'] as WorkOrderStatus[]).map((s, idx) => {
                                        const isActive = workOrder.status === s;
                                        const isPast = ['pending', 'scheduled', 'in_progress', 'completed'].indexOf(workOrder.status) > idx;
                                        const sConfig = statusConfig[s];
                                        const SIcon = sConfig.icon;
                                        return (
                                            <div key={s} className={cn('flex items-center gap-2 text-sm', isActive ? 'font-bold' : isPast ? 'text-muted-foreground' : 'text-muted-foreground/40')}>
                                                <SIcon className={cn('h-4 w-4', isActive ? 'text-primary' : '')} />
                                                {sConfig.label}
                                                {isActive && <Badge variant="outline" className="ml-auto text-xs">Current</Badge>}
                                                {isPast && <CheckCircle className="h-3 w-3 ml-auto text-green-500" />}
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>
                        </CardContent>
                    </Card>

                    {workOrder.quoteId && (
                        <Card>
                            <CardHeader className="bg-primary/5 border-b">
                                <CardTitle className="text-base">Source Quote</CardTitle>
                            </CardHeader>
                            <CardContent className="space-y-3">
                                {(workOrder.sourceQuoteNumber || workOrder.customId) && (
                                    <div className="space-y-1 text-sm">
                                        {workOrder.sourceQuoteNumber && (
                                            <p><span className="font-medium text-muted-foreground">Quote #:</span> {workOrder.sourceQuoteNumber}</p>
                                        )}
                                        {workOrder.customId && (
                                            <p><span className="font-medium text-muted-foreground">Custom ID:</span> {workOrder.customId}</p>
                                        )}
                                    </div>
                                )}
                                <Button
                                    variant="outline"
                                    size="sm"
                                    className="w-full"
                                    onClick={() => router.push('/accounting/quotes')}
                                >
                                    <Briefcase className="mr-2 h-4 w-4" /> View Quote
                                </Button>
                            </CardContent>
                        </Card>
                    )}
                </div>
            </div>
            </fieldset>
        </div>
    );
}