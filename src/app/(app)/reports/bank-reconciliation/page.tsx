'use client';

import React, { useState, useEffect, useMemo, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import {
  LoaderCircle,
  Printer,
  ShieldCheck,
  CheckCircle2,
  Clock,
  XCircle,
  ArrowRight,
} from 'lucide-react';
import { format, parseISO, isValid } from 'date-fns';
import { useAuth } from '@/context/auth-context';
import { useToast } from '@/hooks/use-toast';
import { useReactToPrint } from '@/hooks/use-react-to-print';
import {
  getIncomeTransactions,
  getExpenseTransactions,
  type IncomeTransaction,
  type ExpenseTransaction,
} from '@/core/accounting-service';
import { ReportsPageHeader } from '@/components/reports/page-header';
import { OgeemoIcon } from '@/components/icons/ogeemo-icons';
import { cn, formatCurrency } from '@/lib/utils';
import { Separator } from '@/components/ui/separator';

function BankReconciliationReportContent() {
  const { user } = useAuth();
  const { toast } = useToast();
  const { handlePrint, contentRef } = useReactToPrint();
  const searchParams = useSearchParams();

  const [income, setIncome] = useState<IncomeTransaction[]>([]);
  const [expenses, setExpenses] = useState<ExpenseTransaction[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const fromParam = searchParams.get('from');
  const toParam = searchParams.get('to');

  const renderDate = (dateStr: string | null) => {
    if (!dateStr) return '';
    const date = parseISO(dateStr);
    if (isValid(date)) return format(date, 'PP');
    const fallback = new Date(dateStr);
    if (isValid(fallback)) return format(fallback, 'PP');
    return dateStr;
  };

  useEffect(() => {
    async function loadData() {
      if (!user) {
        setIsLoading(false);
        return;
      }
      setIsLoading(true);
      try {
        const [inc, exp] = await Promise.all([
          getIncomeTransactions(user.uid),
          getExpenseTransactions(user.uid),
        ]);
        setIncome(inc);
        setExpenses(exp);
      } catch (error: any) {
        toast({ variant: 'destructive', title: 'Load Failed', description: error.message });
      } finally {
        setIsLoading(false);
      }
    }
    loadData();
  }, [user, toast]);

  const reportData = useMemo(() => {
    const allLedger = [
      ...income.map(i => ({ ...i, type: 'income' as const })),
      ...expenses.map(e => ({ ...e, type: 'expense' as const })),
    ].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

    const outstandingItems = allLedger.filter(lt => !lt.isReconciled);
    const clearedItems = allLedger.filter(lt => lt.isReconciled);

    const bookBalance = allLedger.reduce(
      (sum, item) => (item.type === 'income' ? sum + item.totalAmount : sum - item.totalAmount),
      0
    );

    const totalOutstanding = outstandingItems.reduce(
      (sum, item) => (item.type === 'income' ? sum + item.totalAmount : sum - item.totalAmount),
      0
    );

    const outstandingExpenses = outstandingItems
      .filter(i => i.type === 'expense')
      .reduce((sum, i) => sum + i.totalAmount, 0);

    const depositsInTransit = outstandingItems
      .filter(i => i.type === 'income')
      .reduce((sum, i) => sum + i.totalAmount, 0);

    const adjustedBankBalance = bookBalance - totalOutstanding;

    return {
      outstandingItems,
      clearedItems,
      bookBalance,
      totalOutstanding,
      outstandingExpenses,
      depositsInTransit,
      adjustedBankBalance,
    };
  }, [income, expenses]);

  if (isLoading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <LoaderCircle className="h-8 w-8 animate-spin text-[#0c6b53] dark:text-emerald-400" />
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-5xl space-y-6 px-4 py-6 sm:px-8 sm:py-8">
      <ReportsPageHeader pageTitle="Bank Reconciliation Statement" />

      <header className="flex flex-wrap items-center justify-between gap-4 print:hidden">
        <div className="flex items-center gap-4">
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-2 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
            <OgeemoIcon name="bank-and-credit-card-accounts" className="h-10 w-10" framed={false} />
          </div>
          <div className="space-y-0.5">
            <h1 className="text-2xl sm:text-3xl font-bold font-headline tracking-tight text-slate-900 dark:text-slate-100 leading-tight">
              Bank Reconciliation
            </h1>
            <p className="text-sm sm:text-base text-slate-500 dark:text-slate-400">
              Reconcile ledger book balances against cleared and outstanding bank transactions.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Button
            variant="outline"
            onClick={handlePrint}
            className="h-10 rounded-xl border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200"
          >
            <Printer className="mr-2 h-4 w-4" />
            Print statement
          </Button>
          <Button
            asChild
            className="h-10 rounded-xl bg-[#0c6b53] hover:bg-[#095542] text-white px-4 font-medium shadow-xs"
          >
            <Link href="/accounting/ledgers">Open BKS Ledger</Link>
          </Button>
        </div>
      </header>

      <div className="space-y-6" ref={contentRef}>
        {/* Print-only Header */}
        <div className="hidden print:block text-center space-y-1.5 border-b border-slate-200 pb-6">
          <h2 className="text-2xl font-bold text-slate-900">Statement of Account Reconciliation</h2>
          <p className="text-sm text-slate-600">
            Reporting period:{' '}
            {fromParam ? `${renderDate(fromParam)} – ${toParam ? renderDate(toParam) : 'Present'}` : 'Year-to-date'}
          </p>
          <p className="text-xs text-slate-500">Generated {format(new Date(), 'PPpp')}</p>
        </div>

        {/* Reconciliation Summary Card */}
        <section className="rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.03)] overflow-hidden">
          <div className="bg-[#eef5f2] dark:bg-emerald-950/35 px-6 py-5 border-b border-slate-200/75 dark:border-slate-800">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="text-xs font-medium text-[#23433a]/75 dark:text-emerald-200/75">
                  Reporting period:{' '}
                  {fromParam ? `${renderDate(fromParam)} – ${toParam ? renderDate(toParam) : 'Present'}` : 'Year-to-date'}
                </p>
                <p className="text-xs text-[#23433a]/65 dark:text-emerald-200/60 mt-0.5 tabular-nums">
                  {reportData.clearedItems.length} cleared · {reportData.outstandingItems.length} outstanding
                </p>
              </div>
              <div className="flex items-center gap-5 sm:gap-8">
                <div>
                  <p className="text-xs font-medium text-slate-600 dark:text-slate-400">Book balance (GL)</p>
                  <p className="text-xl sm:text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
                    {formatCurrency(reportData.bookBalance)}
                  </p>
                </div>
                <ArrowRight className="h-5 w-5 text-[#0c6b53]/50 dark:text-emerald-400/50 shrink-0" />
                <div>
                  <p className="text-xs font-medium text-[#0c6b53] dark:text-emerald-300">Adjusted bank balance</p>
                  <p className="text-2xl sm:text-3xl font-bold tabular-nums text-[#0c6b53] dark:text-emerald-400">
                    {formatCurrency(reportData.adjustedBankBalance)}
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div className="p-6">
            <div className="max-w-2xl mx-auto space-y-3.5">
              <div className="flex justify-between items-center text-sm">
                <span className="text-slate-600 dark:text-slate-400">General ledger book balance</span>
                <span className="font-medium tabular-nums text-slate-900 dark:text-slate-100">
                  {formatCurrency(reportData.bookBalance)}
                </span>
              </div>
              <div className="flex justify-between items-center text-sm text-red-600 dark:text-red-400">
                <span className="inline-flex items-center gap-2">
                  <XCircle className="h-4 w-4 shrink-0" />
                  Less: Outstanding cheques &amp; payments
                </span>
                <span className="font-medium tabular-nums">({formatCurrency(reportData.outstandingExpenses)})</span>
              </div>
              <div className="flex justify-between items-center text-sm text-[#0c6b53] dark:text-emerald-400">
                <span className="inline-flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  Add: Deposits in transit
                </span>
                <span className="font-medium tabular-nums">+{formatCurrency(reportData.depositsInTransit)}</span>
              </div>
              <Separator className="bg-slate-200 dark:bg-slate-800" />
              <div className="flex justify-between items-center pt-1">
                <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Adjusted bank balance
                </span>
                <span className="text-xl font-bold tabular-nums text-[#0c6b53] dark:text-emerald-400">
                  {formatCurrency(reportData.adjustedBankBalance)}
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* Outstanding Items Table */}
        <section className="rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.03)] overflow-hidden print:border-none print:shadow-none">
          <div className="flex items-center justify-between gap-3 bg-[#eef5f2] dark:bg-emerald-950/35 px-5 py-3.5 border-b border-slate-200/75 dark:border-slate-800">
            <div className="flex items-center gap-2.5">
              <Clock className="h-4 w-4 text-[#0c6b53] dark:text-emerald-400" />
              <div>
                <h2 className="text-sm font-semibold text-[#23433a] dark:text-emerald-200">
                  Outstanding Transactions
                </h2>
                <p className="text-xs text-[#23433a]/75 dark:text-emerald-200/70">
                  Transactions recorded in Ogeemo that have not yet cleared at the bank.
                </p>
              </div>
            </div>
          </div>

          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="bg-slate-50/70 dark:bg-slate-800/40 hover:bg-slate-50/70 dark:hover:bg-slate-800/40 border-b border-slate-200/80 dark:border-slate-800">
                  <TableHead className="text-xs font-semibold text-slate-600 dark:text-slate-300 w-32">Date</TableHead>
                  <TableHead className="text-xs font-semibold text-slate-600 dark:text-slate-300">Contact / Payee</TableHead>
                  <TableHead className="text-xs font-semibold text-slate-600 dark:text-slate-300">Type</TableHead>
                  <TableHead className="text-right text-xs font-semibold text-slate-600 dark:text-slate-300">Amount</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {reportData.outstandingItems.length > 0 ? (
                  reportData.outstandingItems.map(item => (
                    <TableRow
                      key={item.id}
                      className="hover:bg-emerald-50/35 dark:hover:bg-emerald-950/20 border-b border-slate-100 dark:border-slate-800/80"
                    >
                      <TableCell className="text-xs tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap">
                        {item.date}
                      </TableCell>
                      <TableCell className="font-medium text-sm text-slate-900 dark:text-slate-100">
                        {item.company}
                      </TableCell>
                      <TableCell>
                        <span
                          className={cn(
                            'inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium capitalize',
                            item.type === 'income'
                              ? 'bg-[#e6f4ee] text-[#0c6b53] dark:bg-emerald-950/60 dark:text-emerald-300'
                              : 'bg-red-50 text-red-700 dark:bg-red-950/50 dark:text-red-300'
                          )}
                        >
                          {item.type}
                        </span>
                      </TableCell>
                      <TableCell
                        className={cn(
                          'text-right font-semibold tabular-nums whitespace-nowrap',
                          item.type === 'income'
                            ? 'text-[#0c6b53] dark:text-emerald-400'
                            : 'text-red-600 dark:text-red-400'
                        )}
                      >
                        {item.type === 'income' ? '+' : '-'}
                        {formatCurrency(item.totalAmount)}
                      </TableCell>
                    </TableRow>
                  ))
                ) : (
                  <TableRow>
                    <TableCell colSpan={4} className="h-24 text-center text-sm text-slate-500 dark:text-slate-400">
                      No outstanding items. Your general ledger and bank balance match.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>
        </section>

        <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 p-5 flex items-start gap-3">
          <ShieldCheck className="h-5 w-5 text-[#0c6b53] dark:text-emerald-400 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">
              Reconciliation verification note
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              This statement reconciles your internal bookkeeping records (Book Balance) with your cleared financial institution transactions (Adjusted Bank Balance) by accounting for uncleared payments and deposits in transit.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function BankReconciliationReportPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[60vh] w-full items-center justify-center">
          <LoaderCircle className="h-8 w-8 animate-spin text-[#0c6b53] dark:text-emerald-400" />
        </div>
      }
    >
      <BankReconciliationReportContent />
    </Suspense>
  );
}
