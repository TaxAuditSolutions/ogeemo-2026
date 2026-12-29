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
    <div className="p-4 sm:p-6 space-y-6 max-w-5xl mx-auto">
      <header className="text-center">
        <h1 className="flex items-center justify-center gap-3 text-3xl font-bold font-headline text-primary">
          <OgeemoIcon name="learn-ogeemo" className="h-10 w-10" />
          <span>Help &amp; Guides</span>
        </h1>
        <p className="text-muted-foreground max-w-2xl mx-auto">
          Everything that teaches Ogeemo lives here, so the sidebar stays focused on your work.
        </p>
      </header>

      {/* Help-standard doorway: Learn Ogeemo is the single home for teaching
          (docs/help-standard.md). */}
      <Card className="border-primary/30 bg-primary/5">
        <CardContent className="flex flex-wrap items-center justify-between gap-3 p-5">
          <div>
            <p className="font-semibold">New to Ogeemo? Start with Learn Ogeemo</p>
            <p className="text-sm text-muted-foreground">
              The guided path through everything, plus every guide in one library.
            </p>
          </div>
          <Button asChild>
            <Link href="/learn">
              Open Learn Ogeemo <ArrowRight className="ml-2 h-4 w-4" />
            </Link>
          </Button>
        </CardContent>
      </Card>

      {guideSections.map((section) => (
        <Card key={section.title}>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2.5 text-lg">
              <OgeemoIcon name={section.icon} className="h-6 w-6" />
              {section.title}
            </CardTitle>
            <CardDescription>{section.description}</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-1 sm:grid-cols-2">
            {section.links.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className="group flex items-center gap-2 rounded-md px-2 py-2 text-sm hover:bg-muted"
              >
                <span className="truncate">{link.label}</span>
                <ArrowRight className="ml-auto h-3.5 w-3.5 shrink-0 text-primary opacity-0 transition-opacity group-hover:opacity-100" />
              </Link>
            ))}
          </CardContent>
        </Card>
      ))}

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-lg">
            <Scale className="h-5 w-5 text-primary" />
            Principles
          </CardTitle>
          <CardDescription>The ideas behind how Ogeemo is built.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-3">
          {principleLinks.map((link) => {
            const Icon = link.icon;
            return (
              <Link
                key={link.href}
                href={link.href}
                className="group rounded-lg border p-4 transition-colors hover:border-primary/40 hover:bg-muted/50"
              >
                <div className="flex items-center gap-2 font-semibold">
                  <Icon className="h-5 w-5 text-primary" />
                  {link.label}
                </div>
                <p className="mt-1 text-xs text-muted-foreground">{link.description}</p>
              </Link>
            );
          })}
        </CardContent>
      </Card>
    </div>
  );
}
