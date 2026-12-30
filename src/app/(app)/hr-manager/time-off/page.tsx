'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { Button } from '@/components/ui/button';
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
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Dialog,
  DialogContent,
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
} from '@/components/ui/alert-dialog';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { CustomCalendar } from '@/components/ui/custom-calendar';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  Plus,
  MoreVertical,
  Check,
  ThumbsUp,
  ThumbsDown,
  LoaderCircle,
  ChevronsUpDown,
  CalendarIcon,
  Pencil,
} from 'lucide-react';
import { format, addDays, startOfDay, parseISO } from 'date-fns';
import { useAuth } from '@/context/auth-context';
import { useToast } from '@/hooks/use-toast';
import { getWorkers, type Worker } from '@/services/payroll-service';
import { getLeaveRequests, addLeaveRequest, updateLeaveRequest, type LeaveRequest } from '@/services/leave-service';
import { addTask } from '@/services/project-service';
import { HrPageHeader } from '@/components/hr/page-header';
import { OgeemoIcon } from '@/components/icons/ogeemo-icons';
import { cn } from '@/lib/utils';

const LeaveTypeTag = ({ type }: { type: string }) => {
  const colorMap: Record<string, string> = {
    Vacation: 'bg-sky-50 text-sky-700 dark:bg-sky-950/50 dark:text-sky-300',
    Sick: 'bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300',
    Personal: 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/50 dark:text-indigo-300',
    Unpaid: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
  };
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium capitalize',
        colorMap[type] || 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
      )}
    >
      {type}
    </span>
  );
};

const StatusTag = ({ status }: { status: string }) => {
  const colorMap: Record<string, string> = {
    Pending: 'bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300',
    Approved: 'bg-[#e6f4ee] text-[#0c6b53] dark:bg-emerald-950/60 dark:text-emerald-300',
    Denied: 'bg-red-50 text-red-700 dark:bg-red-950/50 dark:text-red-300',
  };
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium capitalize',
        colorMap[status] || 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
      )}
    >
      {status}
    </span>
  );
};

