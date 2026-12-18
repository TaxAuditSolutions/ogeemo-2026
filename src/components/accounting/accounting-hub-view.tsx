'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  Activity,
  ArrowLeft,
  BookOpen,
  Calculator,
  CalendarCheck,
  ChevronRight,
  FileDigit,
  FileInput,
  FileOutput,
  FileSignature,
  FileText,
  Landmark,
  LayoutGrid,
  LoaderCircle,
  PlayCircle,
  Settings,
  ShieldCheck,
  TrendingDown,
  TrendingUp,
  Users,
  WalletCards,
  type LucideIcon,
} from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { ActionChip } from '@/components/dashboard/ActionChip';
import { useAuth } from '@/context/auth-context';
import { useToast } from '@/hooks/use-toast';
import {
  ACCOUNTING_HUB_GROUPS,
  resolveAccountingHubMode,
  type AccountingHubCardDefinition,
  type AccountingHubMode,
} from '@/lib/accounting-hub-options';
import { getActionChips, type ActionChipData } from '@/services/project-service';

const ICON_MAP: Record<AccountingHubCardDefinition['iconName'], LucideIcon> = {
  FileDigit,
  FileSignature,
  FileOutput,
  TrendingUp,
  FileText,
  TrendingDown,
  FileInput,
  WalletCards,
  PlayCircle,
  Users,
  Landmark,
  BookOpen,
  Activity,
  ShieldCheck,
  LayoutGrid,
  Settings,
};

