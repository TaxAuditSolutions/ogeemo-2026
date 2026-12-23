'use client';

import { SiteHeader } from "@/components/landing/header";
import { SiteFooter } from "@/components/landing/footer";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import Link from 'next/link';
import { useAuth } from "@/context/auth-context";
import {
    ArrowRight,
    BookOpenCheck,
    CalendarCheck,
    CheckCircle2,
    Clock,
    Code2,
    Compass,
    Crown,
    Database,
    FileSpreadsheet,
    FileText,
    FolderSync,
    Handshake,
    HeartHandshake,
    Lock,
    Quote,
    Receipt,
    Scale,
    ShieldCheck,
    Sparkles,
    Users,
    Wrench,
    Zap
} from 'lucide-react';
import { OGEEMO_ICONS, OgeemoIcon } from '@/components/icons/ogeemo-icons';
import { useState } from 'react';
import { FOUNDING_OFFER, STANDARD_TRIAL_DAYS, foundingClaimLabel } from '@/lib/launch-offer';
import { SUBSCRIPTION_FEE } from '@/lib/constants';

type Role = 'solo' | 'builder' | 'partner';

const ROLES: { value: Role; label: string; hint: string }[] = [
    { value: 'solo', label: 'Service Business / Operator', hint: 'I need to run my business' },
    { value: 'partner', label: 'Accountant / Partner', hint: 'I am evaluating the system' },
    { value: 'builder', label: 'Community Member', hint: 'I want to build with peers' },
];

const BUSINESS_INTENTS = [
    {
        icon: OGEEMO_ICONS['accounting-hub'],
        title: 'Get my books in order',
        description: 'Built-in cash-based bookkeeping and tax-ready ledgers.',
        href: '/for-accountants',
    },
    {
        icon: OGEEMO_ICONS['crm-hub'],
        title: 'Track clients & leads',
        description: 'One CRM for contacts, clients, and follow-ups.',
        href: '/solutions',
    },
    {
        icon: OGEEMO_ICONS['quote-manager'],
        title: 'Quote & invoice jobs',
        description: 'Smart quotes, estimates, and automated invoicing.',
        href: '/lead-to-ledger',
    },
    {
        icon: OGEEMO_ICONS['calendar'],
        title: 'Manage my time & team',
        description: 'The Calendar: schedule, dispatch, and time control.',
        href: '/features',
    },
    {
        icon: OGEEMO_ICONS['ogeemo-web'],
        title: 'Not sure yet',
        description: 'Show me everything Ogeemo can do.',
        href: '/explore',
    },
];

const CORE_WORKFLOW_STEPS = [
    {
        step: '01',
        icon: OGEEMO_ICONS['create-quote'],
        stage: 'Lead / Quote',
        title: 'Send a clear estimate in minutes',
        description: 'Pull client details from your Contact Hub, add reusable service items, and send a branded quote ready for approval.',
    },
    {
        step: '02',
        icon: OGEEMO_ICONS['calendar'],
        stage: 'Scheduled Time',
        title: 'Book the job on your calendar',
        description: 'Approved quotes turn into work orders and scheduled calendar slots for you or your crew — with zero double-entry.',
    },
    {
        step: '03',
        icon: OGEEMO_ICONS['work-orders'],
        stage: 'Delivered Work',
        title: 'Track time, notes, and receipts',
        description: 'Log work sessions, attach job photos or expense receipts, and keep every task visible in your client project workspace.',
    },
    {
        step: '04',
        icon: OGEEMO_ICONS['create-invoice'],
        stage: 'Paid Invoice & Ledger Entry',
        title: 'Turn finished work into a paid invoice',
        description: 'Convert tracked hours and approved quotes into an invoice in one click, and post payments straight to your tax-ready ledger.',
    },
];

