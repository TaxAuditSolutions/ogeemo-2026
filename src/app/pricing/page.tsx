'use client';

import { SiteHeader } from "@/components/landing/header";
import { SiteFooter } from "@/components/landing/footer";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import Link from 'next/link';
import {
    Check,
    Scale,
    ShieldCheck,
    Users,
    Handshake,
    GraduationCap,
    Crown,
    HelpCircle,
    BookOpen,
    Briefcase,
    CreditCard,
    Mic,
    ArrowRight,
    CheckCircle2
} from 'lucide-react';
import { ImagePlaceholder } from '@/components/ui/image-placeholder';
import { SUBSCRIPTION_FEE } from '@/lib/constants';
import { Separator } from '@/components/ui/separator';
import { FOUNDING_OFFER, STANDARD_TRIAL_DAYS, foundingClaimLabel, foundingCloseLabel } from '@/lib/launch-offer';

const COMPARISON_ROWS = [
    {
        need: "Quoting, Scheduling & Field Ops",
        separateApps: "Jobber (annual USD → CAD)",
        solo: "$41 – $213 CAD/mo",
        team: "$213 – $327 CAD/mo",
    },
    {
        need: "Accounting, Invoicing & Tax",
        separateApps: "QuickBooks Online Canada",
        solo: "$30 CAD/mo",
        team: "$110 CAD/mo",
    },
    {
        need: "Client CRM & Pipeline",
        separateApps: "HubSpot Starter (USD → CAD)",
        solo: "$10 – $29 CAD/mo",
        team: "$30 – $143 CAD/mo",
    },
    {
        need: "Receipts & Time Tracking",
        separateApps: "Dext / Toggl / Add-ons",
        solo: "$15 – $35 CAD/mo",
        team: "$45 – $105 CAD/mo",
    },
] as const;

const HIDDEN_TAXES = [
    {
        number: "01.",
        title: "No Month-to-Month Penalty",
        description:
            "Many competitors advertise low annual rates that jump significantly if you choose to pay monthly. Ogeemo is $70 CAD/month, period—no lock-in required.",
    },
    {
        number: "02.",
        title: "No USD Exchange-Rate Roulette",
        description:
            "Because Ogeemo bills directly in Canadian Dollars, you never have to worry about USD/CAD swings or the extra ~2.5% foreign transaction fees on your business credit card.",
    },
    {
        number: "03.",
        title: "No Broken Accounting Syncs",
        description:
            "Because our BKS General Ledger is built right into Ogeemo, every approved quote, logged hour, receipt, and paid invoice updates your books automatically. No QuickBooks bill, no third-party sync connectors, and no paying a bookkeeper to clean up duplicate entries.",
    },
] as const;

const CORE_PLAN_FEATURES = [
    {
        icon: Users,
        title: "Client & CRM Hub",
        description: "Track every lead, active Client, history, and document in one place.",
    },
    {
        icon: Briefcase,
        title: "Activity Manager",
        description: "Quoting, job scheduling, work orders, and mobile time tracking.",
    },
    {
        icon: BookOpen,
        title: "Built-In BKS General Ledger",
        description:
            "Audit-ready double-entry accounting, invoicing, tax tracking, and free CSV bank reconciliation (no QuickBooks or Xero required).",
    },
    {
        icon: CreditCard,
        title: "Online Invoice Payments (via Helcim)",
        description:
            "Connect your own Helcim account to accept cards and ACH/EFT directly on Client invoices with $0 extra platform fees from Ogeemo.",
    },
    {
        icon: Mic,
        title: "Ogeemo Co-Pilot",
        description:
            "Fast, private Voice-to-Text command input and smart workflow assistance built right in.",
    },
] as const;

const ADDITIONAL_SUITE_MODULES = [
    "Neural AI Ingestion Terminal — turn receipts and files into structured, audit-ready entries",
    "Integrated Payroll & Remittances",
    "GDrive Dual-Mirror Management",
    "Project & Job Tracker with Kanban Boards",
    "Inventory Manager & POS",
    "Capital Asset Management (CCA)",
    "Hytexercise Wellness Manager — wellness activity logs for you and your team",
    "Data Portability & Secure Backups",
] as const;

