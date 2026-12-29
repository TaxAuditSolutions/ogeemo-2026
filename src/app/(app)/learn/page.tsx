'use client';

import React, { useState, useEffect, useCallback, Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import {
  ArrowLeft, ArrowRight, Bot,
} from 'lucide-react';
import { OGEEMO_ICONS, OgeemoIcon, type OgeemoIconName, type OgeemoMenuIcon } from '@/components/icons/ogeemo-icons';
import { useAuth } from '@/context/auth-context';

interface LearnStep {
  id: string;
  icon: OgeemoMenuIcon;
  title: string;
  description: string;
  links: Array<{ label: string; href: string }>;
}

const LEARN_STEPS: LearnStep[] = [
  {
    id: 'what-is-ogeemo',
    icon: OGEEMO_ICONS['ogeemo-web'],
    title: 'What Ogeemo is',
    description:
      'One place for your whole operation — built on a record-keeping discipline: everything captured, everything findable. Start by reading the credo behind it.',
    links: [{ label: 'Read the Record-Keeping Credo', href: '/philosophy/record-keeping' }],
  },
  {
    id: 'action-manager',
    icon: OGEEMO_ICONS['my-menu'],
    title: 'Start with My Action Chips',
    description:
      'Your personal command board of one-click Action Chips — keep the Ogeemo tools you rely on most right at your fingertips.',
    links: [{ label: 'Open My Action Chips', href: '/action-manager' }],
  },
  {
    id: 'make-it-yours',
    icon: OGEEMO_ICONS['manage-my-menu'],
    title: 'Customize your Action Chips',
    description:
      'Action Chips are one-click launchers that shape Ogeemo around the way you work. Choose, create, and arrange them in the Action Chip Library.',
    links: [
      { label: 'Action Chip Guide', href: '/action-chips-info' },
      { label: 'Action Chip Library', href: '/action-manager/manage' },
    ],
  },
  {
    id: 'people-records',
    icon: OGEEMO_ICONS['contacts-hub'],
    title: 'Your people & records',
    description:
      'Contacts is your data home — every person and relationship. The Document Manager keeps the paperwork right beside it.',
    links: [
      { label: 'Open Contacts', href: '/contacts' },
      { label: 'Open Document Manager', href: '/document-manager' },
    ],
  },
  {
    id: 'time-meetings',
    icon: OGEEMO_ICONS['calendar'],
    title: 'Time, tasks & meetings',
    description:
      'The Calendar, Tasks, and Activity Manager keep your day moving — schedule, track, and never lose a follow-up.',
    links: [
      { label: 'Open the Calendar', href: '/calendar' },
      { label: 'Open Tasks', href: '/to-do' },
    ],
  },
  {
    id: 'money',
    icon: OGEEMO_ICONS['accounting-hub'],
    title: 'The money side',
    description:
      'Invoices, quotes, receivables — and the Audit-Ready ledger that keeps you ahead of the tax conversation instead of behind it.',
    links: [
      { label: 'Open Accounting', href: '/accounting' },
      { label: 'Audit Ready', href: '/accounting/audit-readiness' },
    ],
  },
  {
    id: 'co-pilot',
    icon: Bot,
    title: 'Meet your Co-Pilot',
    description:
      'Your AI assistant — ask it anything about Ogeemo or your work. It is also a teacher when you get stuck.',
    links: [{ label: 'Open the Co-Pilot', href: '/co-pilot' }],
  },
  {
    id: 'people-behind',
    icon: OGEEMO_ICONS['ogeemo-community'],
    title: 'The people behind Ogeemo',
    description:
      'You are not alone in here. Mentors, support, and mediation are one click away whenever you need a human.',
    links: [{ label: 'Mentor access & support', href: '/support/mentor-mediation' }],
  },
];

const OVERVIEW_BENEFITS: Array<{ title: string; description: string; icon: OgeemoMenuIcon }> = [
  {
    title: 'Find client information faster',
    description: 'Keep contacts, projects, tasks, documents and schedules connected, so the context behind your work is easier to find.',
    icon: OGEEMO_ICONS['contacts-hub'],
  },
  {
    title: 'Make more of your time visible',
    description: 'Plan appointments and record activities or time, including the short work sessions that are easy to overlook.',
    icon: OGEEMO_ICONS['calendar'],
  },
  {
    title: 'Reduce repeated data entry',
    description: 'Carry connected information from daily work into quotes, invoices and BKS (Bookkeeping Kept Simple) records.',
    icon: OGEEMO_ICONS['accounting-hub'],
  },
  {
    title: 'Keep a clearer review trail',
    description: 'Keep supporting documents beside financial records so accounting reviews and tax preparation start with better organized information.',
    icon: OGEEMO_ICONS['audit-readiness'],
  },
];

const QUICK_START_STEPS: Array<{
  title: string;
  description: string;
  link: { label: string; href: string };
}> = [
  {
    title: 'Add one real client',
    description: 'A client record gives your projects, activities, documents and invoices a shared starting point.',
    link: { label: 'Open Contacts', href: '/contacts' },
  },
  {
    title: 'Organize one piece of work',
    description: 'Create a project for a larger outcome, or add a task for the next action that needs to be done.',
    link: { label: 'Open Projects', href: '/projects' },
  },
  {
    title: 'Schedule or record the work',
    description: 'Use Activity Manager to plan appointments, record activity and track time against the client or project.',
    link: { label: 'Open Activity Manager', href: '/event-manager' },
  },
];

/** Every tool guide, as chapters of the Learn Ogeemo library (docs/help-standard.md). */
const LEARN_GUIDES: { group: string; guides: { slug: string; title: string; description: string; icon: OgeemoIconName }[] }[] = [
  {
    group: 'Workspace guides',
    guides: [
      { slug: 'activity-manager', title: 'Activity Manager', description: 'Plan and run your day: events, tasks, and follow-ups in one place.', icon: 'activity-manager' },
      { slug: 'gtd', title: 'Tasks, projects and GTD', description: 'How work flows through Ogeemo, from idea to done.', icon: 'ogeemo-method' },
      { slug: 'calendar', title: 'Calendar', description: 'Scheduling, reminders, and planning rituals on one calendar.', icon: 'calendar-guide' },
      { slug: 'meetings', title: 'Meetings & agendas', description: 'Build meeting agendas and send them to the calendar.', icon: 'meetings' },
      { slug: 'projects', title: 'Projects', description: 'Group related work together and track it to completion.', icon: 'projects' },
      { slug: 'document-manager', title: 'Document Manager', description: 'Keep paperwork beside the records it belongs to.', icon: 'document-manager' },
      { slug: 'customize-shortcuts', title: 'Action Chip Library', description: 'Choose, create, and arrange the Action Chips you want to use.', icon: 'manage-my-menu' },
      { slug: 'rituals', title: 'Daily & weekly rituals', description: 'Set up the routines that keep your business on schedule.', icon: 'planning-rituals' },
    ],
  },
  {
    group: 'Accounting guides',
    guides: [
      { slug: 'bookkeeping', title: 'BKS bookkeeping', description: 'How Ogeemo records money in and money out.', icon: 'accounting-hub' },
      { slug: 'invoices', title: 'Invoices', description: 'Create, send, and track invoices for your work.', icon: 'create-invoice' },
      { slug: 'quotes', title: 'Quotes', description: 'Prepare quotes and turn them into invoices.', icon: 'quote-manager' },
      { slug: 'receipt-intake', title: 'Receipt intake', description: 'Get receipts and statements into your books.', icon: 'receipt-intake' },
      { slug: 'accounting-navigation', title: 'Accounting navigation', description: 'Find your way around the accounting hub.', icon: 'accounting-hub' },
      { slug: 'inventory', title: 'Inventory', description: 'Add items, update stock, and read the transaction history.', icon: 'inventory' },
    ],
  },
  {
    group: 'Administration guides',
    guides: [
      { slug: 'user-manager', title: 'User Manager', description: 'Add people and set what they can access.', icon: 'user-manager' },
      { slug: 'user-list', title: 'User list', description: 'See everyone who can sign in to your workspace.', icon: 'user-manager' },
      { slug: 'tenant-manager', title: 'Tenant Manager', description: 'Manage workspaces and how they connect.', icon: 'settings' },
    ],
  },
];

const PROGRESS_KEY = 'ogeemo-learn-progress';

export default function LearnOgeemoPage() {
  // useSearchParams (topic deep-links) requires a Suspense boundary.
  return (
    <Suspense fallback={null}>
      <LearnOgeemoContent />
    </Suspense>
  );
}

function LearnOgeemoContent() {
  const { user } = useAuth();
  const [completed, setCompleted] = useState<Set<string>>(new Set());
  const [isLoading, setIsLoading] = useState(true);
  const searchParams = useSearchParams();
  const topic = searchParams.get('topic');
  const [highlighted, setHighlighted] = useState<string | null>(null);

  // Deep-link support: /learn?topic=<step-or-guide-id> scrolls to the entry
  // and rings it briefly, so contextual "Learn more" links land on the exact
  // topic instead of dropping users at the top of the page.
  useEffect(() => {
    if (!topic) return;
    const el = document.querySelector(`[data-topic="${CSS.escape(topic)}"]`);
    if (!el) return;
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setHighlighted(topic);
    const timer = window.setTimeout(() => setHighlighted(null), 4000);
    return () => window.clearTimeout(timer);
  }, [topic]);

  const storageKeyFor = useCallback(
    () => `${PROGRESS_KEY}-${user?.uid || 'anon'}`,
    [user]
  );

  useEffect(() => {
    try {
      // toggleStep writes ONE map keyed by user id under PROGRESS_KEY; read
      // the same shape here so progress survives reloads (the old lookup used
      // a per-user key that was never written).
      const raw = window.localStorage.getItem(PROGRESS_KEY);
      const all = raw ? (JSON.parse(raw) as Record<string, string[]>) : {};
      setCompleted(new Set(all[user?.uid || 'anon'] ?? []));
    } catch {
      setCompleted(new Set());
    }
    setIsLoading(false);
  }, [storageKeyFor]);

  const toggleStep = useCallback(
    (stepId: string) => {
      setCompleted((prev) => {
        const next = new Set(prev);
        if (next.has(stepId)) next.delete(stepId);
        else next.add(stepId);
        try {
          const raw = window.localStorage.getItem(PROGRESS_KEY);
          const data = raw ? (JSON.parse(raw) as Record<string, string[]>) : {};
          data[user?.uid || 'anon'] = Array.from(next);
          window.localStorage.setItem(PROGRESS_KEY, JSON.stringify(data));
        } catch {
          // Storage unavailable — progress stays in memory for this session.
        }
        return next;
      });
    },
    [user]
  );

  const completedCount = LEARN_STEPS.filter((step) => completed.has(step.id)).length;
  const progressPct = Math.round((completedCount / LEARN_STEPS.length) * 100);

  return (
    <div className="p-4 sm:p-6 h-full overflow-y-auto bg-muted/10 max-w-6xl mx-auto">
      <div className="mx-auto max-w-3xl">
        <Button asChild variant="outline" size="sm">
          <Link href="/event-manager">
            <ArrowLeft className="mr-2 h-4 w-4" /> Back to Activity Manager
          </Link>
        </Button>

        <header className="print:hidden mb-8 mt-4">
          <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl border border-primary/15 bg-white shadow-sm">
            <OgeemoIcon name="learn-ogeemo" className="h-10 w-10" />
          </div>
          <h1 className="text-3xl font-bold font-headline text-primary">Learn Ogeemo</h1>
          <p className="text-muted-foreground">
            Start with the overview and quick-start path, then use the guided lessons and detailed guides whenever you need them.
          </p>
        </header>

        <section aria-labelledby="ogeemo-overview-title" className="mb-8 space-y-4">
          <Card className="border-primary/20 bg-primary/5">
            <CardContent className="p-5 sm:p-6">
              <p className="text-[10px] font-black uppercase tracking-[0.2em] text-primary">
                Ogeemo at a glance
              </p>
              <h2 id="ogeemo-overview-title" className="mt-2 text-2xl font-bold font-headline text-primary">
                One connected place to run your business
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-muted-foreground sm:text-base">
                Ogeemo brings your clients, work, schedule, time, documents, billing and bookkeeping together.
                The benefit is not simply having more tools—it is spending less time searching, re-entering
                information and losing track of what happens next.
              </p>
              <div className="mt-4 rounded-lg border border-primary/10 bg-card p-3">
                <p className="text-xs font-semibold uppercase tracking-wider text-foreground">One connected flow</p>
                <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                  Contacts → Projects &amp; Tasks → Activity &amp; Time → Quotes &amp; Invoices → BKS
                </p>
              </div>
              <div className="mt-5 flex flex-wrap gap-2">
                <Button asChild>
                  <Link href="/contacts">
                    Start with a client <ArrowRight className="ml-2 h-4 w-4" />
                  </Link>
                </Button>
                <Button asChild variant="outline">
                  <Link href="#guided-path">
                    <OgeemoIcon name="learn-ogeemo" className="mr-2 h-4 w-4" /> Explore the guided path
                  </Link>
                </Button>
              </div>
            </CardContent>
          </Card>

          <div className="grid gap-3 sm:grid-cols-2">
            {OVERVIEW_BENEFITS.map((benefit) => {
              const BenefitIcon = benefit.icon;
              return (
                <Card key={benefit.title}>
                  <CardContent className="p-4">
                    <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-primary/15 bg-white shadow-sm">
                      <BenefitIcon className="h-8 w-8" />
                    </div>
                    <h3 className="mt-3 text-sm font-semibold">{benefit.title}</h3>
                    <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                      {benefit.description}
                    </p>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </section>

        <section aria-labelledby="quick-start-title" className="mb-8">
          <div className="mb-4">
            <h2 id="quick-start-title" className="text-xl font-bold font-headline text-primary">
              Your best first steps
            </h2>
            <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
              You do not need to set up every module. Learn the connected flow with one real client and one
              real piece of work; personalize the workspace after that.
            </p>
          </div>
          <Card>
            <CardContent className="p-5 sm:p-6">
              <ol className="space-y-5">
                {QUICK_START_STEPS.map((step, index) => (
                  <li key={step.title} className="flex gap-3">
                    <span
                      aria-hidden="true"
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-sm font-bold text-primary"
                    >
                      {index + 1}
                    </span>
                    <div className="min-w-0 flex-1">
                      <h3 className="font-semibold">{step.title}</h3>
                      <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                        {step.description}
                      </p>
                      <Button asChild size="sm" variant="outline" className="mt-3 h-8">
                        <Link href={step.link.href}>
                          {step.link.label} <ArrowRight className="ml-2 h-3.5 w-3.5" />
                        </Link>
                      </Button>
                    </div>
                  </li>
                ))}
              </ol>
              <div className="mt-5 border-t pt-4 text-sm leading-relaxed text-muted-foreground">
                <p>
                  Next, make your daily tools one click away in the{' '}
                  <Link href="/action-manager/manage" className="font-medium text-primary underline-offset-4 hover:underline">
                    Action Chip Library
                  </Link>
                  . When you are ready for billing or bookkeeping, continue to the{' '}
                  <Link href="/accounting" className="font-medium text-primary underline-offset-4 hover:underline">
                    Accounting Hub
                  </Link>
                  .
                </p>
                <p className="mt-2">
                  Not sure where to go? Ask{' '}
                  <Link href="/co-pilot" className="font-medium text-primary underline-offset-4 hover:underline">
                    Co-Pilot
                  </Link>{' '}
                  for practical guidance as you work.
                </p>
              </div>
            </CardContent>
          </Card>
        </section>

        <section id="guided-path" aria-labelledby="guided-path-title" className="scroll-mt-6">
          <div className="mb-4">
            <h2 id="guided-path-title" className="text-xl font-bold font-headline text-primary">
              Guided path
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Go deeper one lesson at a time. Your checkmarks are saved on this device.
            </p>
          </div>
          <div className="mb-8">
            <div className="mb-2 flex items-center justify-between text-xs font-medium text-muted-foreground">
              <span>
                {completedCount} of {LEARN_STEPS.length} steps complete
              </span>
              <span>{progressPct}%</span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-muted">
              <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${progressPct}%` }} />
            </div>
          </div>

          <div className="space-y-4 pb-6">
            {LEARN_STEPS.map((step, index) => {
              const StepIcon = step.icon;
              const isDone = completed.has(step.id);
              return (
                <Card
                  key={step.id}
                  data-topic={step.id}
                  className={`${isDone ? 'border-primary/30 bg-primary/5' : ''} ${highlighted === step.id ? 'ring-2 ring-primary' : ''}`}
                >
                  <CardContent className="flex gap-4 p-5">
                    <Checkbox
                      checked={isDone}
                      onCheckedChange={() => toggleStep(step.id)}
                      aria-label={`Mark "${step.title}" complete`}
                      className="mt-1"
                    />
                    <div className="flex min-w-0 flex-1 gap-4">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/10">
                        <StepIcon className="h-5 w-5 text-primary" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-[10px] font-black uppercase tracking-[0.2em] text-muted-foreground">
                          Step {index + 1}
                        </p>
                        <h3 className="font-bold text-primary">{step.title}</h3>
                        <p className="mt-1 text-sm text-muted-foreground">{step.description}</p>
                        <div className="mt-3 flex flex-wrap gap-2">
                          {step.links.map((link) => (
                            <Button key={link.href + link.label} asChild size="sm" variant="outline" className="h-8">
                              <Link href={link.href}>{link.label}</Link>
                            </Button>
                          ))}
                        </div>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </section>

        {/* Level 3 library: every tool guide is a chapter here (help-standard). */}
        <div className="space-y-6 pb-6">
          <div className="text-center">
            <h2 className="text-xl font-bold font-headline text-primary">Guides</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Deep dives into individual tools. Every ? in the app lands here.
            </p>
          </div>
          {LEARN_GUIDES.map((section) => (
            <div key={section.group} className="space-y-2">
              <h3 className="text-[10px] font-black uppercase tracking-[0.2em] text-muted-foreground">
                {section.group}
              </h3>
              <div className="grid gap-2 sm:grid-cols-2">
                {section.guides.map((guide) => (
                  <Link
                    key={guide.slug}
                    href={`/learn/guides/${guide.slug}`}
                    data-topic={`guide-${guide.slug}`}
                    className={`group flex items-start gap-3 rounded-lg border p-3 transition-colors hover:border-primary/40 hover:bg-muted/50 ${highlighted === `guide-${guide.slug}` ? 'ring-2 ring-primary' : ''}`}
                  >
                    <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border bg-white p-1 shadow-xs">
                      <OgeemoIcon name={guide.icon} className="h-7 w-7" framed={false} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold">{guide.title}</span>
                        <ArrowRight className="h-3.5 w-3.5 shrink-0 text-primary opacity-0 transition-opacity group-hover:opacity-100" />
                      </div>
                      <p className="mt-0.5 text-xs text-muted-foreground">{guide.description}</p>
                    </div>
                  </Link>
                ))}
              </div>
            </div>
          ))}
        </div>

        <div className="pb-10 text-center">
          <p className="text-xs text-muted-foreground">
            Finished the path? You are ready for everyday work —{' '}
            <Link href="/event-manager" className="underline">
              back to Activity Manager
            </Link>{' '}
            or straight to{' '}
            <Link href="/action-manager" className="underline">
              My Action Chips
            </Link>
            .
          </p>
        </div>
      </div>
    </div>
  );
}