export function Gateway() {
    const { user, isLoading } = useAuth();
    const [role, setRole] = useState<Role | null>('solo');

    const highlight = (door: Role) =>
        role === door
            ? 'ring-2 ring-primary shadow-2xl border-primary/40'
            : 'ring-0 shadow-lg border-primary/10';

    return (
        <div className="flex flex-col min-h-screen bg-background">
            <SiteHeader />

            <main className="flex-1">
                {/* 1. Hero Section: Utility First */}
                <section className="relative w-full py-16 md:py-24 overflow-hidden bg-gradient-to-b from-primary/5 to-background text-foreground border-b">
                    <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[700px] h-[700px] bg-primary/5 rounded-full blur-3xl opacity-50" />
                    <div className="container px-4 max-w-6xl mx-auto relative z-10 text-center space-y-6">
                        <Badge className="bg-primary/10 text-primary hover:bg-primary/10 border-primary/20 px-4 py-1 rounded-full uppercase tracking-widest text-[10px] font-bold">
                            All-In-One Business Operating System
                        </Badge>
                        <h1 className="text-4xl md:text-6xl font-bold font-headline text-primary tracking-tight leading-tight max-w-4xl mx-auto">
                            Quote a job, schedule the work, and send the invoice — without switching tabs.
                        </h1>
                        <p className="text-xl text-muted-foreground max-w-3xl mx-auto leading-relaxed font-medium">
                            Ogeemo brings your client CRM, quotes, work orders, calendar, time tracking, and built-in cash-based bookkeeping into one connected system — for one flat ${SUBSCRIPTION_FEE}/month price.
                        </p>

                        <div className="flex flex-wrap justify-center gap-4 pt-2">
                            <Button asChild size="lg" className="h-14 px-8 text-lg font-bold shadow-lg">
                                <Link href="/register">Start Your {STANDARD_TRIAL_DAYS}-Day Free Trial <ArrowRight className="ml-2 h-5 w-5" /></Link>
                            </Button>
                            <Button asChild variant="outline" size="lg" className="h-14 px-8 text-lg font-bold">
                                <Link href="/lead-to-ledger">See How the Workflow Connects</Link>
                            </Button>
                        </div>

                        {/* Role toggle */}
                        <div className="pt-4">
                            <p className="text-xs uppercase tracking-widest text-muted-foreground mb-3">
                                Jump straight to your focus (optional)
                            </p>
                            <div className="flex flex-wrap justify-center gap-2">
                                {ROLES.map((r) => (
                                    <Button
                                        key={r.value}
                                        variant={role === r.value ? 'default' : 'outline'}
                                        size="sm"
                                        onClick={() => setRole(role === r.value ? null : r.value)}
                                        className="rounded-full"
                                        title={r.hint}
                                    >
                                        {r.label}
                                    </Button>
                                ))}
                            </div>
                        </div>
                    </div>
                </section>

                {/* 2. Intent-Driven Doors (Business Operations First) */}
                <section className="py-16 md:py-20 border-b">
                    <div className="container px-4 max-w-6xl mx-auto">
                        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 items-start">

                            {/* Door A: Business Operations (Primary) */}
                            <Card className={`border transition-all duration-300 h-full flex flex-col ${highlight('solo')}`}>
                                <CardHeader>
                                    <div className="mb-4 w-fit rounded-xl border bg-white p-1.5 shadow-xs">
                                        <OgeemoIcon name="my-menu" className="h-10 w-10" framed={false} />
                                    </div>
                                    <CardTitle className="text-2xl font-bold font-headline">I need to run my business</CardTitle>
                                    <CardDescription>All your client work, scheduling, and bookkeeping in one connected system.</CardDescription>
                                </CardHeader>
                                <CardContent className="space-y-3 flex-1 flex flex-col">
                                    <div className="space-y-2 flex-1">
                                        {BUSINESS_INTENTS.map((intent) => (
                                            <Link
                                                key={intent.href + intent.title}
                                                href={intent.href}
                                                className="flex items-center gap-3 p-3 rounded-xl border border-primary/10 bg-background hover:bg-primary/5 hover:border-primary/30 transition-all group"
                                            >
                                                <intent.icon className="h-6 w-6 shrink-0" />
                                                <span className="flex-1 min-w-0">
                                                    <span className="block text-sm font-bold text-foreground">{intent.title}</span>
                                                    <span className="block text-xs text-muted-foreground truncate">{intent.description}</span>
                                                </span>
                                                <ArrowRight className="h-4 w-4 text-muted-foreground group-hover:text-primary group-hover:translate-x-0.5 transition-all shrink-0" />
                                            </Link>
                                        ))}
                                    </div>
                                    <Button asChild variant="outline" className="w-full">
                                        <Link href="/solutions">Explore Industry Solutions</Link>
                                    </Button>
                                </CardContent>
                            </Card>

                            {/* Door B: Accountants, Bookkeepers & Partners */}
                            <Card className={`border transition-all duration-300 h-full flex flex-col ${highlight('partner')}`}>
                                <CardHeader>
                                    <div className="mb-4 w-fit rounded-xl border bg-white p-1.5 shadow-xs">
                                        <OgeemoIcon name="accounting-hub" className="h-10 w-10" framed={false} />
                                    </div>
                                    <CardTitle className="text-2xl font-bold font-headline">I&apos;m evaluating or partnering</CardTitle>
                                    <CardDescription>Built for accountants, bookkeepers, and service partners.</CardDescription>
                                </CardHeader>
                                <CardContent className="space-y-4 flex-1 flex flex-col">
                                    <ul className="space-y-3 text-sm text-muted-foreground leading-relaxed flex-1">
                                        <li className="flex items-start gap-2"><OgeemoIcon name="workflows" className="h-4 w-4 mt-0.5 shrink-0" /> A quick-action command bar and automated step-by-step workflows that turn any scheduled job or note directly into an invoice.</li>
                                        <li className="flex items-start gap-2"><OgeemoIcon name="audit-readiness" className="h-4 w-4 mt-0.5 shrink-0" /> Built-in cash-based bookkeeping and tax-ready ledgers with every transaction linked to its source receipt.</li>
                                        <li className="flex items-start gap-2"><OgeemoIcon name="user-manager" className="h-4 w-4 mt-0.5 shrink-0" /> Multi-company workspace switching for accountants, bookkeepers, and fractional operators.</li>
                                    </ul>
                                    <Button asChild size="lg" variant="outline" className="w-full font-bold">
                                        <Link href="/partners">Review Partnership Paths</Link>
                                    </Button>
                                    <Button asChild variant="ghost" size="sm" className="w-full text-muted-foreground">
                                        <Link href="/features">See the Full Feature Set <ArrowRight className="ml-2 h-4 w-4" /></Link>
                                    </Button>
                                </CardContent>
                            </Card>

                            {/* Door C: Peer Community (Included Free) */}
                            <Card className={`border transition-all duration-300 h-full flex flex-col ${highlight('builder')}`}>
                                <CardHeader>
                                    <div className="mb-4 w-fit rounded-xl border bg-white p-1.5 shadow-xs">
                                        <OgeemoIcon name="ogeemo-community" className="h-10 w-10" framed={false} />
                                    </div>
                                    <CardTitle className="text-2xl font-bold font-headline">I&apos;m here for the community</CardTitle>
                                    <CardDescription>Free peer &amp; founder forum included with every active client account.</CardDescription>
                                </CardHeader>
                                <CardContent className="space-y-4 flex-1 flex flex-col">
                                    <ul className="space-y-3 text-sm text-muted-foreground leading-relaxed flex-1">
                                        <li className="flex items-start gap-2"><Users className="h-4 w-4 text-primary mt-0.5 shrink-0" /> Connect with fellow business owners, share referrals, and compare real operational workflows.</li>
                                        <li className="flex items-start gap-2"><Sparkles className="h-4 w-4 text-primary mt-0.5 shrink-0" /> Vote directly on the product roadmap and message the Founders in one place.</li>
                                        <li className="flex items-start gap-2"><Zap className="h-4 w-4 text-primary mt-0.5 shrink-0" /> One flat subscription — every software module unlocked, no paywalled tiers.</li>
                                    </ul>
                                    <Button asChild size="lg" className="w-full font-bold">
                                        <Link href="/pricing">See Pricing &amp; Free Community</Link>
                                    </Button>
                                    <Button asChild variant="ghost" size="sm" className="w-full text-muted-foreground">
                                        <Link href="/about">Read our story <ArrowRight className="ml-2 h-4 w-4" /></Link>
                                    </Button>
                                </CardContent>
                            </Card>
                        </div>

                        {/* Returning members */}
                        <div className="mt-12 text-center">
                            {!isLoading && user ? (
                                <Button asChild size="lg" className="h-14 px-10 text-lg font-bold shadow-lg">
                                    <Link href="/event-manager">Welcome back — Go to the Ogeemo Suite <ArrowRight className="ml-2 h-5 w-5" /></Link>
                                </Button>
                            ) : (
                                <Button asChild size="lg" variant="ghost" className="text-muted-foreground">
                                    <Link href="/login">Already a client? Log in to the Suite</Link>
                                </Button>
                            )}
                        </div>
                    </div>
                </section>

                {/* 3. Core End-to-End Workflow Section */}
                <section className="py-20 border-b bg-muted/20">
                    <div className="container px-4 max-w-6xl mx-auto space-y-12">
                        <div className="text-center max-w-3xl mx-auto space-y-4">
                            <Badge className="bg-primary/10 text-primary hover:bg-primary/10 border-primary/20 px-4 py-1 rounded-full uppercase tracking-widest text-[10px] font-bold">
                                End-to-End Daily Workflow
                            </Badge>
                            <h2 className="text-3xl md:text-5xl font-bold font-headline text-primary tracking-tight">
                                From first quote to paid invoice in four connected steps.
                            </h2>
                            <p className="text-lg text-muted-foreground leading-relaxed">
                                Stop re-typing the same client info across scattered spreadsheets, calendar apps, and invoicing tools. In Ogeemo, each step feeds the next automatically.
                            </p>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                            {CORE_WORKFLOW_STEPS.map((item) => {
                                const Icon = item.icon;
                                return (
                                    <Card key={item.step} className="border border-primary/15 bg-card shadow-md flex flex-col">
                                        <CardHeader className="pb-3">
                                            <div className="flex items-center justify-between mb-2">
                                                <div className="h-12 w-12 rounded-xl border bg-white p-1.5 shadow-xs flex items-center justify-center">
                                                    <Icon className="h-9 w-9" />
                                                </div>
                                                <span className="text-xs font-mono font-bold uppercase tracking-widest text-primary/70">
                                                    Step {item.step} • {item.stage}
                                                </span>
                                            </div>
                                            <CardTitle className="text-lg font-bold font-headline leading-snug">
                                                {item.title}
                                            </CardTitle>
                                        </CardHeader>
                                        <CardContent className="text-sm text-muted-foreground leading-relaxed flex-1">
                                            {item.description}
                                        </CardContent>
                                    </Card>
                                );
                            })}
                        </div>

                        <div className="flex flex-wrap items-center justify-center gap-3 text-xs font-bold uppercase tracking-wider text-primary pt-2">
                            <span>Lead / Quote</span>
                            <ArrowRight className="h-4 w-4 text-muted-foreground" />
                            <span>Scheduled Time</span>
                            <ArrowRight className="h-4 w-4 text-muted-foreground" />
                            <span>Delivered Work</span>
                            <ArrowRight className="h-4 w-4 text-muted-foreground" />
                            <span>Paid Invoice &amp; Ledger Entry</span>
                        </div>
                    </div>
                </section>

                {/* 4. Trust, Data Ownership & Easy Migration Section */}
                <section className="py-20 border-b">
                    <div className="container px-4 max-w-6xl mx-auto space-y-16">
                        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                            {/* Block 1: Your Data Stays Yours */}
                            <Card className="border-2 border-primary/15 bg-card shadow-lg">
                                <CardHeader>
                                    <div className="flex items-center gap-2 text-primary text-xs font-bold uppercase tracking-widest mb-2">
                                        <FolderSync className="h-4 w-4" /> Data Ownership &amp; Security
                                    </div>
                                    <CardTitle className="text-2xl md:text-3xl font-bold font-headline">
                                        Your Data Stays Yours. Always.
                                    </CardTitle>
                                    <CardDescription className="text-base leading-relaxed">
                                        Your invoices, receipts, and financial records mirror directly to your own Google Drive in standard, readable PDF and CSV formats — so you are never locked into a proprietary vault.
                                    </CardDescription>
                                </CardHeader>
                                <CardContent className="space-y-4">
                                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
                                        <div className="rounded-xl border border-primary/15 bg-primary/5 p-3 space-y-1">
                                            <div className="flex items-center gap-1.5 font-bold text-xs text-primary">
                                                <Lock className="h-3.5 w-3.5 shrink-0" /> Encrypted Transit &amp; Rest
                                            </div>
                                            <p className="text-xs text-muted-foreground">TLS in transit and encrypted cloud storage backed by Google Cloud / Firebase.</p>
                                        </div>
                                        <div className="rounded-xl border border-primary/15 bg-primary/5 p-3 space-y-1">
                                            <div className="flex items-center gap-1.5 font-bold text-xs text-primary">
                                                <ShieldCheck className="h-3.5 w-3.5 shrink-0" /> Role-Based Access
                                            </div>
                                            <p className="text-xs text-muted-foreground">Granular Viewer, Editor, and Admin permissions per company workspace.</p>
                                        </div>
                                        <div className="rounded-xl border border-primary/15 bg-primary/5 p-3 space-y-1">
                                            <div className="flex items-center gap-1.5 font-bold text-xs text-primary">
                                                <Database className="h-3.5 w-3.5 shrink-0" /> Instant Export
                                            </div>
                                            <p className="text-xs text-muted-foreground">Export your full client list, time logs, and ledgers anytime with zero exit fees.</p>
                                        </div>
                                    </div>
                                </CardContent>
                            </Card>

                            {/* Block 2: Switch Without Starting Over */}
                            <Card className="border-2 border-primary/15 bg-card shadow-lg">
                                <CardHeader>
                                    <div className="flex items-center gap-2 text-primary text-xs font-bold uppercase tracking-widest mb-2">
                                        <FileSpreadsheet className="h-4 w-4" /> Low-Risk Onboarding
                                    </div>
                                    <CardTitle className="text-2xl md:text-3xl font-bold font-headline">
                                        Switch Without Starting Over.
                                    </CardTitle>
                                    <CardDescription className="text-base leading-relaxed">
                                        Moving from QuickBooks, Xero, HoneyBook, or spreadsheets doesn&apos;t mean rebuilding your business from scratch. Bring your existing records in minutes.
                                    </CardDescription>
                                </CardHeader>
                                <CardContent className="space-y-3 text-sm text-muted-foreground">
                                    <div className="flex items-start gap-2.5">
                                        <CheckCircle2 className="h-4 w-4 text-primary shrink-0 mt-1" />
                                        <span><strong className="text-foreground">CSV Bank &amp; Statement Imports:</strong> Upload bank and credit card statements via CSV and reconcile transactions against your ledger.</span>
                                    </div>
                                    <div className="flex items-start gap-2.5">
                                        <CheckCircle2 className="h-4 w-4 text-primary shrink-0 mt-1" />
                                        <span><strong className="text-foreground">Opening Balances &amp; Custom Numbering:</strong> Set starting bank/loan balances and continue your existing invoice and quote numbering sequence seamlessly.</span>
                                    </div>
                                    <div className="flex items-start gap-2.5">
                                        <CheckCircle2 className="h-4 w-4 text-primary shrink-0 mt-1" />
                                        <span><strong className="text-foreground">AI Receipt &amp; Document Intake:</strong> Drop existing PDF or image receipts into the intake queue to extract vendor, date, tax, and total automatically.</span>
                                    </div>
                                </CardContent>
                            </Card>
                        </div>

                        {/* Block 3: Accountant-Ready & Operator Endorsements */}
                        <div className="space-y-6">
                            <div className="text-center max-w-2xl mx-auto space-y-2">
                                <Badge variant="outline" className="text-primary border-primary/30 uppercase tracking-widest text-[10px] font-bold">
                                    Accountant-Ready by Design
                                </Badge>
                                <h3 className="text-2xl md:text-4xl font-bold font-headline text-foreground">
                                    Built by tax audit specialists for everyday operators.
                                </h3>
                                <p className="text-sm text-muted-foreground">
                                    Created by the team behind Tax Audit Solutions Inc. so your daily workflow produces clean, CRA-ready books your accountant can trust immediately.
                                </p>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                                <Card className="bg-muted/20 border border-primary/10">
                                    <CardContent className="pt-6 space-y-3">
                                        <Quote className="h-6 w-6 text-primary/40" />
                                        <p className="text-sm text-foreground leading-relaxed italic">
                                            &quot;Having every ledger entry linked directly to the source receipt and invoice cuts year-end tax prep and audit verification down from days to minutes.&quot;
                                        </p>
                                        <p className="text-xs font-bold text-muted-foreground uppercase tracking-wider">
                                            — Tax &amp; Bookkeeping Practice Workflow Benchmark
                                        </p>
                                    </CardContent>
                                </Card>
                                <Card className="bg-muted/20 border border-primary/10">
                                    <CardContent className="pt-6 space-y-3">
                                        <Quote className="h-6 w-6 text-primary/40" />
                                        <p className="text-sm text-foreground leading-relaxed italic">
                                            &quot;Instead of copying hours from a calendar into a separate invoicing app every Friday, approved work orders and time logs turn into invoices in one click.&quot;
                                        </p>
                                        <p className="text-xs font-bold text-muted-foreground uppercase tracking-wider">
                                            — Field &amp; Trades Operations Workflow Benchmark
                                        </p>
                                    </CardContent>
                                </Card>
                                <Card className="bg-muted/20 border border-primary/10">
                                    <CardContent className="pt-6 space-y-3">
                                        <Quote className="h-6 w-6 text-primary/40" />
                                        <p className="text-sm text-foreground leading-relaxed italic">
                                            &quot;One login lets me switch between client companies cleanly, review their receipt intake, and keep every file organized in their own Google Drive.&quot;
                                        </p>
                                        <p className="text-xs font-bold text-muted-foreground uppercase tracking-wider">
                                            — Fractional Consultant &amp; Bookkeeper Workflow Benchmark
                                        </p>
                                    </CardContent>
                                </Card>
                            </div>
                        </div>
                    </div>
                </section>

                {/* 5. Practical Flat Pricing & Secondary Manifesto / Founding 100 Section */}
                <section className="py-20 border-b bg-muted/30">
                    <div className="container px-4 max-w-6xl mx-auto space-y-10">
                        <div className="text-center max-w-3xl mx-auto space-y-4">
                            <Badge className="bg-primary/10 text-primary hover:bg-primary/10 border-primary/20 px-4 py-1 rounded-full uppercase tracking-widest text-[10px] font-bold">
                                Predictable Overhead • Zero Tier Walls
                            </Badge>
                            <h2 className="text-3xl md:text-5xl font-bold font-headline text-primary">
                                One flat ${SUBSCRIPTION_FEE}/month subscription for up to 5 users.
                            </h2>
                            <p className="text-lg text-muted-foreground leading-relaxed">
                                Most business software punishes you with per-seat price hikes and locked &quot;Pro&quot; modules. Ogeemo gives every client the complete suite for ${SUBSCRIPTION_FEE}/month (up to 5 seats, +$5/month per additional seat) with a lifetime price lock.
                            </p>
                        </div>
                        <div className="grid gap-8 md:grid-cols-3 text-center md:text-left">
                            <div className="space-y-2">
                                <div className="mx-auto md:mx-0 h-12 w-12 rounded-xl border bg-white p-1.5 shadow-xs flex items-center justify-center">
                                    <OgeemoIcon name="accounting-hub" className="h-9 w-9" framed={false} />
                                </div>
                                <h3 className="font-bold text-lg">Stop paying the growth tax</h3>
                                <p className="text-sm text-muted-foreground leading-relaxed">
                                    One flat ${SUBSCRIPTION_FEE}/month covers up to 5 team members with every feature unlocked — bookkeeping, CRM, quoting, payroll, projects, and AI receipt intake.
                                </p>
                            </div>
                            <div className="space-y-2">
                                <div className="mx-auto md:mx-0 h-12 w-12 rounded-xl border bg-white p-1.5 shadow-xs flex items-center justify-center">
                                    <OgeemoIcon name="google-apps" className="h-9 w-9" framed={false} />
                                </div>
                                <h3 className="font-bold text-lg">Google Drive record mirroring</h3>
                                <p className="text-sm text-muted-foreground leading-relaxed">
                                    Your receipts, invoices, and audit trails mirror into your own Google Drive and tax-ready ledgers. Export everything anytime — no vendor lock-in, ever.
                                </p>
                            </div>
                            <div className="space-y-2">
                                <div className="mx-auto md:mx-0 h-12 w-12 rounded-xl border bg-white p-1.5 shadow-xs flex items-center justify-center">
                                    <OgeemoIcon name="ogeemo-community" className="h-9 w-9" framed={false} />
                                </div>
                                <h3 className="font-bold text-lg">{FOUNDING_OFFER.headline}: {FOUNDING_OFFER.terms}</h3>
                                <p className="text-sm text-muted-foreground leading-relaxed">
                                    The first {FOUNDING_OFFER.totalSpots} clients get 6 months free, then {FOUNDING_OFFER.lifetimePrice} — plus free access to the Ogeemo Community &amp; Founders Forum for your whole team.
                                    {foundingClaimLabel() ? ` (${foundingClaimLabel()})` : ''}
                                </p>
                            </div>
                        </div>
                    </div>
                </section>

                {/* 6. Final CTA Section */}
                <section className="py-24 bg-primary text-primary-foreground text-center">
                    <div className="container px-4 text-center space-y-8">
                        <blockquote className="max-w-2xl mx-auto space-y-2">
                            <p className="text-primary-foreground/90 text-lg md:text-xl font-medium italic">
                                &quot;We built one dependable operating system for the people doing the real work.&quot;
                            </p>
                            <footer className="text-sm uppercase tracking-widest text-primary-foreground/60">— The Ogeemo founding team</footer>
                        </blockquote>
                        <h2 className="text-3xl md:text-5xl font-bold font-headline">Ready to run your business in one place?</h2>
                        <p className="text-primary-foreground/80 text-xl max-w-2xl mx-auto">
                            Get all your client work, scheduling, invoicing, and bookkeeping in one connected system — plus free Community membership for your account.
                        </p>
                        <div className="flex flex-wrap justify-center gap-4 pt-4">
                            <Button asChild size="lg" variant="secondary" className="h-14 px-10 text-xl font-bold shadow-2xl">
                                <Link href="/register">Start Your Free Trial</Link>
                            </Button>
                            <Button asChild size="lg" variant="outline" className="bg-transparent border-primary-foreground text-primary-foreground hover:bg-primary-foreground hover:text-primary">
                                <Link href="/contact">Get in Touch</Link>
                            </Button>
                        </div>
                    </div>
                </section>
            </main>

            <SiteFooter />
        </div>
    );
}