'use client';

import { useState } from 'react';
import { SiteHeader } from "@/components/landing/header";
import { SiteFooter } from "@/components/landing/footer";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import {
  Calculator,
  Briefcase,
  Users,
  BrainCircuit,
  Calendar,
  ShieldCheck,
  ArrowRight,
  Search,
  Clock,
  Zap,
  Layers,
  FileDigit,
  LayoutDashboard,
  Globe,
  Bot,
  FolderSync,
  CheckCircle2,
  MousePointerClick,
  Settings,
  Timer,
  PlusCircle,
  Route,
  FilePlus2,
  ListChecks,
} from "lucide-react";
import Link from 'next/link';
import { Button } from "@/components/ui/button";
import { OGEEMO_ICONS, OgeemoIcon, OgeemoInfoIcon as Info } from "@/components/icons/ogeemo-icons";
import { Badge } from "@/components/ui/badge";
import { ImagePlaceholder } from "@/components/ui/image-placeholder";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { ScrollArea } from '@/components/ui/scroll-area';
import { Separator } from '@/components/ui/separator';
import { FOUNDING_OFFER, STANDARD_TRIAL_DAYS } from '@/lib/launch-offer';

interface FeatureDetailProps {
    title: string;
    description: string;
    icon: React.ElementType;
    overview: string;
    usageSteps: { title: string; description: string; icon: React.ElementType }[];
}