export default function TimeOffPage() {
  const [requests, setRequests] = useState<LeaveRequest[]>([]);
  const [workers, setWorkers] = useState<Worker[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [requestToEdit, setRequestToEdit] = useState<LeaveRequest | null>(null);
  const [formData, setFormData] = useState<Partial<LeaveRequest>>({ leaveType: 'Vacation', status: 'Pending' });
  const [isWorkerPopoverOpen, setIsWorkerPopoverOpen] = useState(false);
  const [startDate, setStartDate] = useState<Date | undefined>();
  const [endDate, setEndDate] = useState<Date | undefined>();
  const [isStartPopoverOpen, setIsStartPopoverOpen] = useState(false);
  const [isEndPopoverOpen, setIsEndPopoverOpen] = useState(false);

  const [requestToUpdateStatus, setRequestToUpdateStatus] = useState<{
    request: LeaveRequest;
    newStatus: 'Approved' | 'Denied';
  } | null>(null);
  const [adminNotes, setAdminNotes] = useState('');

  const { user } = useAuth();
  const { toast } = useToast();

  const loadData = useCallback(async () => {
    if (!user) {
      setIsLoading(false);
      return;
    }
    setIsLoading(true);
    try {
      const [fetchedRequests, fetchedWorkers] = await Promise.all([
        getLeaveRequests(user.uid),
        getWorkers(user.uid),
      ]);
      setRequests(fetchedRequests);
      setWorkers(fetchedWorkers);
    } catch (error: any) {
      toast({ variant: 'destructive', title: 'Failed to load data', description: error.message });
    } finally {
      setIsLoading(false);
    }
  }, [user, toast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const { pendingRequests, requestHistory } = useMemo(() => {
    const pending = requests.filter(r => r.status === 'Pending');
    const history = requests.filter(r => r.status !== 'Pending');
    return { pendingRequests: pending, requestHistory: history };
  }, [requests]);

  const handleOpenForm = (request: LeaveRequest | null = null) => {
    setRequestToEdit(request);
    if (request) {
      setFormData({
        workerId: request.workerId,
        leaveType: request.leaveType,
        reason: request.reason,
      });
      setStartDate(parseISO(request.startDate));
      setEndDate(parseISO(request.endDate));
    } else {
      setFormData({ leaveType: 'Vacation', status: 'Pending' });
      setStartDate(undefined);
      setEndDate(undefined);
    }
    setIsFormOpen(true);
  };

  const handleSaveRequest = async () => {
    if (!user || !formData.workerId || !startDate || !endDate) {
      toast({
        variant: 'destructive',
        title: 'Missing Information',
        description: 'Please select an employee and both start and end dates.',
      });
      return;
    }
    if (endDate < startDate) {
      toast({
        variant: 'destructive',
        title: 'Invalid Dates',
        description: 'End date cannot be before the start date.',
      });
      return;
    }

    const worker = workers.find(w => w.id === formData.workerId);
    if (!worker) {
      toast({
        variant: 'destructive',
        title: 'Invalid Employee',
        description: 'Selected employee could not be found.',
      });
      return;
    }

    try {
      if (requestToEdit) {
        const updatedData: Partial<LeaveRequest> = {
          leaveType: formData.leaveType || 'Personal',
          startDate: format(startDate, 'yyyy-MM-dd'),
          endDate: format(endDate, 'yyyy-MM-dd'),
          reason: formData.reason || '',
        };
        await updateLeaveRequest(requestToEdit.id, updatedData);
        setRequests(prev => prev.map(r => (r.id === requestToEdit.id ? ({ ...r, ...updatedData } as LeaveRequest) : r)));
        toast({ title: 'Request Updated' });
      } else {
        const newRequestData: Omit<LeaveRequest, 'id'> = {
          userId: user.uid,
          workerId: worker.id,
          workerName: worker.name,
          leaveType: formData.leaveType || 'Personal',
          startDate: format(startDate, 'yyyy-MM-dd'),
          endDate: format(endDate, 'yyyy-MM-dd'),
          reason: formData.reason || '',
          status: 'Pending',
        };
        const newRequest = await addLeaveRequest(newRequestData);
        setRequests(prev => [newRequest, ...prev]);
        toast({ title: 'Request Submitted' });
      }
      setIsFormOpen(false);
    } catch (error: any) {
      toast({ variant: 'destructive', title: 'Save Failed', description: error.message });
    }
  };

  const handleUpdateStatus = async () => {
    if (!requestToUpdateStatus || !user) return;

    try {
      const { request, newStatus } = requestToUpdateStatus;

      const updateData: Partial<LeaveRequest> = {
        status: newStatus,
        adminNotes,
        approverId: user.uid,
        approverName: user.displayName || user.email || 'Admin',
      };

      await updateLeaveRequest(request.id, updateData);

      if (newStatus === 'Approved') {
        const calendarEventData = {
          title: `${request.leaveType}: ${request.workerName}`,
          start: startOfDay(new Date(request.startDate)),
          end: startOfDay(addDays(new Date(request.endDate), 1)),
          status: 'done' as const,
          isScheduled: true,
          isBillable: false,
          workerId: request.workerId,
          userId: user.uid,
          position: 0,
          description: `Approved time off. Reason: ${request.reason || 'N/A'}`,
        };
        await addTask(calendarEventData);
      }

      setRequests(prev => prev.map(r => (r.id === request.id ? ({ ...r, ...updateData } as LeaveRequest) : r)));
      toast({ title: 'Request Updated', description: `The request has been ${newStatus.toLowerCase()}.` });
    } catch (error: any) {
      toast({ variant: 'destructive', title: 'Update Failed', description: error.message });
    } finally {
      setRequestToUpdateStatus(null);
      setAdminNotes('');
    }
  };

  return (
    <>
      <div className="mx-auto w-full max-w-6xl space-y-6 px-4 py-6 sm:px-8 sm:py-8">
        <HrPageHeader pageTitle="Time Off & Leave" />

        <header className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-2 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
              <OgeemoIcon name="time-off-leave" className="h-10 w-10" framed={false} />
            </div>
            <div className="space-y-0.5">
              <h1 className="text-2xl sm:text-3xl font-bold font-headline tracking-tight text-slate-900 dark:text-slate-100 leading-tight">
                Time Off &amp; Leave
              </h1>
              <p className="text-sm sm:text-base text-slate-500 dark:text-slate-400">
                Review, approve, and track employee vacation, sick, and personal leave requests.
              </p>
            </div>
          </div>

          <Button
            onClick={() => handleOpenForm()}
            className="h-10 rounded-xl bg-[#0c6b53] hover:bg-[#095542] text-white px-4 font-medium shadow-xs"
          >
            <Plus className="mr-2 h-4 w-4" />
            Request time off
          </Button>
        </header>

        {isLoading ? (
          <div className="h-64 flex items-center justify-center rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900">
            <LoaderCircle className="h-7 w-7 animate-spin text-[#0c6b53] dark:text-emerald-400" />
          </div>
        ) : (
          <div className="space-y-6">
            {/* Pending Requests */}
            <section className="rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.03)] overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-2 bg-[#eef5f2] dark:bg-emerald-950/35 px-5 py-3.5 border-b border-slate-200/75 dark:border-slate-800">
                <div>
                  <h2 className="text-sm font-semibold text-[#23433a] dark:text-emerald-200">
                    Pending Requests
                  </h2>
                  <p className="text-xs text-[#23433a]/75 dark:text-emerald-200/70">
                    Requests awaiting review and approval.
                  </p>
                </div>
                <span className="text-xs font-medium text-[#23433a]/75 dark:text-emerald-200/75 tabular-nums">
                  {pendingRequests.length} pending
                </span>
              </div>

              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow className="bg-slate-50/70 dark:bg-slate-800/40 hover:bg-slate-50/70 dark:hover:bg-slate-800/40 border-b border-slate-200/80 dark:border-slate-800">
                      <TableHead className="text-xs font-semibold text-slate-600 dark:text-slate-300">Employee</TableHead>
                      <TableHead className="text-xs font-semibold text-slate-600 dark:text-slate-300">Type</TableHead>
                      <TableHead className="text-xs font-semibold text-slate-600 dark:text-slate-300">Dates</TableHead>
                      <TableHead className="text-right text-xs font-semibold text-slate-600 dark:text-slate-300">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {pendingRequests.map(req => (
                      <TableRow
                        key={req.id}
                        className="hover:bg-emerald-50/35 dark:hover:bg-emerald-950/20 border-b border-slate-100 dark:border-slate-800/80"
                      >
                        <TableCell className="font-medium text-slate-900 dark:text-slate-100">{req.workerName}</TableCell>
                        <TableCell>
                          <LeaveTypeTag type={req.leaveType} />
                        </TableCell>
                        <TableCell className="tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap">
                          {format(new Date(req.startDate), 'PP')} – {format(new Date(req.endDate), 'PP')}
                        </TableCell>
                        <TableCell className="text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-2">
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-8 rounded-lg border-[#0c6b53]/40 text-[#0c6b53] dark:text-emerald-400 hover:bg-[#eef5f2] dark:hover:bg-emerald-950/40"
                              onClick={() => setRequestToUpdateStatus({ request: req, newStatus: 'Approved' })}
                            >
                              <ThumbsUp className="mr-1.5 h-3.5 w-3.5" />
                              Approve
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-8 rounded-lg border-red-200 dark:border-red-900/60 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40"
                              onClick={() => setRequestToUpdateStatus({ request: req, newStatus: 'Denied' })}
                            >
                              <ThumbsDown className="mr-1.5 h-3.5 w-3.5" />
                              Deny
                            </Button>
                            <DropdownMenu>
                              <DropdownMenuTrigger asChild>
                                <Button variant="ghost" size="icon" className="h-8 w-8 rounded-lg">
                                  <MoreVertical className="h-4 w-4" />
                                </Button>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align="end" className="rounded-xl">
                                <DropdownMenuItem onSelect={() => handleOpenForm(req)}>
                                  <Pencil className="mr-2 h-4 w-4" /> Edit request
                                </DropdownMenuItem>
                              </DropdownMenuContent>
                            </DropdownMenu>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                    {pendingRequests.length === 0 && (
                      <TableRow>
                        <TableCell colSpan={4} className="h-24 text-center text-sm text-slate-500 dark:text-slate-400">
                          No pending time off requests.
                        </TableCell>
                      </TableRow>
                    )}
                  </TableBody>
                </Table>
              </div>
            </section>

            {/* Request History */}
            <section className="rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.03)] overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-2 bg-[#eef5f2] dark:bg-emerald-950/35 px-5 py-3.5 border-b border-slate-200/75 dark:border-slate-800">
                <div>
                  <h2 className="text-sm font-semibold text-[#23433a] dark:text-emerald-200">
                    Request History
                  </h2>
                  <p className="text-xs text-[#23433a]/75 dark:text-emerald-200/70">
                    Log of all approved and denied time off requests.
                  </p>
                </div>
                <span className="text-xs font-medium text-[#23433a]/75 dark:text-emerald-200/75 tabular-nums">
                  {requestHistory.length} total
                </span>
              </div>

              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow className="bg-slate-50/70 dark:bg-slate-800/40 hover:bg-slate-50/70 dark:hover:bg-slate-800/40 border-b border-slate-200/80 dark:border-slate-800">
                      <TableHead className="text-xs font-semibold text-slate-600 dark:text-slate-300">Employee</TableHead>
                      <TableHead className="text-xs font-semibold text-slate-600 dark:text-slate-300">Type</TableHead>
                      <TableHead className="text-xs font-semibold text-slate-600 dark:text-slate-300">Dates</TableHead>
                      <TableHead className="text-xs font-semibold text-slate-600 dark:text-slate-300">Status</TableHead>
                      <TableHead className="text-xs font-semibold text-slate-600 dark:text-slate-300">Reviewed by</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {requestHistory.map(req => (
                      <TableRow
                        key={req.id}
                        className="hover:bg-emerald-50/35 dark:hover:bg-emerald-950/20 border-b border-slate-100 dark:border-slate-800/80"
                      >
                        <TableCell className="font-medium text-slate-900 dark:text-slate-100">{req.workerName}</TableCell>
                        <TableCell>
                          <LeaveTypeTag type={req.leaveType} />
                        </TableCell>
                        <TableCell className="tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap">
                          {format(new Date(req.startDate), 'PP')} – {format(new Date(req.endDate), 'PP')}
                        </TableCell>
                        <TableCell>
                          <StatusTag status={req.status} />
                        </TableCell>
                        <TableCell className="text-slate-600 dark:text-slate-400">{req.approverName || '—'}</TableCell>
                      </TableRow>
                    ))}
                    {requestHistory.length === 0 && (
                      <TableRow>
                        <TableCell colSpan={5} className="h-24 text-center text-sm text-slate-500 dark:text-slate-400">
                          No historical requests found.
                        </TableCell>
                      </TableRow>
                    )}
                  </TableBody>
                </Table>
              </div>
            </section>
          </div>
        )}
      </div>

      <Dialog open={isFormOpen} onOpenChange={setIsFormOpen}>
        <DialogContent className="rounded-2xl border-slate-200 dark:border-slate-800 max-w-lg">
          <DialogHeader>
            <DialogTitle>{requestToEdit ? 'Edit' : 'Request'} Time Off</DialogTitle>
          </DialogHeader>
          <div className="py-3 space-y-4">
            <div className="space-y-1.5">
              <Label className="text-xs font-medium text-slate-600 dark:text-slate-300">Employee</Label>
              <Popover open={isWorkerPopoverOpen} onOpenChange={setIsWorkerPopoverOpen}>
                <PopoverTrigger asChild>
                  <Button
                    variant="outline"
                    role="combobox"
                    className="h-10 w-full justify-between rounded-xl border-slate-200/90 dark:border-slate-800 font-normal"
                  >
                    {formData.workerId ? workers.find(w => w.id === formData.workerId)?.name : 'Select employee...'}
                    <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-[--radix-popover-trigger-width] p-0 rounded-xl">
                  <Command>
                    <CommandInput placeholder="Search employees..." />
                    <CommandList>
                      <CommandEmpty>No employee found.</CommandEmpty>
                      <CommandGroup>
                        {workers.map(w => (
                          <CommandItem
                            key={w.id}
                            value={w.name}
                            onSelect={() => {
                              setFormData(p => ({ ...p, workerId: w.id }));
                              setIsWorkerPopoverOpen(false);
                            }}
                          >
                            <Check
                              className={cn(
                                'mr-2 h-4 w-4 text-[#0c6b53]',
                                formData.workerId === w.id ? 'opacity-100' : 'opacity-0'
                              )}
                            />
                            {w.name}
                          </CommandItem>
                        ))}
                      </CommandGroup>
                    </CommandList>
                  </Command>
                </PopoverContent>
              </Popover>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-medium text-slate-600 dark:text-slate-300">Leave type</Label>
              <Select
                value={formData.leaveType}
                onValueChange={value => setFormData(p => ({ ...p, leaveType: value as LeaveRequest['leaveType'] }))}
              >
                <SelectTrigger className="h-10 rounded-xl border-slate-200/90 dark:border-slate-800">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Vacation">Vacation</SelectItem>
                  <SelectItem value="Sick">Sick Leave</SelectItem>
                  <SelectItem value="Personal">Personal Day</SelectItem>
                  <SelectItem value="Unpaid">Unpaid Leave</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label className="text-xs font-medium text-slate-600 dark:text-slate-300">Start date</Label>
                <Popover open={isStartPopoverOpen} onOpenChange={setIsStartPopoverOpen}>
                  <PopoverTrigger asChild>
                    <Button
                      variant="outline"
                      className={cn(
                        'h-10 w-full justify-start text-left font-normal rounded-xl border-slate-200/90 dark:border-slate-800',
                        !startDate && 'text-slate-500'
                      )}
                    >
                      <CalendarIcon className="mr-2 h-4 w-4 opacity-60" />
                      {startDate ? format(startDate, 'PP') : <span>Pick a date</span>}
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-auto p-0">
                    <CustomCalendar
                      mode="single"
                      selected={startDate}
                      onSelect={d => {
                        setStartDate(d);
                        setIsStartPopoverOpen(false);
                      }}
                      initialFocus
                    />
                  </PopoverContent>
                </Popover>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-medium text-slate-600 dark:text-slate-300">End date</Label>
                <Popover open={isEndPopoverOpen} onOpenChange={setIsEndPopoverOpen}>
                  <PopoverTrigger asChild>
                    <Button
                      variant="outline"
                      className={cn(
                        'h-10 w-full justify-start text-left font-normal rounded-xl border-slate-200/90 dark:border-slate-800',
                        !endDate && 'text-slate-500'
                      )}
                    >
                      <CalendarIcon className="mr-2 h-4 w-4 opacity-60" />
                      {endDate ? format(endDate, 'PP') : <span>Pick a date</span>}
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-auto p-0">
                    <CustomCalendar
                      mode="single"
                      selected={endDate}
                      onSelect={d => {
                        setEndDate(d);
                        setIsEndPopoverOpen(false);
                      }}
                      disabled={date => (startDate ? date < startDate : false)}
                      initialFocus
                    />
                  </PopoverContent>
                </Popover>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-medium text-slate-600 dark:text-slate-300">Reason (optional)</Label>
              <Textarea
                value={formData.reason || ''}
                onChange={e => setFormData(p => ({ ...p, reason: e.target.value }))}
                placeholder="Provide a brief note for the request..."
                className="rounded-xl border-slate-200/90 dark:border-slate-800"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsFormOpen(false)} className="rounded-xl">
              Cancel
            </Button>
            <Button
              onClick={handleSaveRequest}
              className="rounded-xl bg-[#0c6b53] hover:bg-[#095542] text-white"
            >
              {requestToEdit ? 'Save changes' : 'Submit request'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!requestToUpdateStatus} onOpenChange={() => setRequestToUpdateStatus(null)}>
        <AlertDialogContent className="rounded-2xl border-slate-200 dark:border-slate-800">
          <AlertDialogHeader>
            <AlertDialogTitle>Confirm {requestToUpdateStatus?.newStatus}</AlertDialogTitle>
            <AlertDialogDescription>
              You are about to mark this request as {requestToUpdateStatus?.newStatus.toLowerCase()}. You can include an optional note for the employee.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="py-2 space-y-1.5">
            <Label htmlFor="admin-notes" className="text-xs font-medium text-slate-600 dark:text-slate-300">
              Administrator notes
            </Label>
            <Textarea
              id="admin-notes"
              value={adminNotes}
              onChange={e => setAdminNotes(e.target.value)}
              placeholder="e.g., Approved, enjoy your time off!"
              className="rounded-xl border-slate-200/90 dark:border-slate-800"
            />
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel className="rounded-xl">Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleUpdateStatus}
              className={cn(
                'rounded-xl text-white',
                requestToUpdateStatus?.newStatus === 'Denied'
                  ? 'bg-red-600 hover:bg-red-700'
                  : 'bg-[#0c6b53] hover:bg-[#095542]'
              )}
            >
              Confirm {requestToUpdateStatus?.newStatus}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
