'use client';

import React from 'react';
import { Mail, MessageSquare, Target, CheckCircle, Rocket } from 'lucide-react';
import { OgeemoIcon, type OgeemoIconName } from '@/components/icons/ogeemo-icons';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';

const PlanSection = ({
  phase,
  title,
  objective,
  icon,
  children,
}: {
  phase: string;
  title: string;
  objective: string;
  icon: OgeemoIconName;
  children: React.ReactNode;
}) => (
  <section className="rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.03)] overflow-hidden">
    <div className="flex items-start gap-4 bg-[#eef5f2] dark:bg-emerald-950/35 px-5 py-4 border-b border-slate-200/75 dark:border-slate-800">
      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-slate-200/80 dark:border-slate-700 bg-white dark:bg-slate-900 p-1.5">
        <OgeemoIcon name={icon} className="h-8 w-8" framed={false} />
      </div>
      <div className="min-w-0 space-y-0.5">
        <p className="text-xs font-medium text-[#0c6b53] dark:text-emerald-300">{phase}</p>
        <h2 className="text-base font-semibold text-[#23433a] dark:text-emerald-100 leading-snug">
          {title}
        </h2>
        <p className="text-xs sm:text-sm text-[#23433a]/75 dark:text-emerald-200/75">
          {objective}
        </p>
      </div>
    </div>
    <div className="px-5 py-2">
      <Accordion type="single" collapsible className="w-full">
        {children}
      </Accordion>
    </div>
  </section>
);

const PlanDetail = ({
  title,
  icon: Icon,
  children,
}: {
  title: string;
  icon: React.ElementType;
  children: React.ReactNode;
}) => (
  <AccordionItem value={title} className="border-slate-100 dark:border-slate-800 last:border-b-0">
    <AccordionTrigger className="hover:no-underline py-3.5 text-slate-900 dark:text-slate-100">
      <div className="flex items-center gap-3">
        <Icon className="h-4 w-4 text-[#0c6b53] dark:text-emerald-400 shrink-0" />
        <span className="text-sm font-semibold">{title}</span>
      </div>
    </AccordionTrigger>
    <AccordionContent>
      <div className="prose prose-sm dark:prose-invert max-w-none pl-7 pb-2 text-slate-600 dark:text-slate-300">
        {children}
      </div>
    </AccordionContent>
  </AccordionItem>
);

export default function MarketingManagerPage() {
  return (
    <div className="mx-auto w-full max-w-4xl space-y-6 px-4 py-6 sm:px-8 sm:py-8">
      <header className="flex items-center gap-4">
        <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-2 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
          <OgeemoIcon name="marketing" className="h-10 w-10" framed={false} />
        </div>
        <div className="space-y-0.5">
          <h1 className="text-2xl sm:text-3xl font-bold font-headline tracking-tight text-slate-900 dark:text-slate-100 leading-tight">
            Marketing Manager
          </h1>
          <p className="text-sm sm:text-base text-slate-500 dark:text-slate-400">
            A phased marketing plan for launching Ogeemo to micro and small businesses.
          </p>
        </div>
      </header>

      <div className="space-y-5">
        <PlanSection
          phase="Phase 1 · Pre-Beta"
          title="Build & Prepare"
          objective="Generate initial interest and build a waitlist of qualified beta testers."
          icon="marketing"
        >
          <PlanDetail title="Target Audience" icon={Target}>
            <ul>
              <li>
                <strong>Primary:</strong> Freelancers, solopreneurs, and consultants frustrated with juggling separate tools for projects, CRM, and invoicing.
              </li>
              <li>
                <strong>Secondary:</strong> Small businesses (1–5 employees) looking for an affordable, unified platform to streamline daily operations.
              </li>
            </ul>
          </PlanDetail>
          <PlanDetail title="Key Messaging" icon={MessageSquare}>
            <ul>
              <li>
                <strong>Tagline:</strong> Ogeemo — Your unified business hub.
              </li>
              <li>
                <strong>Value Props:</strong> &ldquo;Stop juggling apps, start running your business.&rdquo; &middot; &ldquo;From to-do to done, all in one place.&rdquo;
              </li>
            </ul>
          </PlanDetail>
          <PlanDetail title="Channels & Actions" icon={CheckCircle}>
            <ul>
              <li>
                <strong>Landing Page:</strong> Showcase the core value proposition with a clear call-to-action to join the beta waitlist.
              </li>
              <li>
                <strong>Social Media (LinkedIn):</strong> Share development updates, practical small-business tips, and workflow polls.
              </li>
              <li>
                <strong>Founder&apos;s Network:</strong> Leverage personal and professional relationships for the first wave of sign-ups.
              </li>
            </ul>
          </PlanDetail>
        </PlanSection>

        <PlanSection
          phase="Phase 2 · Active Beta"
          title="Engage & Refine"
          objective="Onboard beta users, gather focused feedback, and identify power users."
          icon="ogeemo-community"
        >
          <PlanDetail title="Onboarding" icon={CheckCircle}>
            <ul>
              <li>
                <strong>Phased Invites:</strong> Send invites in small batches (10–20 users at a time) from the waitlist to provide responsive support.
              </li>
              <li>
                <strong>Personal Welcome:</strong> Send a personal welcome message explaining how to get started and share feedback.
              </li>
            </ul>
          </PlanDetail>
          <PlanDetail title="Feedback Loop" icon={MessageSquare}>
            <ul>
              <li>
                <strong>In-App Feedback Tool:</strong> Make it easy to report bugs or suggest improvements directly inside Ogeemo.
              </li>
              <li>
                <strong>Community Forum:</strong> Give beta testers a dedicated space to share workflows, ask questions, and connect with the team.
              </li>
              <li>
                <strong>Weekly Check-Ins:</strong> Gather concise feedback on specific features after each release.
              </li>
            </ul>
          </PlanDetail>
          <PlanDetail title="Content & Engagement" icon={Mail}>
            <ul>
              <li>
                <strong>Weekly Updates:</strong> Share concise release notes highlighting bug fixes, requested features, and quick tips.
              </li>
              <li>
                <strong>Identify Champions:</strong> Partner with the most engaged early adopters for testimonials and case studies.
              </li>
            </ul>
          </PlanDetail>
        </PlanSection>

        <PlanSection
          phase="Phase 3 · Post-Beta"
          title="Launch & Grow"
          objective="Turn beta momentum into a public launch and steady customer growth."
          icon="reports-hub"
        >
          <PlanDetail title="Launch Strategy" icon={Rocket}>
            <ul>
              <li>
                <strong>Beta User Offer:</strong> Provide a Founder&apos;s Discount to beta testers as a thank-you when converting to paid plans.
              </li>
              <li>
                <strong>Public Announcement:</strong> Announce the launch on LinkedIn with real customer stories and workflow highlights.
              </li>
            </ul>
          </PlanDetail>
          <PlanDetail title="Growth Tactics" icon={CheckCircle}>
            <ul>
              <li>
                <strong>Educational Guides:</strong> Publish practical articles solving real bookkeeping, invoicing, and scheduling pain points.
              </li>
              <li>
                <strong>Testimonials & Case Studies:</strong> Highlight beta champions on the website and onboarding materials.
              </li>
              <li>
                <strong>Continuous Feedback:</strong> Keep the in-app feedback loop active to guide the ongoing product roadmap.
              </li>
            </ul>
          </PlanDetail>
        </PlanSection>
      </div>
    </div>
  );
}