const FeatureDeepDive = ({ isOpen, onOpenChange, feature }: { isOpen: boolean; onOpenChange: (open: boolean) => void; feature: FeatureDetailProps | null }) => {
    if (!feature) return null;
    const Icon = feature.icon;

    return (
        <Dialog open={isOpen} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-2xl max-h-[90vh] flex flex-col p-0 overflow-hidden bg-card text-card-foreground">
                <DialogHeader className="p-6 pb-2 shrink-0 bg-primary/5 border-b">
                    <div className="flex items-center gap-3 text-primary mb-1">
                        <div className="p-2 bg-card rounded-lg shadow-sm border border-primary/10">
                            <Icon className="h-6 w-6" />
                        </div>
                        <DialogTitle className="text-2xl font-headline">{feature.title} Deep Dive</DialogTitle>
                    </div>
                    <DialogDescription className="text-base text-muted-foreground">
                        {feature.description}
                    </DialogDescription>
                </DialogHeader>

                <ScrollArea className="flex-1 px-6 py-6">
                    <div className="space-y-8">
                        <section className="space-y-3">
                            <h4 className="font-bold text-lg flex items-center gap-2">
                                <Info className="h-5 w-5 text-primary" />
                                What is this?
                            </h4>
                            <p className="text-muted-foreground leading-relaxed">
                                {feature.overview}
                            </p>
                        </section>

                        <Separator />

                        <section className="space-y-6">
                            <h4 className="font-bold text-lg flex items-center gap-2">
                                <MousePointerClick className="h-5 w-5 text-primary" />
                                How to use it
                            </h4>
                            <div className="grid gap-6">
                                {feature.usageSteps.map((step, idx) => (
                                    <div key={idx} className="flex gap-4">
                                        <div className="h-10 w-10 rounded-full bg-primary/10 flex items-center justify-center text-primary shrink-0 font-bold border border-primary/20">
                                            {idx + 1}
                                        </div>
                                        <div className="space-y-1">
                                            <div className="flex items-center gap-2">
                                                <step.icon className="h-4 w-4 text-primary" />
                                                <h5 className="font-semibold">{step.title}</h5>
                                            </div>
                                            <p className="text-sm text-muted-foreground leading-relaxed">{step.description}</p>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </section>
                    </div>
                </ScrollArea>

                <DialogFooter className="p-4 border-t bg-muted/30 shrink-0">
                    <Button onClick={() => onOpenChange(false)} className="w-full sm:w-auto">Close Deep Dive</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
};

export default function FeaturesPage() {
    const [selectedFeature, setSelectedFeature] = useState<FeatureDetailProps | null>(null);
    const [isDeepDiveOpen, setIsDeepDiveOpen] = useState(false);

    const featureDetails: Record<string, FeatureDetailProps> = {
        actionChips: {
            title: "Action Chips",
            description: "One-click workflow chips for your daily tools.",
            icon: OGEEMO_ICONS['my-menu'],
            overview: "Action Chips are customizable quick-action buttons that let you tailor Ogeemo to your daily workflow. Pin the Ogeemo screens and external web portals you use most so you can jump between clients, calendar slots, and billing in one click.",
            usageSteps: [
                { title: "Personalize Your Hub", description: "Open the Action Chip Library to browse all Ogeemo Chips and create Custom Chips. Drag your most-used tools into My Action Chips.", icon: OGEEMO_ICONS['manage-my-menu'] },
                { title: "One-Click Hub Pivots", description: "Your Action Chips automatically populate your My Action Chips board and sidebar Chips view so you can jump between tools instantly.", icon: OGEEMO_ICONS['my-menu'] },
                { title: "Sculpt Your Focus", description: "Remove chips for modules you don't use and reorder the rest top to bottom. Keep your workspace clean, focused, and built for speed.", icon: OGEEMO_ICONS['settings'] }
            ]
        },
        commandCentre: {
            title: "Calendar",
            description: "Plan your schedule and track time as work happens.",
            icon: OGEEMO_ICONS['calendar'],
            overview: "With 5-minute time slots, the Calendar makes it easy to schedule jobs and capture quick client calls or administrative tasks that usually go unbilled.",
            usageSteps: [
                { title: "Schedule with Fidelity", description: "Drag tasks from your project & job tracker directly into the calendar. Use the slots to define exactly when work will happen.", icon: OGEEMO_ICONS['calendar'] },
                { title: "Start Live Sessions", description: "Use the 'Time Sessions' card in the Activity Manager to start a live timer. Your active context follows you across the app as you work.", icon: OGEEMO_ICONS['activity-manager'] },
                { title: "Capture the Micro", description: "Record even 5-minute consults. These slots sync natively with your built-in cash-based bookkeeping and invoicing for accurate billable time recovery.", icon: OGEEMO_ICONS['work-activity-summary'] }
            ]
        },
        bksAccounting: {
            title: "Built-In Bookkeeping (BKS)",
            description: "Built-in cash-based bookkeeping and tax-ready ledgers.",
            icon: OGEEMO_ICONS['accounting-hub'],
            overview: "BKS (Bookkeeping Kept Simple) is built-in cash-based bookkeeping designed to keep your books tax-ready year-round. Every ledger entry links directly to its source receipt or invoice and maps cleanly to standard CRA tax categories.",
            usageSteps: [
                { title: "Post Transactions", description: "Enter income and expenses as they happen. Map them to standard CRA categories to stay compliant 365 days a year.", icon: OGEEMO_ICONS['my-ledger'] },
                { title: "Link Digital Proof", description: "Upload or link a PDF receipt to every expense entry. This creates a defensible audit trail that accountants respect.", icon: OGEEMO_ICONS['receipt-archive'] },
                { title: "Review Financial Snapshots", description: "Check your YTD profitability and tax position instantly. Use the Sales Tax Calculator to prepare for quarterly remittances.", icon: OGEEMO_ICONS['financial-snapshot'] }
            ]
        },
        projectForge: {
            title: "Project & Job Tracker",
            description: "Break client work into steps and track progress.",
            icon: OGEEMO_ICONS['projects'],
            overview: "The Project & Job Tracker is your client project workspace where estimates and goals are broken down into clear tasks. It combines visual Kanban boards with reusable templates so your team delivers work consistently every time.",
            usageSteps: [
                { title: "Blueprint Your Outcomes", description: "Define a project for any goal requiring multiple steps. Use the 'Project Plan' view to list out every mandatory action.", icon: OGEEMO_ICONS['workflows'] },
                { title: "Reusable Project Templates", description: "Save successful project structures as templates. Next time, launch a full task board with one click.", icon: OGEEMO_ICONS['projects'] },
                { title: "Kanban Execution", description: "Move tasks from 'To Do' to 'Done'. Completed tasks sync with your time logs and client communication history.", icon: OGEEMO_ICONS['project-status'] }
            ]
        },
        auditReady: {
            title: "Audit Readiness Test",
            description: "Review accounting records for patterns worth a closer look.",
            icon: OGEEMO_ICONS['audit-readiness'],
            overview: "The accounting review uses analytical checks to help you identify transaction patterns and missing evidence to review. Its findings are prompts for closer examination, not proof of wrongdoing.",
            usageSteps: [
                { title: "Choose Your Records", description: "Select the transaction dataset and date range you want to review.", icon: OGEEMO_ICONS['settings'] },
                { title: "Run the Review", description: "Analyze transaction totals for patterns and other records that may need attention.", icon: OGEEMO_ICONS['accounting-audit'] },
                { title: "Examine the Findings", description: "Explore flagged transactions and review possible duplicates or missing evidence.", icon: OGEEMO_ICONS['audit-readiness'] }
            ]
        }
    };

    const handleInfoClick = (key: string) => {
        setSelectedFeature(featureDetails[key]);
        setIsDeepDiveOpen(true);
    };

    return (
        <div className="flex flex-col min-h-screen bg-background">
            <SiteHeader />
            <main className="flex-1">
                {/* Hero Section */}
                <section className="bg-muted/30 py-20 border-b">
                    <div className="container px-4 mx-auto text-center space-y-6">
                        <Badge variant="outline" className="text-primary border-primary px-4 py-1 rounded-full uppercase tracking-widest text-[10px] font-bold">
                            Feature Deep-Dive
                        </Badge>
                        <h1 className="text-4xl md:text-6xl font-bold font-headline text-primary tracking-tight">The Ecosystem of Efficiency.</h1>
                        
                        <div className="w-full max-w-4xl mx-auto aspect-[3/1] rounded-xl overflow-hidden shadow-lg border-4 border-card bg-muted my-8">
                            <ImagePlaceholder id="features-ecosystem" className="object-cover" />
                        </div>

                        <p className="text-xl text-muted-foreground max-w-2xl mx-auto">
                            Ogeemo is not a collection of tools; it's a single, interconnected ecosystem designed to run your entire business from one shortcut.
                        </p>
                    </div>
                </section>

                {/* Core Pillars Grid */}
                <section className="py-24 container px-4 mx-auto">
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-8">
                        <Card className="border-primary/10 bg-card text-card-foreground shadow-lg hover:shadow-xl transition-all relative group">
                            <Button 
                                variant="ghost" 
                                size="icon" 
                                className="absolute top-2 right-2 h-8 w-8 text-primary rounded-full hover:bg-primary/10"
                                onClick={() => handleInfoClick('actionChips')}
                            >
                                <Info className="h-5 w-5" />
                            </Button>
                            <CardHeader>
                                <div className="w-12 h-12 bg-white border rounded-xl shadow-xs flex items-center justify-center mb-4 p-1.5">
                                    <OgeemoIcon name="my-menu" className="h-9 w-9" framed={false} />
                                </div>
                                <CardTitle>Shortcuts</CardTitle>
                                <CardDescription>One-click workflow actions for your daily tools.</CardDescription>
                            </CardHeader>
                            <CardContent className="text-sm text-muted-foreground space-y-2">
                                <p>Manage your own custom dashboard of "Favorite" actions that follow you everywhere.</p>
                                <ul className="list-disc pl-4 space-y-1">
                                    <li>Total Workspace Control</li>
                                    <li>Zero-clutter navigation</li>
                                    <li>One-click hub pivots</li>
                                </ul>
                            </CardContent>
                        </Card>

                        <Card className="border-primary/10 bg-card text-card-foreground shadow-lg hover:shadow-xl transition-all relative group">
                            <Button 
                                variant="ghost" 
                                size="icon" 
                                className="absolute top-2 right-2 h-8 w-8 text-primary rounded-full hover:bg-primary/10"
                                onClick={() => handleInfoClick('commandCentre')}
                            >
                                <Info className="h-5 w-5" />
                            </Button>
                            <CardHeader>
                                <div className="w-12 h-12 bg-white border rounded-xl shadow-xs flex items-center justify-center mb-4 p-1.5">
                                    <OgeemoIcon name="calendar" className="h-9 w-9" framed={false} />
                                </div>
                                <CardTitle>Calendar</CardTitle>
                                <CardDescription>Plan your schedule and track time as work happens.</CardDescription>
                            </CardHeader>
                            <CardContent className="text-sm text-muted-foreground space-y-2">
                                <p>A 5-minute granularity calendar that turns intentions into tracked, billable reality.</p>
                                <ul className="list-disc pl-4 space-y-1">
                                    <li>Live Session Tracking</li>
                                    <li>Dynamic Time Slots</li>
                                    <li>Co-Pilot Scheduling</li>
                                </ul>
                            </CardContent>
                        </Card>

                        <Card className="border-primary/10 bg-card text-card-foreground shadow-lg hover:shadow-xl transition-all relative group">
                            <Button 
                                variant="ghost" 
                                size="icon" 
                                className="absolute top-2 right-2 h-8 w-8 text-primary rounded-full hover:bg-primary/10"
                                onClick={() => handleInfoClick('bksAccounting')}
                            >
                                <Info className="h-5 w-5" />
                            </Button>
                            <CardHeader>
                                <div className="w-12 h-12 bg-white border rounded-xl shadow-xs flex items-center justify-center mb-4 p-1.5">
                                    <OgeemoIcon name="accounting-hub" className="h-9 w-9" framed={false} />
                                </div>
                                <CardTitle>Built-In Bookkeeping (BKS)</CardTitle>
                                <CardDescription>Built-in cash-based bookkeeping and tax-ready ledgers.</CardDescription>
                            </CardHeader>
                            <CardContent className="text-sm text-muted-foreground space-y-2">
                                <p>Cash-based accounting that links every single ledger entry to a source document.</p>
                                <ul className="list-disc pl-4 space-y-1">
                                    <li>Income Statement</li>
                                    <li>Financial Reports</li>
                                    <li>Sales Tax Calculator</li>
                                </ul>
                            </CardContent>
                        </Card>

                        <Card className="border-primary/10 bg-card text-card-foreground shadow-lg hover:shadow-xl transition-all relative group">
                            <Button
                                variant="ghost"
                                size="icon"
                                className="absolute top-2 right-2 h-8 w-8 text-primary rounded-full hover:bg-primary/10"
                                onClick={() => handleInfoClick('auditReady')}
                                aria-label="Learn about Audit Readiness Test"
                            >
                                <Info className="h-5 w-5" />
                            </Button>
                            <CardHeader>
                                <div className="w-12 h-12 bg-white border rounded-xl shadow-xs flex items-center justify-center mb-4 p-1.5">
                                    <OgeemoIcon name="audit-readiness" className="h-9 w-9" framed={false} />
                                </div>
                                <CardTitle>Audit Readiness Test</CardTitle>
                                <CardDescription>Review accounting records for patterns worth a closer look.</CardDescription>
                            </CardHeader>
                            <CardContent className="text-sm text-muted-foreground space-y-2">
                                <p>Find records that may need attention before an accounting review.</p>
                                <ul className="list-disc pl-4 space-y-1">
                                    <li>Transaction pattern checks</li>
                                    <li>Possible duplicates</li>
                                    <li>Missing evidence</li>
                                </ul>
                            </CardContent>
                        </Card>

                        <Card className="border-primary/10 bg-card text-card-foreground shadow-lg hover:shadow-xl transition-all relative group">
                            <Button 
                                variant="ghost" 
                                size="icon" 
                                className="absolute top-2 right-2 h-8 w-8 text-primary rounded-full hover:bg-primary/10"
                                onClick={() => handleInfoClick('projectForge')}
                            >
                                <Info className="h-5 w-5" />
                            </Button>
                            <CardHeader>
                                <div className="w-12 h-12 bg-white border rounded-xl shadow-xs flex items-center justify-center mb-4 p-1.5">
                                    <OgeemoIcon name="projects" className="h-9 w-9" framed={false} />
                                </div>
                                <CardTitle>Project &amp; Job Tracker</CardTitle>
                                <CardDescription>Break client work into steps and track progress.</CardDescription>
                            </CardHeader>
                            <CardContent className="text-sm text-muted-foreground space-y-2">
                                <p>Visual Kanban boards that sync natively with your schedule and billing.</p>
                                <ul className="list-disc pl-4 space-y-1">
                                    <li>Reusable Templates</li>
                                    <li>Automated Task Flow</li>
                                    <li>Idea board triage</li>
                                </ul>
                            </CardContent>
                        </Card>
                    </div>
                </section>

                {/* Co-Pilot Spotlight */}
                <section id="co-pilot" aria-labelledby="co-pilot-heading" className="border-y bg-slate-950 py-24 text-white">
                    <div className="container mx-auto grid max-w-6xl grid-cols-1 items-center gap-12 px-4 lg:grid-cols-2 lg:gap-16">
                        <div className="space-y-8">
                            <div className="space-y-5">
                                <Badge className="border border-primary/30 bg-primary/10 px-4 py-1 text-[10px] font-bold uppercase tracking-[0.2em] text-primary hover:bg-primary/10">
                                    Meet Ogeemo Co-Pilot
                                </Badge>
                                <h2 id="co-pilot-heading" className="text-4xl font-bold font-headline tracking-tight md:text-5xl">
                                    Your next task is just a question away.
                                </h2>
                                <p className="text-lg leading-relaxed text-slate-300">
                                    Spend less time searching menus and more time moving work forward. Ask in plain language, and Co-Pilot connects your request to the tools and information inside your Ogeemo workspace.
                                </p>
                            </div>

                            <div className="grid gap-6 sm:grid-cols-2">
                                <div className="space-y-2">
                                    <ListChecks className="h-6 w-6 text-primary" />
                                    <h3 className="font-bold">Turn words into action</h3>
                                    <p className="text-sm leading-relaxed text-slate-400">Create tasks, to-dos, appointments, projects, and contacts without working through every form yourself.</p>
                                </div>
                                <div className="space-y-2">
                                    <Search className="h-6 w-6 text-primary" />
                                    <h3 className="font-bold">Get business answers</h3>
                                    <p className="text-sm leading-relaxed text-slate-400">Find contacts and projects, review invoices and quotes, and total worked or unbilled hours.</p>
                                </div>
                                <div className="space-y-2">
                                    <Bot className="h-6 w-6 text-primary" />
                                    <h3 className="font-bold">Learn as you go</h3>
                                    <p className="text-sm leading-relaxed text-slate-400">Get practical, step-by-step guidance grounded in Ogeemo's reviewed Knowledge Base.</p>
                                </div>
                                <div className="space-y-2">
                                    <ShieldCheck className="h-6 w-6 text-primary" />
                                    <h3 className="font-bold">Stay in control</h3>
                                    <p className="text-sm leading-relaxed text-slate-400">Your workspace and role boundaries apply, and contact updates are previewed before you confirm them.</p>
                                </div>
                            </div>

                            <Button asChild size="lg" className="font-bold">
                                <Link href="/pricing">See Everything Included <ArrowRight className="ml-2 h-4 w-4" /></Link>
                            </Button>
                        </div>

                        <Card className="border-white/10 bg-card text-card-foreground shadow-2xl">
                            <CardHeader className="border-b bg-primary/5">
                                <div className="flex items-center gap-3">
                                    <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10 text-primary">
                                        <Bot className="h-6 w-6" />
                                    </div>
                                    <div>
                                        <CardTitle className="font-headline">Ogeemo Co-Pilot</CardTitle>
                                        <CardDescription>Your AI partner for work, search, and operational guidance.</CardDescription>
                                    </div>
                                </div>
                            </CardHeader>
                            <CardContent className="space-y-5 p-6">
                                <p className="text-sm font-medium text-muted-foreground">Ask something like:</p>
                                <div className="space-y-3">
                                    {[
                                        'Who owes me money?',
                                        'What is unbilled this week?',
                                        'Book a meeting with Dana tomorrow at 3pm.',
                                        'How do I create an invoice?',
                                    ].map((prompt) => (
                                        <div key={prompt} className="flex items-center gap-3 rounded-lg border border-primary/10 bg-primary/5 p-3">
                                            <Search className="h-4 w-4 shrink-0 text-primary" />
                                            <p className="text-sm font-medium">{prompt}</p>
                                        </div>
                                    ))}
                                </div>
                                <div className="flex gap-3 rounded-lg bg-muted/50 p-4">
                                    <CheckCircle2 className="h-5 w-5 shrink-0 text-primary" />
                                    <p className="text-sm leading-relaxed text-muted-foreground">
                                        Type or dictate your request. Co-Pilot answers in text and only confirms an action after it has been completed.
                                    </p>
                                </div>
                            </CardContent>
                        </Card>
                    </div>
                </section>

                {/* Connected Workspace Integration Section */}
                <section className="py-24 container px-4 mx-auto">
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-16 items-center">
                        <div className="relative aspect-square rounded-2xl overflow-hidden shadow-2xl border-8 border-card">
                            <ImagePlaceholder id="action-chips-spider-web" className="object-cover" />
                        </div>
                        <div className="space-y-8">
                            <div className="space-y-4">
                                <h2 className="text-4xl font-bold font-headline text-primary">Native Integration. No "Gaps."</h2>
                                <p className="text-lg text-muted-foreground leading-relaxed">
                                    Traditional software creates "administrative gaps"—time spent moving data from your email to your calendar, or your timer to your invoice. Ogeemo solves this with a <strong>connected workspace where every client, calendar slot, document, and invoice links automatically</strong>.
                                </p>
                            </div>

                            <div className="space-y-6">
                                <div className="flex gap-4">
                                    <div className="h-11 w-11 bg-white border rounded-xl shadow-xs flex items-center justify-center shrink-0 p-1.5">
                                        <OgeemoIcon name="document-manager" className="h-8 w-8" framed={false} />
                                    </div>
                                    <div>
                                        <h4 className="font-bold text-lg">Unified Document Manager</h4>
                                        <p className="text-muted-foreground">Manage Google Drive directly from your contact records. Every client file is exactly where it belongs.</p>
                                    </div>
                                </div>
                                <div className="flex gap-4">
                                    <div className="h-11 w-11 bg-white border rounded-xl shadow-xs flex items-center justify-center shrink-0 p-1.5">
                                        <OgeemoIcon name="contacts-hub" className="h-8 w-8" framed={false} />
                                    </div>
                                    <div>
                                        <h4 className="font-bold text-lg">Relationship Intelligence</h4>
                                        <p className="text-muted-foreground">A Contact Hub that tracks communication history, project status, and financial balance in one view.</p>
                                    </div>
                                </div>
                                <div className="flex gap-4">
                                    <div className="h-11 w-11 bg-white border rounded-xl shadow-xs flex items-center justify-center shrink-0 p-1.5">
                                        <OgeemoIcon name="workflows" className="h-8 w-8" framed={false} />
                                    </div>
                                    <div>
                                        <h4 className="font-bold text-lg">Ogeemo Co-Pilot</h4>
                                        <p className="text-muted-foreground">Ask questions, find records, and turn plain-language requests into tasks, appointments, projects, and contacts.</p>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                </section>

                {/* Final CTA */}
                <section className="py-20 bg-primary text-primary-foreground text-center">
                    <div className="container px-4 mx-auto space-y-8">
                        <h2 className="text-3xl md:text-5xl font-bold font-headline">Ready to unify your business?</h2>
                        <p className="text-primary-foreground/80 text-xl max-w-2xl mx-auto">Experience the Ogeemo Method — one connected way of running your day. Join {FOUNDING_OFFER.headline}: {FOUNDING_OFFER.terms} — or start a {STANDARD_TRIAL_DAYS}-day free trial.</p>
                        <div className="flex flex-wrap justify-center gap-4">
                            <Button asChild size="lg" variant="secondary" className="font-bold">
                                <Link href="/pricing">See Pricing</Link>
                            </Button>
                            <Button asChild size="lg" variant="outline" className="bg-transparent border-primary-foreground text-primary-foreground hover:bg-primary-foreground hover:text-primary">
                                <Link href="/contact">Get in Touch</Link>
                            </Button>
                        </div>
                    </div>
                </section>
            </main>
            <SiteFooter />

            <FeatureDeepDive 
                isOpen={isDeepDiveOpen} 
                onOpenChange={setIsDeepDiveOpen} 
                feature={selectedFeature} 
            />
        </div>
    );
}
