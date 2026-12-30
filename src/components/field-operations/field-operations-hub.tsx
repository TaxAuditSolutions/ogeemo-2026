'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import { OgeemoIcon, type OgeemoIconName } from '@/components/icons/ogeemo-icons';
import { useAuth } from '@/context/auth-context';
import { getWorkOrders, type WorkOrder } from '@/core/accounting-service';
import { isInvoiced } from '@/lib/work-orders';
import { CreateWorkOrderDialog } from '@/components/accounting/create-work-order-dialog';
import { Button } from '@/components/ui/button';
import {
  FIELD_OPERATIONS_CARDS,
  type FieldOperationsCardDefinition,
} from '@/lib/field-operations-options';

const ICON_NAME_MAP: Record<FieldOperationsCardDefinition['iconName'], OgeemoIconName> = {
  ClipboardList: 'work-orders',
  Smartphone: 'field-app',
  MapPin: 'field-app',
  Calendar: 'calendar',
  BarChart3: 'work-activity-summary',
  Users: 'employees',
};

const WORKFLOW_GROUPS: ReadonlyArray<{
  heading: string;
  subtitle: string;
  ids: ReadonlyArray<FieldOperationsCardDefinition['id']>;
}> = [
  {
    heading: 'Plan, Schedule & Dispatch',
    subtitle: 'Create work orders, assign crew schedules, and manage active dispatches.',
    ids: ['work-orders', 'dispatch', 'calendar'],
  },
  {
    heading: 'Field Execution & Team',
    subtitle: 'Track on-site job logs, team rosters, and client work summaries.',
    ids: ['field-app', 'workers', 'work-activity'],
  },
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
    needsDispatch: workOrders.filter(wo => wo.status === 'pending').length,
    scheduled: workOrders.filter(wo => wo.status === 'scheduled').length,
    inProgress: workOrders.filter(wo => wo.status === 'in_progress').length,
    readyToInvoice: workOrders.filter(wo => wo.status === 'completed' && !isInvoiced(wo)).length,
  };

  return (
    <div className="mx-auto w-full max-w-6xl space-y-8 px-4 py-6 sm:px-8 sm:py-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/event-manager"
          className="inline-flex items-center gap-1 text-sm font-medium text-[#0c6b53] dark:text-emerald-400 transition-opacity hover:opacity-80"
        >
          <ChevronLeft className="h-4 w-4" />
          <span>Back to Activity Manager</span>
        </Link>
      </div>

      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-2 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
            <OgeemoIcon name="field-app" className="h-10 w-10" framed={false} />
          </div>
          <div className="space-y-0.5">
            <h1 className="text-2xl sm:text-3xl font-bold font-headline tracking-tight text-slate-900 dark:text-slate-100 leading-tight">
              Field Operations Hub
            </h1>
            <p className="text-sm sm:text-base text-slate-500 dark:text-slate-400">
              Coordinate work orders, schedules, field crews, and completed job activity.
            </p>
          </div>
        </div>

        <Button
          onClick={() => setIsCreateOpen(true)}
          className="h-10 rounded-xl bg-[#0c6b53] hover:bg-[#095542] text-white px-4 font-medium shadow-xs"
        >
          <Plus className="mr-2 h-4 w-4" />
          Create work order
        </Button>
      </header>

      {/* Status Summary Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Link
          href="/field-operations/dispatch"
          className="rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)] transition-all hover:border-amber-400/60"
        >
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Needs dispatch</p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-amber-600 dark:text-amber-400">
            {stats.needsDispatch}
          </p>
        </Link>

        <Link
          href="/field-operations/dispatch"
          className="rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)] transition-all hover:border-sky-400/60"
        >
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Scheduled</p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-sky-600 dark:text-sky-400">
            {stats.scheduled}
          </p>
        </Link>

        <Link
          href="/field-operations/dispatch"
          className="rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)] transition-all hover:border-indigo-400/60"
        >
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">In progress</p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-indigo-600 dark:text-indigo-400">
            {stats.inProgress}
          </p>
        </Link>

        <Link
          href="/accounting/work-orders"
          className="rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)] transition-all hover:border-[#0c6b53]/50"
        >
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Ready to invoice</p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-[#0c6b53] dark:text-emerald-400">
            {stats.readyToInvoice}
          </p>
        </Link>
      </div>

      {/* Workflow Groups */}
      <div className="space-y-8">
        {WORKFLOW_GROUPS.map(group => {
          const cards = group.ids
            .map(id => FIELD_OPERATIONS_CARDS.find(card => card.id === id))
            .filter((card): card is FieldOperationsCardDefinition => !!card);
          return (
            <section key={group.heading} className="space-y-4">
              <div className="space-y-0.5">
                <h2 className="text-base font-semibold tracking-tight text-slate-900 dark:text-slate-100">
                  {group.heading}
                </h2>
                <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                  {group.subtitle}
                </p>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {cards.map(item => (
                  <Link
                    key={item.id}
                    href={item.href}
                    className="group flex items-center gap-4 rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)] transition-all duration-150 hover:-translate-y-0.5 hover:border-[#0c6b53]/40 dark:hover:border-emerald-500/40 hover:shadow-[0_8px_20px_-10px_rgba(15,23,42,0.14)]"
                  >
                    <div className="shrink-0 flex items-center justify-center">
                      <OgeemoIcon name={ICON_NAME_MAP[item.iconName]} className="h-11 w-11" framed={false} />
                    </div>
                    <div className="h-11 w-px shrink-0 bg-slate-200/85 dark:bg-slate-800" aria-hidden="true" />
                    <div className="min-w-0 flex-1 space-y-1">
                      <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100 group-hover:text-[#0c6b53] dark:group-hover:text-emerald-400 transition-colors leading-snug">
                        {item.title}
                      </h3>
                      <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 leading-snug line-clamp-2">
                        {item.description}
                      </p>
                    </div>
                    <ChevronRight className="h-4 w-4 shrink-0 text-slate-300 dark:text-slate-600 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-[#0c6b53] dark:group-hover:text-emerald-400" />
                  </Link>
                ))}
              </div>
            </section>
          );
        })}
      </div>

      <CreateWorkOrderDialog
        open={isCreateOpen}
        onOpenChange={setIsCreateOpen}
        onCreated={workOrderId => router.push(`/accounting/work-orders/${workOrderId}`)}
      />
    </div>
  );
}
