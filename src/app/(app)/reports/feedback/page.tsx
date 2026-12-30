'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
import { LoaderCircle, Eye, Printer, Search } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { getFeedback, type FeedbackData } from '@/services/feedback-service';
import { format } from 'date-fns';
import { ReportsPageHeader } from '@/components/reports/page-header';
import { OgeemoIcon } from '@/components/icons/ogeemo-icons';
import { useReactToPrint } from '@/hooks/use-react-to-print';
import { cn } from '@/lib/utils';

type TypeFilter = 'all' | 'bug' | 'feature' | 'general';

export default function FeedbackReportPage() {
  const [feedback, setFeedback] = useState<FeedbackData[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [selectedFeedback, setSelectedFeedback] = useState<FeedbackData | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('all');
  const { toast } = useToast();
  const { handlePrint, contentRef } = useReactToPrint();

  const loadFeedback = useCallback(async () => {
    setIsLoading(true);
    try {
      const data = await getFeedback();
      setFeedback(data);
    } catch (error: any) {
      toast({ variant: 'destructive', title: 'Failed to load feedback', description: error.message });
    } finally {
      setIsLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    loadFeedback();
  }, [loadFeedback]);

  const filteredFeedback = useMemo(() => {
    return feedback.filter(item => {
      if (typeFilter !== 'all') {
        const normalized = (item.type || 'general').toLowerCase();
        if (typeFilter === 'general') {
          if (normalized === 'bug' || normalized === 'feature') return false;
        } else if (normalized !== typeFilter) {
          return false;
        }
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          (item.topic || '').toLowerCase().includes(q) ||
          (item.reporterName || '').toLowerCase().includes(q) ||
          (item.feedback || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [feedback, typeFilter, searchQuery]);

  const getTypeBadgeStyle = (type: FeedbackData['type']) => {
    switch (type) {
      case 'bug':
        return 'bg-red-50 text-red-700 dark:bg-red-950/50 dark:text-red-300';
      case 'feature':
        return 'bg-[#e6f4ee] text-[#0c6b53] dark:bg-emerald-950/60 dark:text-emerald-300';
      default:
        return 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300';
    }
  };

  return (
    <>
      <div className="mx-auto w-full max-w-5xl space-y-6 px-4 py-6 sm:px-8 sm:py-8">
        <ReportsPageHeader pageTitle="Feedback Report" hubPath="/feedback" hubLabel="Feedback Form" />

        <header className="flex flex-wrap items-center justify-between gap-4 print:hidden">
          <div className="flex items-center gap-4">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-2 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
              <OgeemoIcon name="ogeemo-community" className="h-10 w-10" framed={false} />
            </div>
            <div className="space-y-0.5">
              <h1 className="text-2xl sm:text-3xl font-bold font-headline tracking-tight text-slate-900 dark:text-slate-100 leading-tight">
                Feedback Report
              </h1>
              <p className="text-sm sm:text-base text-slate-500 dark:text-slate-400">
                Review bug reports, feature requests, and general comments submitted by users.
              </p>
            </div>
          </div>

          <Button
            onClick={handlePrint}
            variant="outline"
            className="h-10 rounded-xl border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200"
          >
            <Printer className="mr-2 h-4 w-4" />
            Print report
          </Button>
        </header>

        <div ref={contentRef}>
          <section className="rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.03)] overflow-hidden print:border-none print:shadow-none">
            <div className="hidden print:block text-center p-5 border-b border-slate-200">
              <h2 className="text-2xl font-bold text-slate-900">Feedback Report</h2>
              <p className="text-xs text-slate-500 mt-1">Generated on {format(new Date(), 'PPP')}</p>
            </div>

            <div className="p-4 sm:p-5 border-b border-slate-200/80 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/60 flex flex-wrap items-center justify-between gap-3 print:hidden">
              <div className="relative flex-1 min-w-[220px] max-w-sm">
                <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <Input
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  placeholder="Search by topic, sender, or message..."
                  className="h-9 pl-9 rounded-xl border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-950 text-sm"
                />
              </div>

              <div className="inline-flex rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-950 p-1">
                {(['all', 'bug', 'feature', 'general'] as TypeFilter[]).map(tab => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setTypeFilter(tab)}
                    className={cn(
                      'rounded-lg px-3 py-1 text-xs font-medium capitalize transition-colors',
                      typeFilter === tab
                        ? 'bg-[#eef5f2] dark:bg-emerald-950/60 text-[#0c6b53] dark:text-emerald-300'
                        : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                    )}
                  >
                    {tab}
                  </button>
                ))}
              </div>
            </div>

            {isLoading ? (
              <div className="flex justify-center items-center h-48">
                <LoaderCircle className="h-6 w-6 animate-spin text-[#0c6b53] dark:text-emerald-400" />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow className="bg-[#eef5f2] dark:bg-emerald-950/35 hover:bg-[#eef5f2] dark:hover:bg-emerald-950/35 border-b border-slate-200/80 dark:border-slate-800">
                      <TableHead className="text-xs font-semibold text-[#23433a] dark:text-emerald-200 w-36">Date</TableHead>
                      <TableHead className="text-xs font-semibold text-[#23433a] dark:text-emerald-200">From</TableHead>
                      <TableHead className="text-xs font-semibold text-[#23433a] dark:text-emerald-200">Topic</TableHead>
                      <TableHead className="text-xs font-semibold text-[#23433a] dark:text-emerald-200 w-28">Type</TableHead>
                      <TableHead className="text-right text-xs font-semibold text-[#23433a] dark:text-emerald-200 w-24 print:hidden">
                        Actions
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredFeedback.length > 0 ? (
                      filteredFeedback.map(item => (
                        <TableRow
                          key={item.id}
                          className="hover:bg-emerald-50/35 dark:hover:bg-emerald-950/20 border-b border-slate-100 dark:border-slate-800/80"
                        >
                          <TableCell className="text-xs tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap">
                            {format(new Date(item.date), 'PP')}
                          </TableCell>
                          <TableCell className="font-medium text-slate-900 dark:text-slate-100">
                            {item.reporterName}
                          </TableCell>
                          <TableCell className="text-slate-700 dark:text-slate-300">{item.topic}</TableCell>
                          <TableCell>
                            <span
                              className={cn(
                                'inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium capitalize',
                                getTypeBadgeStyle(item.type)
                              )}
                            >
                              {item.type}
                            </span>
                          </TableCell>
                          <TableCell className="text-right print:hidden">
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => setSelectedFeedback(item)}
                              className="h-8 rounded-lg text-slate-600 dark:text-slate-300 hover:text-[#0c6b53] dark:hover:text-emerald-400"
                            >
                              <Eye className="mr-1.5 h-3.5 w-3.5" />
                              View
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))
                    ) : (
                      <TableRow>
                        <TableCell colSpan={5} className="h-28 text-center text-sm text-slate-500 dark:text-slate-400">
                          {feedback.length === 0
                            ? 'No feedback has been submitted yet.'
                            : 'No feedback matches your search or filter.'}
                        </TableCell>
                      </TableRow>
                    )}
                  </TableBody>
                </Table>
              </div>
            )}
          </section>
        </div>
      </div>

      <Dialog open={!!selectedFeedback} onOpenChange={() => setSelectedFeedback(null)}>
        <DialogContent className="max-w-lg rounded-2xl border-slate-200 dark:border-slate-800">
          <DialogHeader>
            <DialogTitle className="text-lg font-semibold text-slate-900 dark:text-slate-100">
              {selectedFeedback?.topic}
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-500 dark:text-slate-400">
              From {selectedFeedback?.reporterName} on{' '}
              {selectedFeedback ? format(new Date(selectedFeedback.date), 'PPP') : ''}
            </DialogDescription>
          </DialogHeader>
          <div className="py-3 whitespace-pre-wrap text-sm leading-relaxed text-slate-700 dark:text-slate-300 border-y border-slate-100 dark:border-slate-800">
            {selectedFeedback?.feedback}
          </div>
          <DialogFooter>
            <Button
              onClick={() => setSelectedFeedback(null)}
              className="rounded-xl bg-[#0c6b53] hover:bg-[#095542] text-white"
            >
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
