'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { LoaderCircle, SlidersHorizontal } from 'lucide-react';
import { OgeemoIcon, OgeemoInfoIcon as Info } from '@/components/icons/ogeemo-icons';
import { useAuth } from '@/context/auth-context';
import { getActionChips, type ActionChipData } from '@/services/project-service';
import { useToast } from '@/hooks/use-toast';
import { ActionChip } from '@/components/dashboard/ActionChip';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

export default function HrHubPage() {
  const [navItems, setNavItems] = useState<ActionChipData[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isInfoOpen, setIsInfoOpen] = useState(false);
  const { user } = useAuth();
  const { toast } = useToast();

  const loadNavItems = useCallback(async () => {
    if (user) {
      setIsLoading(true);
      try {
        const items = await getActionChips(user.uid, 'hr');
        setNavItems(items);
      } catch (error) {
        console.error('Failed to load HR quick nav items:', error);
        toast({
          variant: 'destructive',
          title: 'Error Loading Actions',
          description: 'Could not load your quick navigation actions.',
        });
      } finally {
        setIsLoading(false);
      }
    } else {
      setIsLoading(false);
    }
  }, [user, toast]);

  useEffect(() => {
    loadNavItems();
    const handleChipsUpdate = () => loadNavItems();
    window.addEventListener('hrChipsUpdated', handleChipsUpdate);
    return () => window.removeEventListener('hrChipsUpdated', handleChipsUpdate);
  }, [loadNavItems]);

  return (
    <>
      <div className="mx-auto w-full max-w-6xl space-y-6 px-4 py-6 sm:px-8 sm:py-8">
        <header className="flex flex-wrap items-center justify-between gap-4 print:hidden">
          <div className="flex items-center gap-4">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-2 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
              <OgeemoIcon name="hr-hub" className="h-10 w-10" framed={false} />
            </div>
            <div className="space-y-0.5">
              <h1 className="text-2xl sm:text-3xl font-bold font-headline tracking-tight text-slate-900 dark:text-slate-100 leading-tight">
                Human Resources Hub
              </h1>
              <p className="text-sm sm:text-base text-slate-500 dark:text-slate-400">
                Manage your team, time logs, leave requests, and payroll tools in one place.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setIsInfoOpen(true)}
              className="h-10 rounded-xl border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200"
            >
              <Info className="mr-1.5 h-4 w-4" />
              Guide
            </Button>
            <Button
              asChild
              className="h-10 rounded-xl bg-[#0c6b53] hover:bg-[#095542] text-white px-4 font-medium shadow-xs"
            >
              <Link href="/hr-manager/manage-navigation">
                <SlidersHorizontal className="mr-2 h-4 w-4" />
                Manage quick navigation
              </Link>
            </Button>
          </div>
        </header>

        <section className="rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.03)] overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 bg-[#eef5f2] dark:bg-emerald-950/35 px-5 py-3.5 border-b border-slate-200/75 dark:border-slate-800">
            <div>
              <h2 className="text-sm font-semibold text-[#23433a] dark:text-emerald-200">
                Quick Navigation Actions
              </h2>
              <p className="text-xs text-[#23433a]/75 dark:text-emerald-200/70">
                Your personalized shortcuts to HR tools and reports.
              </p>
            </div>
            {!isLoading && (
              <span className="text-xs font-medium text-[#23433a]/75 dark:text-emerald-200/75 tabular-nums">
                {navItems.length} {navItems.length === 1 ? 'shortcut' : 'shortcuts'}
              </span>
            )}
          </div>

          <div className="p-5 sm:p-6">
            {isLoading ? (
              <div className="flex h-48 w-full items-center justify-center">
                <LoaderCircle className="h-7 w-7 animate-spin text-[#0c6b53] dark:text-emerald-400" />
              </div>
            ) : navItems.length > 0 ? (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
                {navItems.map((chip, index) => (
                  <ActionChip key={chip.id} chip={chip} index={index} />
                ))}
              </div>
            ) : (
              <div className="py-12 text-center space-y-3">
                <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                  No HR shortcuts configured yet.
                </p>
                <Button asChild variant="outline" className="rounded-xl">
                  <Link href="/hr-manager/manage-navigation">Customize shortcuts</Link>
                </Button>
              </div>
            )}
          </div>
        </section>
      </div>

      <Dialog open={isInfoOpen} onOpenChange={setIsInfoOpen}>
        <DialogContent className="rounded-2xl border-slate-200 dark:border-slate-800 max-w-md">
          <DialogHeader>
            <DialogTitle>About the HR Hub</DialogTitle>
            <DialogDescription>
              Your central workspace for Human Resources tools and team management.
            </DialogDescription>
          </DialogHeader>
          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed py-2">
            This dashboard displays your Quick Navigation shortcuts for HR. Click{' '}
            <strong>Manage quick navigation</strong> to add, remove, or reorder the tools you use most often.
          </p>
          <DialogFooter>
            <Button
              onClick={() => setIsInfoOpen(false)}
              className="rounded-xl bg-[#0c6b53] hover:bg-[#095542] text-white"
            >
              Got it
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