export default function PricingPage() {
    const foundingMeta = [
        foundingClaimLabel(),
        foundingCloseLabel() ? `Closes ${foundingCloseLabel()}` : null,
    ]
        .filter(Boolean)
        .join(' · ');

    return (
        <div className="flex flex-col min-h-screen bg-background">
            <SiteHeader />

            <main className="flex-1 text-foreground">
                {/* 1. Pricing Hero */}
                <section className="py-20 md:py-28 bg-slate-950 text-white border-b border-white/10 relative overflow-hidden">
                    <div className="container px-4 mx-auto text-center max-w-4xl space-y-6 relative z-10">
                        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-amber-400">
                            Canadian Business Operating System · CAD Pricing
                        </p>

                        <h1 className="text-4xl sm:text-5xl md:text-6xl font-bold font-headline tracking-tight leading-[1.08] text-white text-balance">
                            ONE Business. ONE System.{" "}
                            <span className="text-primary tabular-nums">$70 CAD/month.</span>
                        </h1>

                        <p className="max-w-2xl mx-auto text-slate-300 text-lg md:text-xl leading-relaxed text-pretty">
                            Stop paying the fragmented software tax. Replace your CRM, job scheduler, time tracker, and QuickBooks subscription with a single, audit-ready Business Operating System—built for Canadian small businesses, priced in CAD, with zero per-seat traps.
                        </p>

                        <div className="pt-4 flex flex-col items-center gap-4">
                            <div className="flex flex-col sm:flex-row items-center justify-center gap-3 w-full sm:w-auto">
                                <Button asChild size="lg" className="h-14 px-8 text-lg font-bold shadow-lg w-full sm:w-auto">
                                    <Link href="/register" className="inline-flex items-center gap-2">
                                        Start Your Trial — $70 CAD/mo
                                        <ArrowRight className="h-5 w-5" />
                                    </Link>
                                </Button>
                                <Button
                                    asChild
                                    variant="outline"
                                    size="lg"
                                    className="h-14 px-7 text-base font-semibold bg-transparent border-white/25 text-white hover:bg-white/10 w-full sm:w-auto"
                                >
                                    <Link href="/about#ethics">Compare Our Ethics</Link>
                                </Button>
                            </div>
                            <p className="text-sm text-slate-300 font-medium tracking-wide">
                                No contracts. &nbsp;|&nbsp; No USD surprises. &nbsp;|&nbsp; Cancel anytime.
                            </p>
                        </div>
                    </div>

                    <div className="absolute inset-0 opacity-10 pointer-events-none">
                        <ImagePlaceholder id="pitch-strategy" className="object-cover" />
                    </div>
                </section>

                {/* 2. See What You Stop Paying For (Comparison Table + Annual Savings) */}
                <section className="py-20 md:py-24 bg-background border-b border-slate-200 dark:border-slate-800">
                    <div className="container px-4 mx-auto max-w-6xl space-y-12">
                        <div className="max-w-3xl space-y-4">
                            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">
                                Cost Comparison
                            </p>
                            <h2 className="text-3xl md:text-4xl font-bold font-headline tracking-tight text-foreground text-balance">
                                See What You Stop Paying For
                            </h2>
                            <p className="text-base md:text-lg text-muted-foreground leading-relaxed">
                                Most small service businesses end up stitching together 3 or 4 disconnected apps just to quote a Client, log the work, and keep the books straight. With Ogeemo, your Lead-to-Ledger workflow—including a built-in BKS General Ledger—is all under one roof.
                            </p>
                        </div>

                        {/* Comparison Table */}
                        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-card shadow-sm overflow-hidden">
                            <div className="overflow-x-auto">
                                <table className="w-full text-left border-collapse min-w-[680px]">
                                    <thead>
                                        <tr className="bg-slate-50 dark:bg-slate-900/70 border-b border-slate-200 dark:border-slate-800">
                                            <th className="py-4 px-6 text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                                                What You Need
                                            </th>
                                            <th className="py-4 px-6 text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                                                Typical Separate Apps
                                            </th>
                                            <th className="py-4 px-6 text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 text-right">
                                                Solo Operator (1 User)
                                            </th>
                                            <th className="py-4 px-6 text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 text-right">
                                                Small Team (3–5 Users)
                                            </th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-sm md:text-base">
                                        {COMPARISON_ROWS.map((row) => (
                                            <tr
                                                key={row.need}
                                                className="hover:bg-slate-50/70 dark:hover:bg-slate-900/40 transition-colors"
                                            >
                                                <td className="py-4 px-6 font-semibold text-foreground">
                                                    {row.need}
                                                </td>
                                                <td className="py-4 px-6 text-muted-foreground">
                                                    {row.separateApps}
                                                </td>
                                                <td className="py-4 px-6 text-right font-medium text-foreground tabular-nums">
                                                    {row.solo}
                                                </td>
                                                <td className="py-4 px-6 text-right font-medium text-foreground tabular-nums">
                                                    {row.team}
                                                </td>
                                            </tr>
                                        ))}

                                        {/* Typical Stacked Total */}
                                        <tr className="bg-slate-100/90 dark:bg-slate-900/90 border-t-2 border-slate-300 dark:border-slate-700">
                                            <td className="py-4 px-6 font-bold text-slate-800 dark:text-slate-100">
                                                Typical Stacked Total
                                            </td>
                                            <td className="py-4 px-6 font-medium text-slate-600 dark:text-slate-300">
                                                3–4 Separate Bills
                                            </td>
                                            <td className="py-4 px-6 text-right font-bold text-slate-700 dark:text-slate-200 tabular-nums">
                                                $96 – $307 CAD/mo
                                            </td>
                                            <td className="py-4 px-6 text-right font-bold text-slate-700 dark:text-slate-200 tabular-nums">
                                                $398 – $685 CAD/mo
                                            </td>
                                        </tr>

                                        {/* Ogeemo Highlight Row */}
                                        <tr className="bg-slate-950 text-white">
                                            <td className="py-5 px-6 font-bold text-white">
                                                <span className="inline-flex items-center gap-2">
                                                    <CheckCircle2 className="h-5 w-5 text-emerald-400 shrink-0" />
                                                    Ogeemo (All-in-One)
                                                </span>
                                            </td>
                                            <td className="py-5 px-6 font-medium text-slate-200">
                                                1 Connected System
                                            </td>
                                            <td className="py-5 px-6 text-right font-bold text-lg text-emerald-400 tabular-nums">
                                                $70 CAD/mo
                                            </td>
                                            <td className="py-5 px-6 text-right font-bold text-lg text-emerald-400 tabular-nums">
                                                $70 CAD/mo
                                            </td>
                                        </tr>
                                    </tbody>
                                </table>
                            </div>
                        </div>

                        {/* Your Estimated Annual Savings (Immediately adjacent to table) */}
                        <div className="space-y-6 pt-2">
                            <h3 className="text-2xl md:text-3xl font-bold font-headline tracking-tight text-foreground">
                                Your Estimated Annual Savings
                            </h3>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-card p-6 md:p-8 space-y-4">
                                    <p className="text-xs font-bold uppercase tracking-wider text-primary">
                                        Solo Operators (Consultants, Trades, VAs, Accountants)
                                    </p>
                                    <p className="text-3xl md:text-4xl font-bold font-headline tracking-tight text-foreground tabular-nums">
                                        $312 – $2,844+ <span className="text-lg font-semibold text-muted-foreground">CAD/year</span>
                                    </p>
                                    <p className="text-sm md:text-base text-muted-foreground leading-relaxed">
                                        Keep $312 – $2,844+ CAD/year in your business instead of paying for 3–4 disconnected apps—and Founding 100 members lock in $35 CAD/month for life, saving $732 – $3,264+ CAD/year.
                                    </p>
                                </div>

                                <div className="rounded-xl border border-emerald-600/30 dark:border-emerald-500/30 bg-emerald-50/50 dark:bg-emerald-950/20 p-6 md:p-8 space-y-4">
                                    <p className="text-xs font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                                        Small Teams (3–5 Users)
                                    </p>
                                    <p className="text-3xl md:text-4xl font-bold font-headline tracking-tight text-foreground tabular-nums">
                                        $3,936 – $7,380+ <span className="text-lg font-semibold text-muted-foreground">CAD/year</span>
                                    </p>
                                    <p className="text-sm md:text-base text-muted-foreground leading-relaxed">
                                        Keep $3,936 – $7,380+ CAD/year in your pocket at standard pricing (or $4,356 – $7,800+ CAD/year as a Founding 100 member). Legacy software penalizes you the moment you hire, hitting you with sharp per-seat cliffs the second you add a second, third, or fourth user.
                                    </p>
                                </div>
                            </div>
                        </div>
                    </div>
                </section>

                {/* 3. Three Hidden Taxes Ogeemo Eliminates */}
                <section className="py-20 md:py-24 bg-slate-50/70 dark:bg-slate-950/40 border-b border-slate-200 dark:border-slate-800">
                    <div className="container px-4 mx-auto max-w-6xl space-y-12">
                        <div className="max-w-3xl space-y-3">
                            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">
                                Beyond the Sticker Price
                            </p>
                            <h2 className="text-3xl md:text-4xl font-bold font-headline tracking-tight text-foreground text-balance">
                                Three Hidden Taxes Ogeemo Eliminates
                            </h2>
                        </div>

                        <div className="divide-y divide-slate-200 dark:divide-slate-800 border-y border-slate-200 dark:border-slate-800 bg-card rounded-xl overflow-hidden">
                            {HIDDEN_TAXES.map((tax) => (
                                <div
                                    key={tax.number}
                                    className="grid grid-cols-1 md:grid-cols-[88px_280px_1fr] gap-4 md:gap-8 p-6 md:p-8 items-start"
                                >
                                    <span className="text-2xl font-bold font-mono text-primary tabular-nums">
                                        {tax.number}
                                    </span>
                                    <h3 className="text-xl font-bold font-headline text-foreground">
                                        {tax.title}
                                    </h3>
                                    <p className="text-sm md:text-base text-muted-foreground leading-relaxed">
                                        {tax.description}
                                    </p>
                                </div>
                            ))}
                        </div>
                    </div>
                </section>

                {/* 4. What's Included in Your $70 CAD/Month Plan + Subscription Card & Founding 100 */}
                <section className="py-20 md:py-24 bg-background border-b border-slate-200 dark:border-slate-800">
                    <div className="container px-4 mx-auto max-w-6xl space-y-12">
                        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
                            {/* Left 7 Cols: What's Included */}
                            <div className="lg:col-span-7 space-y-8">
                                <div className="space-y-3">
                                    <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">
                                        All-In-One Operating System
                                    </p>
                                    <h2 className="text-3xl md:text-4xl font-bold font-headline tracking-tight text-foreground text-balance">
                                        What&apos;s Included in Your $70 CAD/Month Plan
                                    </h2>
                                    <p className="text-base text-muted-foreground leading-relaxed">
                                        One flat subscription unlocks every core workflow from initial client inquiry to reconciled general ledger—without add-on tiers or paywalled features.
                                    </p>
                                </div>

                                <div className="space-y-4">
                                    {CORE_PLAN_FEATURES.map((feature) => {
                                        const Icon = feature.icon;
                                        return (
                                            <div
                                                key={feature.title}
                                                className="flex gap-4 p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-card"
                                            >
                                                <div className="h-10 w-10 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0 mt-0.5">
                                                    <Icon className="h-5 w-5" />
                                                </div>
                                                <div className="space-y-1">
                                                    <h3 className="text-base md:text-lg font-bold text-foreground">
                                                        {feature.title}
                                                    </h3>
                                                    <p className="text-sm text-muted-foreground leading-relaxed">
                                                        {feature.description}
                                                    </p>
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>

                                {/* Additional Suite Modules */}
                                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 p-6 space-y-4">
                                    <h3 className="text-sm font-bold uppercase tracking-wider text-foreground">
                                        Also Included Across the Full Ogeemo Suite
                                    </h3>
                                    <ul className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2.5">
                                        {ADDITIONAL_SUITE_MODULES.map((item) => (
                                            <li key={item} className="flex gap-2.5 text-sm text-muted-foreground">
                                                <Check className="h-4 w-4 text-primary shrink-0 mt-0.5" />
                                                <span>{item}</span>
                                            </li>
                                        ))}
                                    </ul>
                                </div>
                            </div>

                            {/* Right 5 Cols: Subscription Summary Card + Founding 100 */}
                            <div className="lg:col-span-5 space-y-6 lg:sticky lg:top-24">
                                <Card className="border-2 border-primary shadow-lg overflow-hidden bg-card text-card-foreground">
                                    <CardHeader className="bg-slate-950 text-white py-8 px-6 space-y-3">
                                        <p className="text-xs font-bold uppercase tracking-[0.18em] text-amber-400">
                                            Ogeemo Subscription
                                        </p>
                                        <div className="flex items-baseline gap-2">
                                            <span className="text-5xl font-bold font-mono tabular-nums text-white">
                                                ${SUBSCRIPTION_FEE}
                                            </span>
                                            <span className="text-slate-300 font-medium">CAD / month</span>
                                        </div>
                                        <p className="text-sm text-slate-300 leading-relaxed">
                                            Includes up to 5 users (+$5 CAD/user/month after 5). Your subscription price is locked for life.
                                        </p>
                                    </CardHeader>

                                    <CardContent className="p-6 space-y-5">
                                        <ul className="space-y-3 text-sm text-foreground">
                                            <li className="flex gap-2.5">
                                                <Check className="h-4 w-4 text-primary shrink-0 mt-0.5" />
                                                <span>Full access to every Ogeemo module — no feature gates</span>
                                            </li>
                                            <li className="flex gap-2.5">
                                                <Check className="h-4 w-4 text-primary shrink-0 mt-0.5" />
                                                <span>Built-in BKS General Ledger &amp; CSV bank reconciliation</span>
                                            </li>
                                            <li className="flex gap-2.5">
                                                <Check className="h-4 w-4 text-primary shrink-0 mt-0.5" />
                                                <span>$0 extra platform fees on Helcim invoice payments</span>
                                            </li>
                                            <li className="flex gap-2.5">
                                                <Check className="h-4 w-4 text-primary shrink-0 mt-0.5" />
                                                <span>Free Ogeemo Community Membership for all users on your account</span>
                                            </li>
                                            <li className="flex gap-2.5">
                                                <Check className="h-4 w-4 text-primary shrink-0 mt-0.5" />
                                                <span>Billed in CAD · No contracts · Cancel anytime</span>
                                            </li>
                                        </ul>

                                        <Separator className="bg-slate-200 dark:bg-slate-800" />

                                        <p className="text-xs text-muted-foreground leading-relaxed">
                                            Standard subscriptions include a {STANDARD_TRIAL_DAYS}-day free trial so you can test Ogeemo on your real workflows before paying a dollar.
                                        </p>
                                    </CardContent>

                                    <CardFooter className="bg-slate-50 dark:bg-slate-900/60 border-t border-slate-200 dark:border-slate-800 p-6">
                                        <Button asChild size="lg" className="w-full h-12 text-base font-bold">
                                            <Link href="/register">Start Your Trial — $70 CAD/mo</Link>
                                        </Button>
                                    </CardFooter>
                                </Card>

                                {/* Founding 100 launch offer — rendered from src/lib/launch-offer.ts */}
                                <div className="rounded-xl border border-primary/40 bg-primary/5 p-6 space-y-3">
                                    <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.18em] text-primary">
                                        <Crown className="h-4 w-4" /> {FOUNDING_OFFER.headline}
                                    </p>
                                    <p className="text-xl font-bold font-headline text-foreground">
                                        {FOUNDING_OFFER.terms}
                                    </p>
                                    <p className="text-sm text-muted-foreground leading-relaxed">
                                        The first {FOUNDING_OFFER.totalSpots} clients — the Founders — get 3 months free, then pay {FOUNDING_OFFER.lifetimePrice} (50% off ${SUBSCRIPTION_FEE} CAD). After the founding spots close, new subscriptions open with a {STANDARD_TRIAL_DAYS}-day free trial at ${SUBSCRIPTION_FEE} CAD/mo for up to 5 users.
                                    </p>
                                    {foundingMeta && (
                                        <p className="text-xs font-semibold uppercase tracking-wider text-primary">
                                            {foundingMeta}
                                        </p>
                                    )}
                                    <Button asChild variant="outline" className="w-full font-bold border-primary/40 text-foreground hover:bg-primary/10">
                                        <Link href="/register">Claim a Founding Spot</Link>
                                    </Button>
                                </div>
                            </div>
                        </div>

                        {/* What you pay for vs. Included Free */}
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-4">
                            <Card className="border border-slate-200 dark:border-slate-800 bg-card shadow-sm">
                                <CardHeader className="pb-3">
                                    <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                                        What You Pay For
                                    </p>
                                    <CardTitle className="text-xl md:text-2xl font-bold font-headline pt-1">
                                        Ogeemo Subscription — ${SUBSCRIPTION_FEE} CAD/mo
                                    </CardTitle>
                                    <CardDescription>
                                        Your business software subscription for up to 5 user seats (+$5/mo per extra user).
                                    </CardDescription>
                                </CardHeader>
                                <CardContent className="space-y-2 text-sm text-muted-foreground">
                                    <div className="flex gap-2.5"><Check className="h-4 w-4 text-primary shrink-0 mt-0.5" /><span>Every Ogeemo module unlocked — bookkeeping, CRM, payroll, projects, time, AI intake, and invoicing</span></div>
                                    <div className="flex gap-2.5"><Check className="h-4 w-4 text-primary shrink-0 mt-0.5" /><span>Price locked for the life of your active subscription</span></div>
                                    <div className="flex gap-2.5"><Check className="h-4 w-4 text-primary shrink-0 mt-0.5" /><span>{STANDARD_TRIAL_DAYS}-day free trial after the Founding 100 spots close</span></div>
                                </CardContent>
                            </Card>

                            <Card className="border border-primary/30 bg-primary/5 shadow-sm">
                                <CardHeader className="pb-3">
                                    <p className="text-xs font-bold uppercase tracking-wider text-primary">
                                        Included Free for Clients
                                    </p>
                                    <CardTitle className="text-xl md:text-2xl font-bold font-headline pt-1">
                                        Ogeemo Community Membership — $0
                                    </CardTitle>
                                    <CardDescription>
                                        Community membership is never sold separately. It is free, and requires being an active Ogeemo client.
                                    </CardDescription>
                                </CardHeader>
                                <CardContent className="space-y-2 text-sm text-muted-foreground">
                                    <div className="flex gap-2.5"><Check className="h-4 w-4 text-primary shrink-0 mt-0.5" /><span>Full Community Forum access for every user on your active Ogeemo account (Member-to-Member &amp; Member-to-Founders)</span></div>
                                    <div className="flex gap-2.5"><Check className="h-4 w-4 text-primary shrink-0 mt-0.5" /><span>Direct access to the Mentor Team, Founders, and partner network</span></div>
                                    <div className="flex gap-2.5"><Check className="h-4 w-4 text-primary shrink-0 mt-0.5" /><span>Voting power on the product roadmap and respectful peer collaboration</span></div>
                                </CardContent>
                            </Card>
                        </div>
                    </div>
                </section>

                {/* 5. Community Roles, Ethics & FAQ */}
                <section className="py-20 md:py-24 bg-slate-50/50 dark:bg-slate-950/30 border-b border-slate-200 dark:border-slate-800">
                    <div className="container px-4 mx-auto max-w-6xl space-y-16">
                        <div className="text-center max-w-3xl mx-auto space-y-3">
                            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">
                                The Ogeemo Community — Free for Every Client Account
                            </p>
                            <h2 className="text-3xl md:text-4xl font-bold font-headline tracking-tight text-foreground">
                                One community. Three distinct roles.
                            </h2>
                            <p className="text-base md:text-lg text-muted-foreground leading-relaxed">
                                You don&apos;t pay to join the Ogeemo Community — membership comes free with every active client account. Inside, clients, partners, and mentors create mutual value and shape where the platform goes next.
                            </p>
                        </div>

                        <Tabs defaultValue="members" className="w-full">
                            <TabsList className="grid w-full max-w-2xl mx-auto grid-cols-3 h-12 bg-card border border-slate-200 dark:border-slate-800 rounded-lg p-1">
                                <TabsTrigger value="members" className="text-sm md:text-base font-semibold rounded-md data-[state=active]:bg-primary data-[state=active]:text-primary-foreground transition-all">
                                    Clients (Members)
                                </TabsTrigger>
                                <TabsTrigger value="partners" className="text-sm md:text-base font-semibold rounded-md data-[state=active]:bg-primary data-[state=active]:text-primary-foreground transition-all">
                                    Partners
                                </TabsTrigger>
                                <TabsTrigger value="mentors" className="text-sm md:text-base font-semibold rounded-md data-[state=active]:bg-primary data-[state=active]:text-primary-foreground transition-all">
                                    Mentors
                                </TabsTrigger>
                            </TabsList>

                            <TabsContent value="members" className="mt-6">
                                <Card className="border border-slate-200 dark:border-slate-800 shadow-sm bg-card">
                                    <CardContent className="p-6 md:p-8 grid md:grid-cols-[auto_1fr] gap-6 items-start">
                                        <div className="h-12 w-12 rounded-xl bg-primary/10 flex items-center justify-center text-primary">
                                            <Users className="h-6 w-6" />
                                        </div>
                                        <div className="space-y-3">
                                            <h3 className="text-xl md:text-2xl font-bold font-headline text-foreground">
                                                Every client account gets free Community membership.
                                            </h3>
                                            <p className="text-muted-foreground leading-relaxed">
                                                Your subscription pays for the complete Ogeemo software stack — without hidden feature gates, upsells, or artificial limits. As an active Ogeemo client, your account also receives free membership in the Ogeemo Community.
                                            </p>
                                            <ul className="space-y-2 text-sm text-muted-foreground">
                                                <li className="flex gap-2.5"><Check className="h-4 w-4 text-primary shrink-0 mt-0.5" /><span>Full-suite software access for your business or organization</span></li>
                                                <li className="flex gap-2.5"><Check className="h-4 w-4 text-primary shrink-0 mt-0.5" /><span>Free Community membership for your account — roadmap voting and direct community influence</span></li>
                                                <li className="flex gap-2.5"><Check className="h-4 w-4 text-primary shrink-0 mt-0.5" /><span>Transparent subscription pricing and portable data if you ever leave</span></li>
                                            </ul>
                                        </div>
                                    </CardContent>
                                </Card>
                            </TabsContent>

                            <TabsContent value="partners" className="mt-6">
                                <Card className="border border-slate-200 dark:border-slate-800 shadow-sm bg-card">
                                    <CardContent className="p-6 md:p-8 grid md:grid-cols-[auto_1fr] gap-6 items-start">
                                        <div className="h-12 w-12 rounded-xl bg-primary/10 flex items-center justify-center text-primary">
                                            <Handshake className="h-6 w-6" />
                                        </div>
                                        <div className="space-y-3">
                                            <h3 className="text-xl md:text-2xl font-bold font-headline text-foreground">
                                                Partners expand the ecosystem.
                                            </h3>
                                            <p className="text-muted-foreground leading-relaxed">
                                                We build with partners, not at their expense. Strategic alliances, service collaborations, and shared growth opportunities are part of the Ogeemo model, not a separate premium layer hidden behind a sales pitch.
                                            </p>
                                            <ul className="space-y-2 text-sm text-muted-foreground">
                                                <li className="flex gap-2.5"><Check className="h-4 w-4 text-primary shrink-0 mt-0.5" /><span>Referral, collaboration, and co-selling opportunities</span></li>
                                                <li className="flex gap-2.5"><Check className="h-4 w-4 text-primary shrink-0 mt-0.5" /><span>Shared operational leverage through the common platform</span></li>
                                                <li className="flex gap-2.5"><Check className="h-4 w-4 text-primary shrink-0 mt-0.5" /><span>Longer-term alignment instead of transactional upsells</span></li>
                                            </ul>
                                        </div>
                                    </CardContent>
                                </Card>
                            </TabsContent>

                            <TabsContent value="mentors" className="mt-6">
                                <Card className="border border-slate-200 dark:border-slate-800 shadow-sm bg-card">
                                    <CardContent className="p-6 md:p-8 grid md:grid-cols-[auto_1fr] gap-6 items-start">
                                        <div className="h-12 w-12 rounded-xl bg-primary/10 flex items-center justify-center text-primary">
                                            <GraduationCap className="h-6 w-6" />
                                        </div>
                                        <div className="space-y-3">
                                            <h3 className="text-xl md:text-2xl font-bold font-headline text-foreground">
                                                Mentors help members succeed.
                                            </h3>
                                            <p className="text-muted-foreground leading-relaxed">
                                                Our mentors are real professionals committed to your growth. They are here to advise, challenge, and accelerate your plans without the fluff, the nonsense, or the sales pressure.
                                            </p>
                                            <ul className="space-y-2 text-sm text-muted-foreground">
                                                <li className="flex gap-2.5"><Check className="h-4 w-4 text-primary shrink-0 mt-0.5" /><span>Direct access to experienced operators and advisers</span></li>
                                                <li className="flex gap-2.5"><Check className="h-4 w-4 text-primary shrink-0 mt-0.5" /><span>Real accountability and professional standards</span></li>
                                                <li className="flex gap-2.5"><Check className="h-4 w-4 text-primary shrink-0 mt-0.5" /><span>Support that reinforces the collective, not a paid gate</span></li>
                                            </ul>
                                        </div>
                                    </CardContent>
                                </Card>
                            </TabsContent>
                        </Tabs>

                        {/* Anti-Greed Promises */}
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-8 pt-4">
                            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-card p-6 md:p-8 space-y-3">
                                <div className="h-10 w-10 bg-primary/10 rounded-lg flex items-center justify-center text-primary">
                                    <Scale className="h-5 w-5" />
                                </div>
                                <h3 className="text-xl font-bold font-headline text-foreground">The Ethical Exit</h3>
                                <p className="text-sm md:text-base text-muted-foreground leading-relaxed">
                                    Paradoxically, the easier it is to leave, the more likely people are to stay. If you ever decide Ogeemo isn&apos;t for you, your data goes with you. No hidden fees to export your own records. Your files mirror into your own Google Drive while you&apos;re a member — Ogeemo is a bridge to your records, not a vault.
                                </p>
                            </div>
                            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-card p-6 md:p-8 space-y-3">
                                <div className="h-10 w-10 bg-primary/10 rounded-lg flex items-center justify-center text-primary">
                                    <ShieldCheck className="h-5 w-5" />
                                </div>
                                <h3 className="text-xl font-bold font-headline text-foreground">Mentor Accountability</h3>
                                <p className="text-sm md:text-base text-muted-foreground leading-relaxed">
                                    We don&apos;t hide behind bots. Our mentors are real professionals committed to your growth. If you ever feel misled, our mediation protocol ensures the lead team resolves it personally.
                                </p>
                            </div>
                        </div>

                        {/* Straight-talk FAQ */}
                        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-card p-6 md:p-8 space-y-6">
                            <div className="flex items-center gap-3">
                                <div className="h-9 w-9 bg-primary/10 rounded-lg flex items-center justify-center text-primary shrink-0">
                                    <HelpCircle className="h-5 w-5" />
                                </div>
                                <h3 className="text-xl md:text-2xl font-bold font-headline text-foreground">
                                    Subscription &amp; Community FAQ
                                </h3>
                            </div>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                                <div className="space-y-2">
                                    <h4 className="font-bold text-base text-foreground">Do I pay for Community membership?</h4>
                                    <p className="text-sm text-muted-foreground leading-relaxed">
                                        No. Community membership is completely free. Your ${SUBSCRIPTION_FEE} CAD/month payment is for your Ogeemo software subscription (up to 5 users, +$5/month for each additional user).
                                    </p>
                                </div>
                                <div className="space-y-2">
                                    <h4 className="font-bold text-base text-foreground">Who gets Community membership, and what are the rules?</h4>
                                    <p className="text-sm text-muted-foreground leading-relaxed">
                                        Every user on an active Ogeemo client account receives full access to all Community membership and forum benefits (both Member-to-Member and Member-to-Founders). All postings must remain respectful — repeated offenses result in losing forum access. If your Ogeemo subscription lapses or is cancelled, Community access ends as well.
                                    </p>
                                </div>
                            </div>
                        </div>
                    </div>
                </section>

                {/* 6. Bottom CTA Section */}
                <section className="py-20 bg-slate-950 text-white text-center">
                    <div className="container px-4 mx-auto max-w-3xl space-y-6">
                        <h2 className="text-3xl md:text-5xl font-bold font-headline tracking-tight text-balance">
                            ONE Business. ONE System. $70 CAD/month.
                        </h2>
                        <p className="text-lg text-slate-300 max-w-2xl mx-auto">
                            Replace 3–4 separate software bills with one connected Canadian Business Operating System—with Ogeemo Community membership included free.
                        </p>
                        <div className="pt-2 flex flex-col items-center gap-3">
                            <Button asChild size="lg" className="h-14 px-10 text-lg font-bold">
                                <Link href="/register">Start Your Trial — $70 CAD/mo</Link>
                            </Button>
                            <p className="text-sm text-slate-400">
                                No contracts. &nbsp;|&nbsp; No USD surprises. &nbsp;|&nbsp; Cancel anytime.
                            </p>
                        </div>
                    </div>
                </section>

                {/* 7. Competitor Price Accuracy Disclaimer (Footer Fine Print) */}
                <section className="py-10 bg-slate-50 dark:bg-slate-950/80 border-t border-slate-200 dark:border-slate-800">
                    <div className="container px-4 mx-auto max-w-5xl">
                        <p className="text-xs text-muted-foreground leading-relaxed">
                            <span className="font-semibold text-foreground/80">Pricing Comparison Disclaimer:</span>{" "}
                            Competitor prices shown above are for illustrative comparison purposes only and reflect publicly advertised base list rates as of December 2026 (including annual billing commitments where noted). USD-billed competitor plans (such as Jobber and HubSpot) are converted to Canadian Dollars using an approximate exchange rate of $1 USD = $1.43 CAD and do not include applicable taxes or credit card foreign transaction fees (~2.5%). Third-party software pricing, promotional discounts, plan tiers, per-seat fees, and included features are subject to change without notice by their respective providers. Jobber, QuickBooks, HubSpot, Dext, and Toggl are trademarks of their respective owners; Ogeemo is not affiliated with or endorsed by these companies.
                        </p>
                    </div>
                </section>
            </main>

            <SiteFooter />
        </div>
    );
}
