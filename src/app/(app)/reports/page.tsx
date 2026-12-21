'use client';

import React from 'react';
import Link from 'next/link';
import { 
    Card, 
    CardContent, 
    CardDescription, 
    CardHeader, 
    CardTitle, 
    CardFooter 
} from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { ArrowRight, X } from 'lucide-react';
import { OGEEMO_ICONS, OgeemoIcon } from '@/components/icons/ogeemo-icons';
import { cn } from '@/lib/utils';

interface ReportCardProps {
    title: string;
    description: string;
    icon: React.ElementType;
    href: string;
    category: 'Operations' | 'Finance' | 'Intelligence' | 'Freedom';
}

const ReportCard = ({ title, description, icon: Icon, href, category }: ReportCardProps) => (
    <Card className="flex flex-col hover:shadow-lg transition-all group border-primary/10">
        <CardHeader>
            <div className="flex justify-between items-start">
                <div className="p-2 bg-white border border-primary/15 rounded-xl shadow-sm group-hover:scale-105 transition-transform">
                    <Icon className="h-9 w-9" />
                </div>
                <Badge variant="outline" className="text-[10px] uppercase tracking-widest font-bold">
                    {category}
                </Badge>
            </div>
            <CardTitle className="mt-4">{title}</CardTitle>
            <CardDescription className="text-xs">{description}</CardDescription>
        </CardHeader>
        <CardFooter className="mt-auto pt-0">
            <Button asChild variant="ghost" className="w-full justify-between hover:bg-primary/5 hover:text-primary p-0 h-auto font-bold uppercase text-[10px] tracking-widest">
                <Link href={href}>
                    {category === 'Freedom' ? 'Access Data' : 'Generate Report'}
                    <ArrowRight className="h-3 w-3" />
                </Link>
            </Button>
        </CardFooter>
    </Card>
);

const Badge = ({ children, variant, className }: any) => (
    <div className={cn(
        "px-2 py-0.5 rounded-full border text-[10px] font-bold",
        variant === 'outline' ? "border-muted-foreground/20 text-muted-foreground" : "bg-primary/10 text-primary border-primary/20",
        className
    )}>
        {children}
    </div>
);

export default function ReportsHubPage() {
    return (
        <div className="p-4 sm:p-6 space-y-8 flex flex-col items-center bg-muted/10 min-h-full max-w-6xl mx-auto">
            <header className="print:hidden flex flex-wrap items-start justify-between gap-4 w-full">
                <div>
                    <div className="bg-white border border-primary/15 p-3 rounded-2xl shadow-sm w-fit mb-4">
                        <OgeemoIcon name="reports-hub" className="h-12 w-12" />
                    </div>
                    <h1 className="text-4xl font-bold font-headline text-primary tracking-tight">Reports Hub</h1>
                    <p className="text-xl text-muted-foreground max-w-2xl leading-relaxed">
                        Unified business intelligence. Transform your operational signals into defensible professional evidence.
                    </p>
                </div>
                <Button asChild variant="ghost" size="icon">
                    <Link href="/action-manager"><X className="h-5 w-5" /></Link>
                </Button>
            </header>

            <div className="w-full max-w-6xl space-y-12 pb-20">
                {/* Operations Section */}
                <section className="space-y-6">
                    <div className="flex items-center gap-2 border-b pb-2 border-primary/20">
                        <OgeemoIcon name="projects" className="h-6 w-6" />
                        <h2 className="text-xl font-bold uppercase tracking-widest text-primary/80">Operational Evidence</h2>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                        <ReportCard 
                            title="Work Activity Summary"
                            description="A complete timeline of all sessions and tasks for a specific client."
                            icon={OGEEMO_ICONS['work-activity-summary']}
                            href="/reports/work-activity"
                            category="Operations"
                        />
                        <ReportCard 
                            title="Employee Time Logs"
                            description="Comprehensive registry of work sessions attributed to specific staff members."
                            icon={OGEEMO_ICONS['employee-time-log-report']}
                            href="/reports/time-log"
                            category="Operations"
                        />
                        <ReportCard 
                            title="Client Time Log"
                            description="Unbilled and billed hours scoped strictly to client engagements."
                            icon={OGEEMO_ICONS['client-time-log-report']}
                            href="/reports/client-time-log"
                            category="Operations"
                        />
                    </div>
                </section>

                {/* Finance Section */}
                <section className="space-y-6">
                    <div className="flex items-center gap-2 border-b pb-2 border-primary/20">
                        <OgeemoIcon name="financial-snapshot" className="h-6 w-6" />
                        <h2 className="text-xl font-bold uppercase tracking-widest text-primary/80">Financial Intelligence</h2>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                        <ReportCard 
                            title="Client Statement"
                            description="Full ledger history showing invoices vs payments for any account node."
                            icon={OGEEMO_ICONS['client-statement']}
                            href="/reports/client-statement"
                            category="Finance"
                        />
                        <ReportCard 
                            title="Income Statement (T2125)"
                            description="Year-to-date business performance categorized by CRA tax lines."
                            icon={OGEEMO_ICONS['income-statement']}
                            href="/accounting/reports/income-statement"
                            category="Finance"
                        />
                        <ReportCard 
                            title="Accrual Adjustments"
                            description="Bridge the gap between your cash-basis BKS and accrual requirements."
                            icon={OGEEMO_ICONS['accrual-adjustments']}
                            href="/accounting/reports/accrual-adjustments"
                            category="Finance"
                        />
                    </div>
                </section>

                {/* Discovery Section */}
                <section className="space-y-6">
                    <div className="flex items-center gap-2 border-b pb-2 border-primary/20">
                        <OgeemoIcon name="advanced-search" className="h-6 w-6" />
                        <h2 className="text-xl font-bold uppercase tracking-widest text-primary/80">Global Discovery</h2>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                        <ReportCard 
                            title="Advanced AI Search"
                            description="Natural language search across contacts, files, and project nodes."
                            icon={OGEEMO_ICONS['advanced-search']}
                            href="/reports/search"
                            category="Intelligence"
                        />
                    </div>
                </section>

                {/* Data Portability Mandate Section */}
                <section className="space-y-6">
                    <div className="flex items-center gap-2 border-b pb-2 border-primary/20">
                        <OgeemoIcon name="backups" className="h-6 w-6" />
                        <h2 className="text-xl font-bold uppercase tracking-widest text-primary/80">Data Portability (Anti-Greed)</h2>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                        <ReportCard 
                            title="Export My Data"
                            description="Absolute ownership of your evidence. Download your full BKS ledger and vault at any time."
                            icon={OGEEMO_ICONS['backups']}
                            href="/backup"
                            category="Freedom"
                        />
                    </div>
                </section>
            </div>
        </div>
    );
}
