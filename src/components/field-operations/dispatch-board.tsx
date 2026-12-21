'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { format, isSameDay, isAfter, startOfDay } from 'date-fns';
import {
  ArrowLeft,
  Calendar,
  CheckCircle,
  ChevronRight,
  ClipboardList,
  LoaderCircle,
  MapPin,
  PlayCircle,
  Plus,
  Search,
  User,
} from 'lucide-react';

import { useAuth } from '@/context/auth-context';
import { useToast } from '@/hooks/use-toast';
import {
  getWorkOrders,
  updateWorkOrderStatus,
  type WorkOrder,
} from '@/core/accounting-service';
import { isInvoiced } from '@/lib/work-orders';
import { CreateWorkOrderDialog } from '@/components/accounting/create-work-order-dialog';
import { Button } from '@/components/ui/button';
import { OgeemoIcon } from '@/components/icons/ogeemo-icons';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

export function DispatchBoard() {
  const { user } = useAuth();
  const { toast } = useToast();
  const router = useRouter();
  const [workOrders, setWorkOrders] = useState<WorkOrder[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [actingId, setActingId] = useState<string | null>(null);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [employeeFilter, setEmployeeFilter] = useState('all');
  const [dateFilter, setDateFilter] = useState<'all' | 'today' | 'upcoming'>('all');

  const loadWorkOrders = useCallback(async () => {
    if (!user) {
      setIsLoading(false);
      return;
    }
    setIsLoading(true);
    try {
      setWorkOrders(await getWorkOrders(user.uid));
    } catch (error: any) {
      toast({ variant: 'destructive', title: 'Dispatch could not be loaded', description: error.message });
    } finally {
      setIsLoading(false);
    }
  }, [user, toast]);

  useEffect(() => {
    void loadWorkOrders();
  }, [loadWorkOrders]);

  const employeeOptions = useMemo(() => {
    const names = new Set<string>();
    for (const wo of workOrders) {
      if (wo.assignedWorkerName) {
        wo.assignedWorkerName
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
          .forEach((n) => names.add(n));
      }
    }
    return Array.from(names).sort();
  }, [workOrders]);

  const filteredWorkOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const todayStart = startOfDay(new Date());
    return workOrders.filter((wo) => {
      if (q) {
        const hay = `${wo.workOrderNumber} ${wo.title || ''} ${wo.companyName} ${wo.locationName || ''} ${wo.assignedWorkerName || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (employeeFilter === 'unassigned') {
        if (wo.assignedWorkerName?.trim()) return false;
      } else if (employeeFilter !== 'all') {
        const assigned = (wo.assignedWorkerName || '').toLowerCase();
        if (!assigned.includes(employeeFilter.toLowerCase())) return false;
      }
      if (dateFilter !== 'all') {
        const start = wo.scheduledStart || wo.scheduledDate;
        if (!start) return false;
        const d = new Date(start);
        if (dateFilter === 'today' && !isSameDay(d, todayStart)) return false;
        if (dateFilter === 'upcoming' && !isAfter(d, todayStart) && !isSameDay(d, todayStart)) return false;
      }
      return true;
    });
  }, [workOrders, searchQuery, employeeFilter, dateFilter]);

  const handleQuickStatus = async (
    event: React.MouseEvent,
    workOrderId: string,
    nextStatus: 'in_progress' | 'completed',
  ) => {
    event.stopPropagation();
    if (!user) return;
    setActingId(workOrderId);
    try {
      await updateWorkOrderStatus(workOrderId, nextStatus, user.uid);
      toast({
        title: nextStatus === 'in_progress' ? 'Work Started' : 'Work Completed',
        description:
          nextStatus === 'in_progress'
            ? 'Job moved to In Progress.'
            : 'Job marked Completed and ready for invoicing.',
      });
      await loadWorkOrders();
    } catch (error: any) {
      toast({ variant: 'destructive', title: 'Update Failed', description: error.message });
    } finally {
      setActingId(null);
    }
  };

  const columns: Array<{
    title: string;
    statuses: WorkOrder['status'][];
    empty: string;
    onlyUninvoiced?: boolean;
  }> = [
    { title: 'Needs Dispatch', statuses: ['pending'], empty: 'No work is waiting for dispatch.' },
    { title: 'Scheduled', statuses: ['scheduled'], empty: 'No scheduled work.' },
    { title: 'In Progress', statuses: ['in_progress'], empty: 'No work is currently in progress.' },
    {
      title: 'Ready to Invoice',
      statuses: ['completed'],
      onlyUninvoiced: true,
      empty: 'No completed jobs waiting for an invoice.',
    },
  ];

  return (
    <div className="mx-auto w-full max-w-7xl space-y-6 p-4 sm:p-8 text-black">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button asChild variant="ghost" size="sm" className="-ml-2 text-muted-foreground">
          <Link href="/field-operations">
            <ArrowLeft className="mr-2 h-4 w-4" />
            Field Operations Hub
          </Link>
        </Button>
        <div className="flex flex-wrap items-center gap-2">
          <Button asChild variant="outline" size="sm">
            <Link href="/accounting/work-orders">
              <OgeemoIcon name="work-orders" className="mr-2 h-4 w-4" />
              All Work Orders
            </Link>
          </Button>
          <Button asChild variant="outline" size="sm">
            <Link href="/calendar">
              <OgeemoIcon name="calendar" className="mr-2 h-4 w-4" />
              Open Calendar
            </Link>
          </Button>
          <Button size="sm" onClick={() => setIsCreateOpen(true)}>
            <Plus className="mr-2 h-4 w-4" />
            Create Work Order
          </Button>
        </div>
      </div>

      <Card className="border-black/10 shadow-md">
        <CardHeader className="border-b bg-muted/20">
          <div className="flex items-center gap-4">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl border bg-white p-1.5 shadow-xs">
              <OgeemoIcon name="work-orders" className="h-9 w-9" framed={false} />
            </div>
            <div>
              <CardTitle className="text-2xl text-primary">Dispatch Board</CardTitle>
              <CardDescription>Coordinate work that needs employees, locations, scheduled visits, and completion sign-off.</CardDescription>
            </div>
          </div>
          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search WO #, job title, client, or location..."
                className="pl-9 bg-background"
              />
            </div>
            <Select value={employeeFilter} onValueChange={setEmployeeFilter}>
              <SelectTrigger className="bg-background">
                <SelectValue placeholder="Filter by employee" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Employees</SelectItem>
                <SelectItem value="unassigned">Unassigned Only</SelectItem>
                {employeeOptions.map((name) => (
                  <SelectItem key={name} value={name}>
                    {name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={dateFilter} onValueChange={(v) => setDateFilter(v as 'all' | 'today' | 'upcoming')}>
              <SelectTrigger className="bg-background">
                <SelectValue placeholder="Filter by schedule" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Dates</SelectItem>
                <SelectItem value="today">Scheduled Today</SelectItem>
                <SelectItem value="upcoming">Today & Upcoming</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardHeader>
        <CardContent className="p-4 sm:p-6">
          {isLoading ? (
            <div className="flex h-48 items-center justify-center">
              <LoaderCircle className="h-8 w-8 animate-spin" />
            </div>
          ) : (
            <div className="grid gap-4 lg:grid-cols-4">
              {columns.map((column) => {
                const items = filteredWorkOrders.filter(
                  (workOrder) =>
                    column.statuses.includes(workOrder.status) &&
                    (!column.onlyUninvoiced || !isInvoiced(workOrder)),
                );
                return (
                  <section key={column.title} className="rounded-xl border bg-muted/10">
                    <div className="flex items-center justify-between border-b px-4 py-3">
                      <h2 className="font-bold text-sm">{column.title}</h2>
                      <Badge variant="secondary">{items.length}</Badge>
                    </div>
                    <div className="space-y-3 p-3">
                      {items.length === 0 ? (
                        <p className="p-4 text-center text-sm text-muted-foreground">{column.empty}</p>
                      ) : items.map((workOrder) => {
                        const start = workOrder.scheduledStart || workOrder.scheduledDate;
                        return (
                          <div
                            key={workOrder.id}
                            onClick={() => router.push(`/accounting/work-orders/${workOrder.id}`)}
                            className="group cursor-pointer w-full rounded-lg border bg-background p-4 text-left shadow-sm transition hover:border-primary/40 hover:shadow-md"
                          >
                            <div className="flex items-start justify-between gap-3">
                              <div className="min-w-0">
                                <p className="truncate font-bold text-sm">{workOrder.workOrderNumber}</p>
                                {workOrder.title && (
                                  <p className="truncate text-xs font-medium text-foreground">{workOrder.title}</p>
                                )}
                                <p className="truncate text-xs text-muted-foreground">{workOrder.companyName}</p>
                              </div>
                              <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground group-hover:text-primary" />
                            </div>
                            <div className="mt-3 space-y-1 text-xs text-muted-foreground">
                              <p className="flex items-center gap-1.5">
                                <Calendar className="h-3.5 w-3.5 shrink-0" />
                                <span className="truncate">
                                  {start ? format(new Date(start), 'MMM d, yyyy - h:mm a') : 'Not scheduled'}
                                </span>
                              </p>
                              <p className="flex items-center gap-1.5">
                                <User className="h-3.5 w-3.5 shrink-0" />
                                <span className="truncate">
                                  {workOrder.assignedWorkerName || 'Unassigned employee'}
                                </span>
                              </p>
                              {workOrder.locationName && (
                                <p className="flex items-center gap-1.5">
                                  <MapPin className="h-3.5 w-3.5 shrink-0" />
                                  <span className="truncate">{workOrder.locationName}</span>
                                </p>
                              )}
                            </div>
                            <div className="mt-3 pt-2 border-t flex items-center justify-end gap-2">
                              {workOrder.status === 'pending' && (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="h-7 text-xs w-full"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    router.push(`/accounting/work-orders/${workOrder.id}`);
                                  }}
                                >
                                  <Calendar className="mr-1.5 h-3 w-3" />
                                  Schedule & Assign
                                </Button>
                              )}
                              {workOrder.status === 'scheduled' && (
                                <Button
                                  size="sm"
                                  variant="default"
                                  className="h-7 text-xs w-full"
                                  disabled={actingId === workOrder.id}
                                  onClick={(e) => handleQuickStatus(e, workOrder.id, 'in_progress')}
                                >
                                  {actingId === workOrder.id ? (
                                    <LoaderCircle className="mr-1.5 h-3 w-3 animate-spin" />
                                  ) : (
                                    <PlayCircle className="mr-1.5 h-3 w-3" />
                                  )}
                                  Start Work
                                </Button>
                              )}
                              {workOrder.status === 'in_progress' && (
                                <Button
                                  size="sm"
                                  variant="default"
                                  className="h-7 text-xs w-full"
                                  disabled={actingId === workOrder.id}
                                  onClick={(e) => handleQuickStatus(e, workOrder.id, 'completed')}
                                >
                                  {actingId === workOrder.id ? (
                                    <LoaderCircle className="mr-1.5 h-3 w-3 animate-spin" />
                                  ) : (
                                    <CheckCircle className="mr-1.5 h-3 w-3" />
                                  )}
                                  Mark Completed
                                </Button>
                              )}
                              {workOrder.status === 'completed' && !isInvoiced(workOrder) && (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="h-7 text-xs w-full"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    router.push(`/accounting/work-orders/${workOrder.id}`);
                                  }}
                                >
                                  Review & Invoice
                                </Button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </section>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      <CreateWorkOrderDialog
        open={isCreateOpen}
        onOpenChange={setIsCreateOpen}
        onCreated={(workOrderId) => {
          void loadWorkOrders();
          router.push(`/accounting/work-orders/${workOrderId}`);
        }}
      />
    </div>
  );
}
