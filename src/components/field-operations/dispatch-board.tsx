'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { format } from 'date-fns';
import { ArrowLeft, Calendar, LoaderCircle, MapPin, User, ChevronRight } from 'lucide-react';

import { useAuth } from '@/context/auth-context';
import { useToast } from '@/hooks/use-toast';
import { getWorkOrders, type WorkOrder } from '@/core/accounting-service';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';

export function DispatchBoard() {
  const { user } = useAuth();
  const { toast } = useToast();
  const router = useRouter();
  const [workOrders, setWorkOrders] = useState<WorkOrder[]>([]);
  const [isLoading, setIsLoading] = useState(true);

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

  const columns: Array<{ title: string; statuses: WorkOrder['status'][]; empty: string }> = [
    { title: 'Needs Dispatch', statuses: ['pending'], empty: 'No work is waiting for dispatch.' },
    { title: 'Scheduled', statuses: ['scheduled'], empty: 'No scheduled work.' },
    { title: 'In Progress', statuses: ['in_progress'], empty: 'No work is currently in progress.' },
  ];

  return (
    <div className="mx-auto w-full max-w-7xl space-y-6 p-4 sm:p-8 text-black">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button asChild variant="ghost" size="sm" className="-ml-2 text-muted-foreground">
          <Link href="/event-manager">
            <ArrowLeft className="mr-2 h-4 w-4" />
            Activity Manager
          </Link>
        </Button>
        <Button asChild variant="outline" size="sm">
          <Link href="/calendar">
            <Calendar className="mr-2 h-4 w-4" />
            Open Calendar
          </Link>
        </Button>
      </div>

      <Card className="border-black/10 shadow-md">
        <CardHeader className="border-b bg-muted/20">
          <div className="flex items-center gap-4">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <MapPin className="h-6 w-6" />
            </div>
            <div>
              <CardTitle className="text-2xl text-primary">Dispatch Board</CardTitle>
              <CardDescription>Coordinate work that needs employees, locations, and scheduled visits.</CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-4 sm:p-6">
          {isLoading ? (
            <div className="flex h-48 items-center justify-center">
              <LoaderCircle className="h-8 w-8 animate-spin" />
            </div>
          ) : (
            <div className="grid gap-4 lg:grid-cols-3">
              {columns.map((column) => {
                const items = workOrders.filter((workOrder) => column.statuses.includes(workOrder.status));
                return (
                  <section key={column.title} className="rounded-xl border bg-muted/10">
                    <div className="flex items-center justify-between border-b px-4 py-3">
                      <h2 className="font-bold">{column.title}</h2>
                      <Badge variant="secondary">{items.length}</Badge>
                    </div>
                    <div className="space-y-3 p-3">
                      {items.length === 0 ? (
                        <p className="p-4 text-center text-sm text-muted-foreground">{column.empty}</p>
                      ) : items.map((workOrder) => {
                        const start = workOrder.scheduledStart || workOrder.scheduledDate;
                        return (
                          <button
                            key={workOrder.id}
                            type="button"
                            onClick={() => router.push(`/accounting/work-orders/${workOrder.id}`)}
                            className="group w-full rounded-lg border bg-background p-4 text-left shadow-sm transition hover:border-primary/40 hover:shadow-md"
                          >
                            <div className="flex items-start justify-between gap-3">
                              <div className="min-w-0">
                                <p className="truncate font-bold">{workOrder.workOrderNumber}</p>
                                <p className="truncate text-sm text-muted-foreground">{workOrder.companyName}</p>
                              </div>
                              <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground group-hover:text-primary" />
                            </div>
                            <div className="mt-3 space-y-1 text-xs text-muted-foreground">
                              <p className="flex items-center gap-1.5">
                                <Calendar className="h-3.5 w-3.5" />
                                {start ? format(start, 'MMM d, yyyy - h:mm a') : 'Not scheduled'}
                              </p>
                              <p className="flex items-center gap-1.5">
                                <User className="h-3.5 w-3.5" />
                                {workOrder.assignedWorkerName || 'Unassigned employee'}
                              </p>
                              {workOrder.locationName && (
                                <p className="flex items-center gap-1.5">
                                  <MapPin className="h-3.5 w-3.5" />
                                  {workOrder.locationName}
                                </p>
                              )}
                            </div>
                          </button>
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
    </div>
  );
}
