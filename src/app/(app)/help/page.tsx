'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowRight, Compass, Scale } from 'lucide-react';
import { OgeemoIcon, OGEEMO_ICONS, type OgeemoIconName, type OgeemoMenuIcon } from '@/components/icons/ogeemo-icons';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';

/**
 * Help directory for guides, principles and support. Learn Ogeemo also has
 * direct Workspace and shortcut entry points so new users can find it easily.
 */

const guideSections: { title: string; icon: OgeemoIconName; description: string; links: { label: string; href: string }[] }[] = [
  {
    title: 'Getting started',
    icon: 'learn-ogeemo',
    description: 'Start here if Ogeemo is new to you.',
    links: [
      { label: 'Learn Ogeemo — guided tour', href: '/learn' },
      { label: 'Action Chip Guide', href: '/action-chips-info' },
      { label: 'Daily and weekly rituals', href: '/learn/guides/rituals' },
    ],
  },
  {
    title: 'Workspace guides',
    icon: 'your-day',
    description: 'How your day-to-day tools work.',
    links: [
      { label: 'Activity Manager guide', href: '/learn/guides/activity-manager' },
      { label: 'Tasks, projects and GTD', href: '/learn/guides/gtd' },
      { label: 'Calendar guide', href: '/learn/guides/calendar' },
      { label: 'Action Chip Library guide', href: '/learn/guides/customize-shortcuts' },
      { label: 'Document Manager guide', href: '/learn/guides/document-manager' },
      { label: 'Meetings guide', href: '/learn/guides/meetings' },
      { label: 'Projects guide', href: '/learn/guides/projects' },
    ],
  },
  {
    title: 'Accounting guides',
    icon: 'accounting-hub',
    description: 'Bookkeeping, invoices and tax workflows.',
    links: [
      { label: 'BKS bookkeeping guide', href: '/learn/guides/bookkeeping' },
      { label: 'Invoices guide', href: '/learn/guides/invoices' },
      { label: 'Quotes guide', href: '/learn/guides/quotes' },
      { label: 'Receipt Intake guide', href: '/learn/guides/receipt-intake' },
      { label: 'Inventory guide', href: '/learn/guides/inventory' },
      { label: 'Accounting navigation guide', href: '/learn/guides/accounting-navigation' },
    ],
  },
  {
    title: 'Administration guides',
    icon: 'user-manager',
    description: 'Managing people and workspaces.',
    links: [
      { label: 'User Manager guide', href: '/learn/guides/user-manager' },
      { label: 'User list guide', href: '/learn/guides/user-list' },
      { label: 'Tenant Manager guide', href: '/learn/guides/tenant-manager' },
    ],
  },
];

const principleLinks: Array<{ label: string; href: string; icon: OgeemoMenuIcon; description: string }> = [
  { label: 'Record Keeping Credo', href: '/philosophy/record-keeping', icon: OGEEMO_ICONS['knowledge-base'], description: 'How Ogeemo thinks about evidence and records.' },
  { label: 'Audit Ready', href: '/accounting/audit-readiness', icon: OGEEMO_ICONS['audit-readiness'], description: 'Building a defensible bookkeeping trail.' },
  { label: 'Mentor Mediation', href: '/support/mentor-mediation', icon: Compass, description: 'How mentor and mediation sessions work.' },
];

export default function HelpPage() {
  return (
    <div className="mx-auto w-full max-w-5xl space-y-6 px-4 py-6 sm:px-8 sm:py-8">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-4">
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-2 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
            <OgeemoIcon name="learn-ogeemo" className="h-10 w-10" framed={false} />
          </div>
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold font-headline tracking-tight text-slate-900 dark:text-slate-100 leading-tight">
              Help &amp; Guides
            </h1>
            <p className="mt-1 text-sm sm:text-base text-slate-500 dark:text-slate-400">
              Everything that teaches Ogeemo lives here, so the sidebar stays focused on your work.
            </p>
          </div>
        </div>
      </header>

      {/* Help-standard doorway: Learn Ogeemo is the single home for teaching
          (docs/help-standard.md). */}
      <Card className="overflow-hidden rounded-2xl border border-emerald-200/80 dark:border-emerald-900/60 bg-[#eef5f2] dark:bg-emerald-950/35 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
        <CardContent className="flex flex-wrap items-center justify-between gap-4 p-6">
          <div>
            <p className="text-base font-semibold text-[#23433a] dark:text-emerald-200">
              New to Ogeemo? Start with Learn Ogeemo
            </p>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              The guided path through everything, plus every guide in one library.
            </p>
          </div>
          <Button
            asChild
            className="h-10 rounded-xl bg-[#0c6b53] hover:bg-[#095542] text-white px-5 font-medium shadow-xs"
          >
            <Link href="/learn">
              Open Learn Ogeemo <ArrowRight className="ml-2 h-4 w-4" />
            </Link>
          </Button>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        {guideSections.map((section) => (
          <Card
            key={section.title}
            className="overflow-hidden rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.03)]"
          >
            <CardHeader className="border-b border-slate-200/70 dark:border-slate-800 bg-[#eef5f2] dark:bg-emerald-950/35 px-6 py-4">
              <CardTitle className="flex items-center gap-2.5 text-base font-semibold text-[#23433a] dark:text-emerald-200">
                <OgeemoIcon name={section.icon} className="h-5 w-5" framed={false} />
                {section.title}
              </CardTitle>
              <CardDescription className="text-xs text-slate-600 dark:text-slate-400">
                {section.description}
              </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-1 p-3">
              {section.links.map((link) => (
                <Link
                  key={link.href}
                  href={link.href}
                  className="group flex items-center gap-2 rounded-xl px-3 py-2.5 text-sm text-slate-700 dark:text-slate-200 transition-colors hover:bg-emerald-50/60 dark:hover:bg-emerald-950/30 hover:text-[#0c6b53] dark:hover:text-emerald-300"
                >
                  <span className="truncate font-medium">{link.label}</span>
                  <ArrowRight className="ml-auto h-3.5 w-3.5 shrink-0 text-[#0c6b53] dark:text-emerald-400 opacity-40 transition-all group-hover:translate-x-0.5 group-hover:opacity-100" />
                </Link>
              ))}
            </CardContent>
          </Card>
        ))}
      </div>

      <Card className="overflow-hidden rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
        <CardHeader className="border-b border-slate-200/70 dark:border-slate-800 bg-[#eef5f2] dark:bg-emerald-950/35 px-6 py-4">
          <CardTitle className="flex items-center gap-2 text-base font-semibold text-[#23433a] dark:text-emerald-200">
            <Scale className="h-5 w-5 text-[#0c6b53] dark:text-emerald-400" />
            Principles
          </CardTitle>
          <CardDescription className="text-xs text-slate-600 dark:text-slate-400">
            The ideas behind how Ogeemo is built.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3 p-6 sm:grid-cols-3">
          {principleLinks.map((link) => {
            const Icon = link.icon;
            return (
              <Link
                key={link.href}
                href={link.href}
                className="group rounded-xl border border-slate-200/85 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40 p-4 transition-colors hover:border-[#0c6b53]/40 hover:bg-emerald-50/40 dark:hover:bg-emerald-950/25"
              >
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
                  <Icon className="h-5 w-5 text-[#0c6b53] dark:text-emerald-400" />
                  {link.label}
                </div>
                <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">{link.description}</p>
              </Link>
            );
          })}
        </CardContent>
      </Card>
    </div>
  );
}