export function AccountingHubView() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const { user } = useAuth();
  const { toast } = useToast();

  const resolvedMode = resolveAccountingHubMode(searchParams);
  const [activeMode, setActiveMode] = useState<AccountingHubMode>(resolvedMode);
  const [navItems, setNavItems] = useState<ActionChipData[]>([]);
  const [isLoadingChips, setIsLoadingChips] = useState(false);

  useEffect(() => {
    setActiveMode(resolveAccountingHubMode(searchParams));
  }, [searchParams]);

  const loadNavItems = useCallback(async () => {
    if (!user) {
      setIsLoadingChips(false);
      return;
    }
    setIsLoadingChips(true);
    try {
      const items = await getActionChips(user.uid, 'accounting');
      setNavItems(items);
    } catch (error) {
      console.error('Failed to load accounting quick nav items:', error);
      toast({
        variant: 'destructive',
        title: 'Error Loading Actions',
        description: 'Could not load your quick navigation actions.',
      });
    } finally {
      setIsLoadingChips(false);
    }
  }, [user, toast]);

  useEffect(() => {
    if (activeMode !== 'quick-nav') return;
    void loadNavItems();
    const handleChipsUpdate = () => void loadNavItems();
    window.addEventListener('accountingChipsUpdated', handleChipsUpdate);
    return () => window.removeEventListener('accountingChipsUpdated', handleChipsUpdate);
  }, [activeMode, loadNavItems]);

  const navigateMode = (nextMode: AccountingHubMode) => {
    setActiveMode(nextMode);
    if (nextMode === 'cards') {
      router.replace('/accounting');
    } else {
      router.push('/accounting?view=quick-nav');
    }
  };

  if (activeMode === 'quick-nav') {
    return (
      <div className="mx-auto w-full max-w-6xl space-y-6 p-4 sm:p-8 text-black">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => navigateMode('cards')}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-primary transition-colors"
          >
            <ArrowLeft className="h-4 w-4" /> Accounting Hub
          </button>
          <Button asChild variant="outline" size="sm">
            <Link href="/accounting/manage-navigation">
              <Settings className="mr-2 h-4 w-4" />
              Manage Quick Navigation
            </Link>
          </Button>
        </div>

        <Card className="shadow-md border-black/10">
          <CardHeader className="border-b bg-muted/20">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                <LayoutGrid className="h-5 w-5" />
              </div>
              <div>
                <CardTitle className="text-2xl font-headline text-primary">Quick Navigation Shortcuts</CardTitle>
                <CardDescription>
                  Your personalized grid of accounting tools. Use Manage Quick Navigation to add, remove, or reorder shortcuts.
                </CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent className="p-6">
            {isLoadingChips ? (
              <div className="flex h-48 w-full items-center justify-center">
                <LoaderCircle className="h-8 w-8 animate-spin text-primary" />
              </div>
            ) : navItems.length > 0 ? (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
                {navItems.map((chip, index) => (
                  <ActionChip key={chip.id} chip={chip} index={index} />
                ))}
              </div>
            ) : (
              <div className="text-center text-muted-foreground p-8">
                No shortcuts configured yet. Click Manage Quick Navigation to choose your shortcuts.
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-5xl space-y-6 p-4 sm:p-8 text-black">
      <Card className="shadow-md border-black/10">
        <CardContent className="p-6 sm:p-8 space-y-8">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b pb-5">
            <div className="flex items-center gap-4">
              <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                <Calculator className="h-7 w-7" />
              </div>
              <div>
                <h1 className="text-3xl font-bold font-headline text-primary">Accounting Hub</h1>
                <p className="text-base text-muted-foreground mt-0.5">What would you like to do?</p>
              </div>
            </div>
            <div className="flex flex-col items-stretch gap-2">
              <Button variant="outline" size="sm" className="justify-start" onClick={() => navigateMode('quick-nav')}>
                <LayoutGrid className="mr-2 h-4 w-4" /> Quick Navigation
              </Button>
              <Button asChild variant="outline" size="sm" className="justify-start">
                <Link href="/event-manager">
                  <CalendarCheck className="mr-2 h-4 w-4" /> Activity Manager
                </Link>
              </Button>
            </div>
          </div>

          <section className="relative overflow-hidden rounded-2xl border border-primary/30 bg-primary text-primary-foreground shadow-md">
            <div className="absolute -right-16 -top-20 h-48 w-48 rounded-full border border-white/10" />
            <div className="absolute -bottom-24 right-28 h-48 w-48 rounded-full border border-white/10" />
            <div className="relative flex flex-col gap-5 p-5 sm:p-6 md:flex-row md:items-center md:justify-between">
              <div className="max-w-xl">
                <div className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-primary-foreground/80">
                  <ShieldCheck className="h-4 w-4" />
                  Accounting flagship
                </div>
                <h2 className="text-2xl font-bold font-headline">Know what deserves a closer look</h2>
                <p className="mt-2 text-sm leading-relaxed text-primary-foreground/85">
                  Run an analytical review of transaction patterns, exceptions, duplicate records, and supporting evidence.
                  The results help you review your books — they are not proof of wrongdoing.
                </p>
              </div>
              <div className="flex shrink-0 flex-col gap-2 sm:flex-row md:flex-col lg:flex-row">
                <Button asChild size="lg" variant="secondary" className="font-bold">
                  <Link href="/accounting/ai-audit">
                    Run Accounting Audit
                    <ChevronRight className="ml-2 h-4 w-4" />
                  </Link>
                </Button>
                <Button asChild size="lg" variant="outline" className="border-white/30 bg-transparent text-primary-foreground hover:bg-white/10 hover:text-primary-foreground">
                  <Link href="/accounting/audit-readiness">Audit Readiness</Link>
                </Button>
              </div>
            </div>
          </section>

          <div className="space-y-7">
            {ACCOUNTING_HUB_GROUPS.map((group) => (
              <section key={group.heading} className="space-y-3">
                <h2 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  {group.heading}
                </h2>
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  {group.items.map((item) => {
                    const Icon = ICON_MAP[item.iconName];
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          if (item.mode) {
                            navigateMode(item.mode);
                          } else if (item.href) {
                            router.push(item.href);
                          }
                        }}
                        className="group flex w-full items-center gap-4 rounded-2xl border bg-card p-5 text-left shadow-sm transition-all hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-md"
                      >
                        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary transition-colors group-hover:bg-primary group-hover:text-primary-foreground">
                          <Icon className="h-6 w-6" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <h3 className="text-base font-bold text-foreground group-hover:text-primary transition-colors">
                            {item.title}
                          </h3>
                          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                            {item.description}
                          </p>
                        </div>
                        <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-primary" />
                      </button>
                    );
                  })}
                </div>
              </section>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

