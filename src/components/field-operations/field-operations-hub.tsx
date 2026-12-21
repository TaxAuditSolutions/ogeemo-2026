'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  ChevronRight,
  Plus,
} from 'lucide-react';
import { OgeemoIcon, OGEEMO_ICONS, type OgeemoMenuIcon } from '@/components/icons/ogeemo-icons';

import { useAuth } from '@/context/auth-context';
import { getWorkOrders, type WorkOrder } from '@/core/accounting-service';
import { isInvoiced } from '@/lib/work-orders';
import { CreateWorkOrderDialog } from '@/components/accounting/create-work-order-dialog';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  FIELD_OPERATIONS_CARDS,
  type FieldOperationsCardDefinition,
} from '@/lib/field-operations-options';

const ICON_MAP: Record<FieldOperationsCardDefinition['iconName'], OgeemoMenuIcon> = {
  ClipboardList: OGEEMO_ICONS['work-orders'],
  Smartphone: OGEEMO_ICONS['field-app'],
  MapPin: OGEEMO_ICONS['field-app'],
  Calendar: OGEEMO_ICONS['calendar'],
  BarChart3: OGEEMO_ICONS['work-activity-summary'],
  Users: OGEEMO_ICONS['employees'],
};

const WORKFLOW_GROUPS: ReadonlyArray<{
  heading: string;
  ids: ReadonlyArray<FieldOperationsCardDefinition['id']>;
}> = [
  { heading: '1. Plan, Schedule & Dispatch', ids: ['work-orders', 'dispatch', 'calendar'] },
  { heading: '2. Field Execution & Team', ids: ['field-app', 'workers', 'work-activity'] },
];

export function FieldOperationsHub() {
  const { user } = useAuth();
  const router = useRouter();
  const [workOrders, setWorkOrders] = useState<WorkOrder[]>([]);
  const [isCreateOpen, setIsCreateOpen] = useState(false);

  useEffect(() => {
    if (!user) return;
    getWorkOrders(user.uid)
      .then(setWorkOrders)
      .catch(() => {});
  }, [user]);

  const stats = {
    needsDispatch: workOrders.filter((wo) => wo.status === 'pending').length,
    scheduled: workOrders.filter((wo) => wo.status === 'scheduled').length,
    inProgress: workOrders.filter((wo) => wo.status === 'in_progress').length,
    readyToInvoice: workOrders.filter((wo) => wo.status === 'completed' && !isInvoiced(wo)).length,
  };

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6 p-4 sm:p-8 text-black">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button asChild variant="ghost" size="sm" className="-ml-2 text-muted-foreground">
          <Link href="/event-manager">
            <ArrowLeft className="mr-2 h-4 w-4" />
            Activity Manager
          </Link>
        </Button>
        <Button size="sm" onClick={() => setIsCreateOpen(true)}>
          <Plus className="mr-2 h-4 w-4" />
          Create Work Order
        </Button>
      </div>

      <Card className="shadow-md border-black/10">
        <CardHeader className="border-b bg-muted/20">
          <div className="flex items-center gap-4">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border bg-white p-1.5 shadow-sm">
              <OgeemoIcon name="field-app" className="h-11 w-11" framed={false} />
            </div>
            <div>
              <CardTitle className="text-3xl font-headline text-primary">Field Operations Hub</CardTitle>
              <CardDescription className="mt-1 text-base">
                Coordinate jobs, locations, employees, schedules, field time, and work activity.
              </CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-6 space-y-6">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Link
              href="/field-operations/dispatch"
              className="rounded-xl border border-yellow-200 bg-yellow-50/60 p-3.5 transition hover:shadow-sm"
            >
              <p className="text-xs font-bold uppercase tracking-wider text-yellow-800">Needs Dispatch</p>
              <p className="mt-1 text-2xl font-bold text-yellow-700">{stats.needsDispatch}</p>
            </Link>
            <Link
              href="/field-operations/dispatch"
              className="rounded-xl border border-blue-200 bg-blue-50/60 p-3.5 transition hover:shadow-sm"
            >
              <p className="text-xs font-bold uppercase tracking-wider text-blue-800">Scheduled</p>
              <p className="mt-1 text-2xl font-bold text-blue-700">{stats.scheduled}</p>
            </Link>
            <Link
              href="/field-operations/dispatch"
              className="rounded-xl border border-purple-200 bg-purple-50/60 p-3.5 transition hover:shadow-sm"
            >
              <p className="text-xs font-bold uppercase tracking-wider text-purple-800">In Progress</p>
              <p className="mt-1 text-2xl font-bold text-purple-700">{stats.inProgress}</p>
            </Link>
            <Link
              href="/accounting/work-orders"
              className="rounded-xl border border-green-200 bg-green-50/60 p-3.5 transition hover:shadow-sm"
            >
              <p className="text-xs font-bold uppercase tracking-wider text-green-800">Ready to Invoice</p>
              <p className="mt-1 text-2xl font-bold text-green-700">{stats.readyToInvoice}</p>
            </Link>
          </div>

          {WORKFLOW_GROUPS.map((group) => {
            const cards = group.ids
              .map((id) => FIELD_OPERATIONS_CARDS.find((card) => card.id === id))
              .filter((card): card is FieldOperationsCardDefinition => !!card);
            return (
              <section key={group.heading} className="space-y-3">
                <h2 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  {group.heading}
                </h2>
                <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                  {cards.map((item) => {
                    const Icon = ICON_MAP[item.iconName];
                    return (
                      <Link
                        key={item.id}
                        href={item.href}
                        className="group flex items-center gap-4 rounded-2xl border bg-card p-5 shadow-sm transition-all hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-md"
                      >
                        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border bg-white p-1.5 shadow-xs transition-transform group-hover:scale-105">
                          <Icon className="h-9 w-9" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <h3 className="text-base font-bold text-foreground group-hover:text-primary">{item.title}</h3>
                          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{item.description}</p>
                        </div>
                        <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-primary" />
                      </Link>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </CardContent>
      </Card>

      <CreateWorkOrderDialog
        open={isCreateOpen}
        onOpenChange={setIsCreateOpen}
        onCreated={(workOrderId) => router.push(`/accounting/work-orders/${workOrderId}`)}
      />
    </div>
  );
}
