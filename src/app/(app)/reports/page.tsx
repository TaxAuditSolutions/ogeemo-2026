'use client';

import React from 'react';
import Link from 'next/link';
import { ChevronRight } from 'lucide-react';
import { OgeemoIcon, type OgeemoIconName } from '@/components/icons/ogeemo-icons';

interface ReportLinkItem {
  title: string;
  description: string;
  icon: OgeemoIconName;
  href: string;
}

const OPERATIONAL_REPORTS: ReportLinkItem[] = [
  {
    title: 'Work Activity Summary',
    description: 'Complete timeline of sessions, tasks, and notes for any client.',
    icon: 'work-activity-summary',
    href: '/reports/work-activity',
  },
  {
    title: 'Employee Time Logs',
    description: 'Review and manage work sessions attributed to each team member.',
    icon: 'employee-time-log-report',
    href: '/reports/time-log',
  },
  {
    title: 'Client Time Log',
    description: 'Track billable and unbilled hours scoped to client work.',
    icon: 'client-time-log-report',
    href: '/reports/client-time-log',
  },
];

const FINANCIAL_REPORTS: ReportLinkItem[] = [
  {
    title: 'Client Statement',
    description: 'Account statement comparing invoices, payments, and balance due.',
    icon: 'client-statement',
    href: '/reports/client-statement',
  },
  {
    title: 'Bank Reconciliation',
    description: 'Reconcile ledger balances against cleared and outstanding bank items.',
    icon: 'bank-and-credit-card-accounts',
    href: '/reports/bank-reconciliation',
  },
  {
    title: 'Income Statement (T2125)',
    description: 'Year-to-date revenue and expenses grouped by tax category.',
    icon: 'income-statement',
    href: '/accounting/reports/income-statement',
  },
  {
    title: 'Accrual Adjustments',
    description: 'Bridge cash-basis bookkeeping records with accrual reporting.',
    icon: 'accrual-adjustments',
    href: '/accounting/reports/accrual-adjustments',
  },
];

const DISCOVERY_AND_DATA_REPORTS: ReportLinkItem[] = [
  {
    title: 'Global Search',
    description: 'Search across contacts, projects, and workspace pages by text or voice.',
    icon: 'advanced-search',
    href: '/reports/search',
  },
  {
    title: 'Feedback Report',
    description: 'Review submitted bug reports, feature requests, and user notes.',
    icon: 'ogeemo-community',
    href: '/reports/feedback',
  },
  {
    title: 'Export My Data',
    description: 'Download a full backup of your ledger and workspace records anytime.',
    icon: 'backups',
    href: '/backup',
  },
];

function ReportActionCard({ item }: { item: ReportLinkItem }) {
  return (
    <Link
      href={item.href}
      className="group flex items-center gap-4 rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)] transition-all duration-150 hover:-translate-y-0.5 hover:border-[#0c6b53]/40 dark:hover:border-emerald-500/40 hover:shadow-[0_8px_20px_-10px_rgba(15,23,42,0.14)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0c6b53]/40"
    >
      <div className="shrink-0 flex items-center justify-center">
        <OgeemoIcon name={item.icon} className="h-11 w-11" framed={false} />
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
  );
}

function ReportSection({
  title,
  subtitle,
  items,
}: {
  title: string;
  subtitle: string;
  items: ReportLinkItem[];
}) {
  return (
    <section className="space-y-4">
      <div className="space-y-0.5">
        <h2 className="text-base font-semibold tracking-tight text-slate-900 dark:text-slate-100">
          {title}
        </h2>
        <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
          {subtitle}
        </p>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {items.map((item) => (
          <ReportActionCard key={item.href} item={item} />
        ))}
      </div>
    </section>
  );
}

export default function ReportsHubPage() {
  return (
    <div className="mx-auto w-full max-w-6xl space-y-8 px-4 py-6 sm:px-8 sm:py-8">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-2 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
            <OgeemoIcon name="reports-hub" className="h-10 w-10" framed={false} />
          </div>
          <div className="space-y-0.5">
            <h1 className="text-2xl sm:text-3xl font-bold font-headline tracking-tight text-slate-900 dark:text-slate-100 leading-tight">
              Reports Hub
            </h1>
            <p className="text-sm sm:text-base text-slate-500 dark:text-slate-400">
              Review work activity, client billing, financial statements, and data exports.
            </p>
          </div>
        </div>
      </header>

      <div className="space-y-9 pb-8">
        <ReportSection
          title="Operational Reports"
          subtitle="Time tracking, client work timelines, and team attribution."
          items={OPERATIONAL_REPORTS}
        />

        <ReportSection
          title="Financial Reports"
          subtitle="Client account statements, reconciliation, and tax-ready summaries."
          items={FINANCIAL_REPORTS}
        />

        <ReportSection
          title="Search & Data Portability"
          subtitle="Find workspace records, review feedback, or export a full backup."
          items={DISCOVERY_AND_DATA_REPORTS}
        />
      </div>
    </div>
  );
}
