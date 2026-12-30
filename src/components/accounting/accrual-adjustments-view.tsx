'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { invoiceBalance, isInvoiceOverdue } from '@/lib/invoice-status';
import { sumCents } from '@/lib/ledger-totals';
import { displayDay, isPastDue } from '@/lib/payables';
import { parseLedgerDate } from '@/lib/ledger-date';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  TableFooter,
} from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { LoaderCircle, TrendingUp, TrendingDown, Printer, FileInput, ArrowUpDown, Search } from 'lucide-react';
import { ReportsPageHeader } from '@/components/reports/page-header';
import { OgeemoIcon, OgeemoInfoIcon as Info } from '@/components/icons/ogeemo-icons';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/context/auth-context';
import {
  getInvoices,
  getPayableBills,
  type Invoice,
  type PayableBill,
} from '@/core/accounting-service';
import { format } from 'date-fns';
import { useReactToPrint } from '@/hooks/use-react-to-print';
import { Separator } from '../ui/separator';
import { cn } from '@/lib/utils';

const formatCurrency = (amount: number) => {
  return amount.toLocaleString('en-US', { style: 'currency', currency: 'USD' });
};

export function AccrualAdjustmentsView() {
  const [unpaidInvoices, setUnpaidInvoices] = useState<Invoice[]>([]);
  const [unpaidBills, setUnpaidBills] = useState<PayableBill[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const [searchQuery, setSearchQuery] = useState('');

  const [arSortField, setArSortField] = useState<keyof Invoice>('dueDate');
  const [arSortDir, setArSortDir] = useState<'asc' | 'desc'>('asc');

  const [apSortField, setApSortField] = useState<keyof PayableBill>('dueDate');
  const [apSortDir, setApSortDir] = useState<'asc' | 'desc'>('asc');

  const { user } = useAuth();
  const { toast } = useToast();
  const { handlePrint, contentRef } = useReactToPrint();

  useEffect(() => {
    async function loadData() {
      if (!user) {
        setIsLoading(false);
        return;
      }
      setIsLoading(true);
      try {
        const [allInvoices, allBills] = await Promise.all([
          getInvoices(user.uid),
          getPayableBills(user.uid),
        ]);
        setUnpaidInvoices(
          allInvoices.filter(inv => inv.status !== 'draft' && invoiceBalance(inv.originalAmount, inv.amountPaid) > 0.001)
        );
        setUnpaidBills(allBills);
      } catch (error: any) {
        toast({
          variant: 'destructive',
          title: 'Failed to load report data',
          description: error.message,
        });
      } finally {
        setIsLoading(false);
      }
    }
    loadData();
  }, [user, toast]);

  const filteredAR = useMemo(() => {
    if (!searchQuery) return unpaidInvoices;
    const lowerQuery = searchQuery.toLowerCase();
    return unpaidInvoices.filter(
      inv =>
        (inv.companyName || '').toLowerCase().includes(lowerQuery) ||
        (inv.invoiceNumber || '').toLowerCase().includes(lowerQuery)
    );
  }, [unpaidInvoices, searchQuery]);

  const filteredAP = useMemo(() => {
    if (!searchQuery) return unpaidBills;
    const lowerQuery = searchQuery.toLowerCase();
    return unpaidBills.filter(
      bill =>
        (bill.vendor || '').toLowerCase().includes(lowerQuery) ||
        (bill.invoiceNumber || '').toLowerCase().includes(lowerQuery)
    );
  }, [unpaidBills, searchQuery]);

  const handleSortAR = (field: keyof Invoice) => {
    if (arSortField === field) {
      setArSortDir(arSortDir === 'asc' ? 'desc' : 'asc');
    } else {
      setArSortField(field);
      setArSortDir('asc');
    }
  };

  const handleSortAP = (field: keyof PayableBill) => {
    if (apSortField === field) {
      setApSortDir(apSortDir === 'asc' ? 'desc' : 'asc');
    } else {
      setApSortField(field);
      setApSortDir('asc');
    }
  };

  const sortedAR = useMemo(() => {
    return [...filteredAR].sort((a, b) => {
      const aVal = a[arSortField];
      const bVal = b[arSortField];

      if (aVal instanceof Date && bVal instanceof Date) {
        return arSortDir === 'asc' ? aVal.getTime() - bVal.getTime() : bVal.getTime() - aVal.getTime();
      }

      if (typeof aVal === 'string' && typeof bVal === 'string') {
        return arSortDir === 'asc' ? aVal.localeCompare(bVal) : bVal.localeCompare(aVal);
      }
      return 0;
    });
  }, [filteredAR, arSortField, arSortDir]);

  const sortedAP = useMemo(() => {
    return [...filteredAP].sort((a, b) => {
      if (apSortField === 'dueDate') {
        const aTime = parseLedgerDate(a.dueDate)?.getTime() ?? 0;
        const bTime = parseLedgerDate(b.dueDate)?.getTime() ?? 0;
        return apSortDir === 'asc' ? aTime - bTime : bTime - aTime;
      }

      const aVal = a[apSortField];
      const bVal = b[apSortField];
      if (typeof aVal === 'string' && typeof bVal === 'string') {
        return apSortDir === 'asc' ? aVal.localeCompare(bVal) : bVal.localeCompare(aVal);
      }
      return 0;
    });
  }, [filteredAP, apSortField, apSortDir]);

  const totalReceivables = useMemo(() => {
    return sumCents(sortedAR.map(inv => invoiceBalance(inv.originalAmount, inv.amountPaid)));
  }, [sortedAR]);

  const totalPayables = useMemo(() => {
    return sumCents(sortedAP.map(bill => bill.totalAmount));
  }, [sortedAP]);

  const netAdjustment = sumCents([totalReceivables, -totalPayables]);

  return (
    <div className="mx-auto w-full max-w-5xl space-y-6 px-4 py-6 sm:px-8 sm:py-8">
      <ReportsPageHeader pageTitle="Accrual Adjustments" hubPath="/accounting" hubLabel="Accounting Hub" />

      <header className="flex flex-wrap items-center justify-between gap-4 print:hidden">
        <div className="flex items-center gap-4">
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-2 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
            <OgeemoIcon name="accrual-adjustments" className="h-10 w-10" framed={false} />
          </div>
          <div className="space-y-0.5">
            <h1 className="text-2xl sm:text-3xl font-bold font-headline tracking-tight text-slate-900 dark:text-slate-100 leading-tight">
              Accrual Adjustments
            </h1>
            <p className="text-sm sm:text-base text-slate-500 dark:text-slate-400">
              Bridge your cash-basis bookkeeping ledger with year-end accrual reporting.
            </p>
          </div>
        </div>

        <Button
          onClick={handlePrint}
          disabled={isLoading}
          className="h-10 rounded-xl bg-[#0c6b53] hover:bg-[#095542] text-white px-4 font-medium shadow-xs"
        >
          <Printer className="mr-2 h-4 w-4" />
          Print report
        </Button>
      </header>

      <div className="space-y-6" ref={contentRef}>
        {/* Print Header */}
        <div className="hidden print:block text-center border-b border-slate-200 pb-5">
          <h1 className="text-2xl font-bold text-slate-900">Ogeemo Accrual Adjustments</h1>
          <p className="text-sm text-slate-600">Generated on {format(new Date(), 'PPPP')}</p>
          <p className="text-xs mt-1 text-slate-500">Source: Accounts Receivable &amp; Accounts Payable</p>
        </div>

        {/* Summary Card */}
        <section className="rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.03)] overflow-hidden">
          <div className="bg-[#eef5f2] dark:bg-emerald-950/35 px-6 py-5 border-b border-slate-200/75 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold text-[#23433a] dark:text-emerald-200">
                Net Accrual Adjustment
              </h2>
              <p className="text-xs text-[#23433a]/75 dark:text-emerald-200/70">
                Total adjustment to your cash-basis net profit based on unpaid A/R and A/P.
              </p>
            </div>
            <div className="text-left sm:text-right">
              <p
                className={cn(
                  'text-2xl sm:text-3xl font-bold tabular-nums',
                  netAdjustment >= 0 ? 'text-[#0c6b53] dark:text-emerald-400' : 'text-red-600 dark:text-red-400'
                )}
              >
                {formatCurrency(netAdjustment)}
              </p>
            </div>
          </div>

          <div className="p-6 grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
            <div className="space-y-3.5">
              <div className="flex justify-between items-center text-sm">
                <span className="text-slate-600 dark:text-slate-400 inline-flex items-center gap-2">
                  <OgeemoIcon name="accounts-receivable" className="h-4 w-4" framed={false} />
                  Accounts Receivable (unpaid)
                </span>
                <span className="font-semibold tabular-nums text-[#0c6b53] dark:text-emerald-400">
                  +{formatCurrency(totalReceivables)}
                </span>
              </div>
              <div className="flex justify-between items-center text-sm">
                <span className="text-slate-600 dark:text-slate-400 inline-flex items-center gap-2">
                  <FileInput className="h-4 w-4 text-red-600 dark:text-red-400" />
                  Accounts Payable (unpaid)
                </span>
                <span className="font-semibold tabular-nums text-red-600 dark:text-red-400">
                  -{formatCurrency(totalPayables)}
                </span>
              </div>
              <Separator className="bg-slate-200 dark:bg-slate-800" />
              <div className="flex justify-between items-center font-semibold text-base">
                <span className="text-slate-900 dark:text-slate-100">Year-end adjustment</span>
                <span
                  className={cn(
                    'tabular-nums font-bold',
                    netAdjustment >= 0 ? 'text-[#0c6b53] dark:text-emerald-400' : 'text-red-600 dark:text-red-400'
                  )}
                >
                  {formatCurrency(netAdjustment)}
                </span>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-4 text-xs text-slate-600 dark:text-slate-400 space-y-2 leading-relaxed">
              <div className="flex items-center gap-1.5 text-slate-800 dark:text-slate-200 font-semibold">
                <Info className="h-3.5 w-3.5 text-[#0c6b53] dark:text-emerald-400" />
                How this report works
              </div>
              <p>
                This report pulls live balances from <strong>Accounts Receivable</strong> (earned income not yet received) and <strong>Accounts Payable</strong> (incurred expenses not yet paid).
              </p>
              <p className="text-slate-700 dark:text-slate-300">
                When you post payment on an invoice or bill, it automatically moves into the BKS General Ledger and clears from this report.
              </p>
            </div>
          </div>
        </section>

        {/* Search Input */}
        <div className="flex justify-end print:hidden">
          <div className="relative w-full sm:w-80">
            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <Input
              placeholder="Filter by client, vendor, or invoice #..."
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              className="h-10 pl-9 rounded-xl border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 text-sm"
            />
          </div>
        </div>

        {isLoading ? (
          <div className="h-56 flex flex-col items-center justify-center gap-3 rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900">
            <LoaderCircle className="h-7 w-7 animate-spin text-[#0c6b53] dark:text-emerald-400" />
            <p className="text-sm text-slate-500 dark:text-slate-400">Loading receivables and payables...</p>
          </div>
        ) : (
          <div className="space-y-6">
            {/* Receivables Table */}
            <section className="rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.03)] overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-2 bg-[#eef5f2] dark:bg-emerald-950/35 px-5 py-3.5 border-b border-slate-200/75 dark:border-slate-800">
                <div className="flex items-center gap-2">
                  <TrendingUp className="h-4 w-4 text-[#0c6b53] dark:text-emerald-400" />
                  <div>
                    <h2 className="text-sm font-semibold text-[#23433a] dark:text-emerald-200">
                      Outstanding Receivables
                    </h2>
                    <p className="text-xs text-[#23433a]/75 dark:text-emerald-200/70">
                      Unpaid client invoices from Accounts Receivable.
                    </p>
                  </div>
                </div>
                <span className="text-xs font-medium text-[#23433a]/75 dark:text-emerald-200/75 tabular-nums">
                  {sortedAR.length} {sortedAR.length === 1 ? 'invoice' : 'invoices'}
                </span>
              </div>

              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow className="bg-slate-50/70 dark:bg-slate-800/40 hover:bg-slate-50/70 dark:hover:bg-slate-800/40 border-b border-slate-200/80 dark:border-slate-800">
                      <TableHead
                        className="cursor-pointer text-xs font-semibold text-slate-600 dark:text-slate-300"
                        onClick={() => handleSortAR('companyName')}
                      >
                        Client <ArrowUpDown className="ml-1 h-3 w-3 inline opacity-50" />
                      </TableHead>
                      <TableHead
                        className="cursor-pointer text-xs font-semibold text-slate-600 dark:text-slate-300"
                        onClick={() => handleSortAR('invoiceNumber')}
                      >
                        Invoice # <ArrowUpDown className="ml-1 h-3 w-3 inline opacity-50" />
                      </TableHead>
                      <TableHead
                        className="cursor-pointer text-xs font-semibold text-slate-600 dark:text-slate-300"
                        onClick={() => handleSortAR('dueDate')}
                      >
                        Due date <ArrowUpDown className="ml-1 h-3 w-3 inline opacity-50" />
                      </TableHead>
                      <TableHead className="text-right text-xs font-semibold text-slate-600 dark:text-slate-300">
                        Balance due
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {sortedAR.length > 0 ? (
                      sortedAR.map(inv => (
                        <TableRow
                          key={inv.id}
                          className="hover:bg-emerald-50/35 dark:hover:bg-emerald-950/20 border-b border-slate-100 dark:border-slate-800/80"
                        >
                          <TableCell className="font-medium text-slate-900 dark:text-slate-100">
                            {inv.companyName}
                          </TableCell>
                          <TableCell className="tabular-nums text-slate-600 dark:text-slate-300">
                            {inv.invoiceNumber}
                          </TableCell>
                          <TableCell className="tabular-nums text-slate-600 dark:text-slate-400">
                            {format(inv.dueDate, 'PP')}
                            {isInvoiceOverdue(inv) && (
                              <span className="ml-2 inline-flex items-center rounded-md bg-red-50 dark:bg-red-950/50 px-1.5 py-0.5 text-[11px] font-medium text-red-700 dark:text-red-300">
                                Overdue
                              </span>
                            )}
                          </TableCell>
                          <TableCell className="text-right font-medium tabular-nums text-[#0c6b53] dark:text-emerald-400">
                            {formatCurrency(invoiceBalance(inv.originalAmount, inv.amountPaid))}
                          </TableCell>
                        </TableRow>
                      ))
                    ) : (
                      <TableRow>
                        <TableCell colSpan={4} className="h-24 text-center text-sm text-slate-500 dark:text-slate-400">
                          No outstanding receivables match your search.
                        </TableCell>
                      </TableRow>
                    )}
                  </TableBody>
                  {sortedAR.length > 0 && (
                    <TableFooter className="bg-[#eef5f2]/65 dark:bg-emerald-950/25 border-t border-slate-200/80 dark:border-slate-800">
                      <TableRow>
                        <TableCell colSpan={3} className="text-right text-sm font-semibold text-[#23433a] dark:text-emerald-200">
                          Subtotal receivables
                        </TableCell>
                        <TableCell className="text-right text-base font-bold tabular-nums text-[#0c6b53] dark:text-emerald-400">
                          {formatCurrency(totalReceivables)}
                        </TableCell>
                      </TableRow>
                    </TableFooter>
                  )}
                </Table>
              </div>
            </section>

            {/* Payables Table */}
            <section className="rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.03)] overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-2 bg-[#eef5f2] dark:bg-emerald-950/35 px-5 py-3.5 border-b border-slate-200/75 dark:border-slate-800">
                <div className="flex items-center gap-2">
                  <TrendingDown className="h-4 w-4 text-red-600 dark:text-red-400" />
                  <div>
                    <h2 className="text-sm font-semibold text-[#23433a] dark:text-emerald-200">
                      Outstanding Payables
                    </h2>
                    <p className="text-xs text-[#23433a]/75 dark:text-emerald-200/70">
                      Unpaid vendor bills from Accounts Payable.
                    </p>
                  </div>
                </div>
                <span className="text-xs font-medium text-[#23433a]/75 dark:text-emerald-200/75 tabular-nums">
                  {sortedAP.length} {sortedAP.length === 1 ? 'bill' : 'bills'}
                </span>
              </div>

              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow className="bg-slate-50/70 dark:bg-slate-800/40 hover:bg-slate-50/70 dark:hover:bg-slate-800/40 border-b border-slate-200/80 dark:border-slate-800">
                      <TableHead
                        className="cursor-pointer text-xs font-semibold text-slate-600 dark:text-slate-300"
                        onClick={() => handleSortAP('vendor')}
                      >
                        Vendor <ArrowUpDown className="ml-1 h-3 w-3 inline opacity-50" />
                      </TableHead>
                      <TableHead
                        className="cursor-pointer text-xs font-semibold text-slate-600 dark:text-slate-300"
                        onClick={() => handleSortAP('invoiceNumber')}
                      >
                        Invoice # <ArrowUpDown className="ml-1 h-3 w-3 inline opacity-50" />
                      </TableHead>
                      <TableHead
                        className="cursor-pointer text-xs font-semibold text-slate-600 dark:text-slate-300"
                        onClick={() => handleSortAP('dueDate')}
                      >
                        Due date <ArrowUpDown className="ml-1 h-3 w-3 inline opacity-50" />
                      </TableHead>
                      <TableHead className="text-right text-xs font-semibold text-slate-600 dark:text-slate-300">
                        Amount due
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {sortedAP.length > 0 ? (
                      sortedAP.map(bill => (
                        <TableRow
                          key={bill.id}
                          className="hover:bg-emerald-50/35 dark:hover:bg-emerald-950/20 border-b border-slate-100 dark:border-slate-800/80"
                        >
                          <TableCell className="font-medium text-slate-900 dark:text-slate-100">
                            {bill.vendor}
                          </TableCell>
                          <TableCell className="tabular-nums text-slate-600 dark:text-slate-300">
                            {bill.invoiceNumber || '—'}
                          </TableCell>
                          <TableCell className="tabular-nums text-slate-600 dark:text-slate-400">
                            {displayDay(bill.dueDate, d => format(d, 'PP'))}
                            {isPastDue(bill.dueDate) && (
                              <span className="ml-2 inline-flex items-center rounded-md bg-red-50 dark:bg-red-950/50 px-1.5 py-0.5 text-[11px] font-medium text-red-700 dark:text-red-300">
                                Overdue
                              </span>
                            )}
                          </TableCell>
                          <TableCell className="text-right font-medium tabular-nums text-red-600 dark:text-red-400">
                            {formatCurrency(bill.totalAmount)}
                          </TableCell>
                        </TableRow>
                      ))
                    ) : (
                      <TableRow>
                        <TableCell colSpan={4} className="h-24 text-center text-sm text-slate-500 dark:text-slate-400">
                          No outstanding payables match your search.
                        </TableCell>
                      </TableRow>
                    )}
                  </TableBody>
                  {sortedAP.length > 0 && (
                    <TableFooter className="bg-red-50/60 dark:bg-red-950/20 border-t border-slate-200/80 dark:border-slate-800">
                      <TableRow>
                        <TableCell colSpan={3} className="text-right text-sm font-semibold text-slate-700 dark:text-slate-200">
                          Subtotal payables
                        </TableCell>
                        <TableCell className="text-right text-base font-bold tabular-nums text-red-600 dark:text-red-400">
                          {formatCurrency(totalPayables)}
                        </TableCell>
                      </TableRow>
                    </TableFooter>
                  )}
                </Table>
              </div>
            </section>
          </div>
        )}
      </div>
    </div>
  );
}
