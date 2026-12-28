'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  ChevronRight,
  Settings,
} from 'lucide-react';

import { Button } from '@/components/ui/button';
import { ActionChip } from '@/components/dashboard/ActionChip';
import { OgeemoIcon, type OgeemoIconName } from '@/components/icons/ogeemo-icons';
import { useAuth } from '@/context/auth-context';
import {
  getExpenseTransactions,
  getIncomeTransactions,
  getInternalAccounts,
  getInvoices,
  getPayableBills,
  type ExpenseTransaction,
  type IncomeTransaction,
  type InternalAccount,
  type Invoice,
  type PayableBill,
} from '@/core/accounting-service';
import {
  t2125ExpenseCategories,
  t2125IncomeCategories,
} from '@/data/standard-expense-categories';
import { resolveAccountingHubMode } from '@/lib/accounting-hub-options';
import { ACCOUNTING_WORKSPACE_SECTIONS } from '@/lib/accounting-workspace-nav';
import { summarizeCash } from '@/lib/cash-balance';
import { buildIncomeStatement } from '@/lib/income-statement';
import { invoiceBalance, isInvoiceOverdue } from '@/lib/invoice-status';
import { sumCents } from '@/lib/ledger-totals';
import { isPastDue } from '@/lib/payables';
import { getActionChips, type ActionChipData } from '@/services/project-service';
import {
  getReceiptQueueItems,
  type ReceiptStagingItem,
} from '@/services/receipt-staging-service';
import { cn } from '@/lib/utils';

const formatCurrency = (amount: number) =>
  new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 2,
  }).format(amount);

const formatCompactCurrency = (amount: number) => {
  const abs = Math.abs(amount);
  if (abs >= 1_000_000) {
    return `${amount < 0 ? '-' : ''}$${(abs / 1_000_000).toFixed(1)}M`;
  }
  if (abs >= 10_000) {
    return `${amount < 0 ? '-' : ''}$${(abs / 1_000).toFixed(1)}k`;
  }
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  }).format(amount);
};

interface PrimaryDailyAction {
  id: string;
  title: string;
  description: string;
  href: string;
  icon: OgeemoIconName;
}

const PRIMARY_DAILY_ACTIONS: readonly PrimaryDailyAction[] = [
  {
    id: 'create-invoice',
    title: 'Create an Invoice',
    description: 'Bill a client for completed work, logged time, or products and services.',
    href: '/accounting/invoices/create',
    icon: 'create-invoice',
  },
  {
    id: 'scan-receipt',
    title: 'Scan or Upload a Receipt',
    description: 'Extract vendor, date, tax, and total from receipts into your staging queue.',
    href: '/accounting/receipt-processor',
    icon: 'receipt-intake',
  },
  {
    id: 'general-ledger',
    title: 'Record Income or Expense',
    description: 'Log sales, deposits, and business expenses in the BKS General Ledger.',
    href: '/accounting/ledgers',
    icon: 'my-ledger',
  },
  {
    id: 'run-payroll',
    title: 'Run Payroll',
    description: 'Calculate gross pay, deductions, and net pay from employee hours and salaries.',
    href: '/accounting/payroll/run',
    icon: 'run-payroll',
  },
];

interface AttentionItem {
  id: string;
  title: string;
  detail: string;
  href: string;
  actionLabel: string;
  tone: 'alert' | 'warning' | 'neutral';
  icon: OgeemoIconName;
}

export function AccountingHubView() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const { user } = useAuth();
  const quickNavRef = useRef<HTMLElement | null>(null);

  const [accounts, setAccounts] = useState<InternalAccount[]>([]);
  const [income, setIncome] = useState<IncomeTransaction[]>([]);
  const [expenses, setExpenses] = useState<ExpenseTransaction[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [bills, setBills] = useState<PayableBill[]>([]);
  const [receiptQueue, setReceiptQueue] = useState<ReceiptStagingItem[]>([]);
  const [navItems, setNavItems] = useState<ActionChipData[]>([]);
  const [isLoadingVitals, setIsLoadingVitals] = useState(true);
  const [isLoadingChips, setIsLoadingChips] = useState(true);

  const loadOverviewData = useCallback(async () => {
    if (!user?.uid) {
      setIsLoadingVitals(false);
      return;
    }
    setIsLoadingVitals(true);
    try {
      const [
        accountData,
        incomeData,
        expenseData,
        invoiceData,
        billData,
        receiptData,
      ] = await Promise.all([
        getInternalAccounts(user.uid).catch(() => [] as InternalAccount[]),
        getIncomeTransactions(user.uid).catch(() => [] as IncomeTransaction[]),
        getExpenseTransactions(user.uid).catch(() => [] as ExpenseTransaction[]),
        getInvoices(user.uid).catch(() => [] as Invoice[]),
        getPayableBills(user.uid).catch(() => [] as PayableBill[]),
        getReceiptQueueItems().catch(() => [] as ReceiptStagingItem[]),
      ]);

      setAccounts(accountData);
      setIncome(incomeData);
      setExpenses(expenseData);
      setInvoices(invoiceData);
      setBills(billData);
      setReceiptQueue(receiptData);
    } finally {
      setIsLoadingVitals(false);
    }
  }, [user?.uid]);

  const loadNavItems = useCallback(async () => {
    if (!user?.uid) {
      setIsLoadingChips(false);
      return;
    }
    setIsLoadingChips(true);
    try {
      const items = await getActionChips(user.uid, 'accounting');
      setNavItems(items);
    } catch {
      setNavItems([]);
    } finally {
      setIsLoadingChips(false);
    }
  }, [user?.uid]);

  useEffect(() => {
    void loadOverviewData();
  }, [loadOverviewData]);

  useEffect(() => {
    void loadNavItems();
    const handleChipsUpdate = () => void loadNavItems();
    window.addEventListener('accountingChipsUpdated', handleChipsUpdate);
    return () => window.removeEventListener('accountingChipsUpdated', handleChipsUpdate);
  }, [loadNavItems]);

  // Backward compatibility: /accounting?view=quick-nav scrolls directly to Quick Access shortcuts
  useEffect(() => {
    if (resolveAccountingHubMode(searchParams) === 'quick-nav' && quickNavRef.current) {
      quickNavRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [searchParams]);

  const vitals = useMemo(() => {
    const cashSummary = summarizeCash(accounts, income, expenses);
    const bankAccountCount = accounts.filter(
      (a) => a.type !== 'Credit Card' && a.businessType !== 'Personal',
    ).length;

    const openInvoices = invoices.filter(
      (inv) => inv.status !== 'draft' && invoiceBalance(inv.originalAmount, inv.amountPaid) > 0.01,
    );
    const arTotal = sumCents(
      openInvoices.map((inv) => invoiceBalance(inv.originalAmount, inv.amountPaid)),
    );
    const overdueInvoices = openInvoices.filter((inv) => isInvoiceOverdue(inv));
    const overdueArTotal = sumCents(
      overdueInvoices.map((inv) => invoiceBalance(inv.originalAmount, inv.amountPaid)),
    );

    const apTotal = sumCents(bills.map((bill) => bill.totalAmount));
    const pastDueBills = bills.filter((bill) => isPastDue(bill.dueDate));
    const pastDueApTotal = sumCents(pastDueBills.map((bill) => bill.totalAmount));

    const pendingReceipts = receiptQueue.filter((item) => item.status !== 'posted').length;

    const now = new Date();
    const yearStatement = buildIncomeStatement(
      income,
      expenses,
      { from: new Date(now.getFullYear(), 0, 1), to: now },
      {
        salesLine: t2125IncomeCategories.find((c) => c.key === 'sales')?.line ?? '',
        expenseCategories: t2125ExpenseCategories,
      },
    );

    return {
      cashBalance: cashSummary.totalCash,
      bankAccountCount,
      creditCardOwing: cashSummary.creditCardOwing,
      unassignedCashCount: cashSummary.unassigned.count,
      arTotal,
      openInvoiceCount: openInvoices.length,
      overdueInvoiceCount: overdueInvoices.length,
      overdueArTotal,
      apTotal,
      openBillCount: bills.length,
      pastDueBillCount: pastDueBills.length,
      pastDueApTotal,
      pendingReceipts,
      ytdIncome: yearStatement.businessIncome.gross,
      ytdExpenses: yearStatement.totalExpenses,
      ytdNetIncome: yearStatement.netProfitOrLoss,
    };
  }, [accounts, income, expenses, invoices, bills, receiptQueue]);

  const attentionItems = useMemo<AttentionItem[]>(() => {
    const list: AttentionItem[] = [];

    if (vitals.overdueInvoiceCount > 0) {
      list.push({
        id: 'overdue-ar',
        title: `${vitals.overdueInvoiceCount} overdue client ${vitals.overdueInvoiceCount === 1 ? 'invoice' : 'invoices'}`,
        detail: `${formatCurrency(vitals.overdueArTotal)} past due across open receivables.`,
        href: '/accounting/accounts-receivable',
        actionLabel: 'Review AR',
        tone: 'alert',
        icon: 'accounts-receivable',
      });
    }

    if (vitals.pastDueBillCount > 0) {
      list.push({
        id: 'past-due-ap',
        title: `${vitals.pastDueBillCount} supplier ${vitals.pastDueBillCount === 1 ? 'bill' : 'bills'} past due`,
        detail: `${formatCurrency(vitals.pastDueApTotal)} scheduled in Accounts Payable.`,
        href: '/accounting/accounts-payable',
        actionLabel: 'Pay bills',
        tone: 'warning',
        icon: 'accounts-payable',
      });
    }

    if (vitals.pendingReceipts > 0) {
      list.push({
        id: 'pending-receipts',
        title: `${vitals.pendingReceipts} ${vitals.pendingReceipts === 1 ? 'receipt' : 'receipts'} waiting in queue`,
        detail: 'Review extracted details and post confirmed expenses to your ledger.',
        href: '/accounting/receipt-processor',
        actionLabel: 'Open queue',
        tone: 'warning',
        icon: 'receipt-intake',
      });
    }

    if (vitals.unassignedCashCount > 0) {
      list.push({
        id: 'unassigned-cash',
        title: `${vitals.unassignedCashCount} ledger ${vitals.unassignedCashCount === 1 ? 'entry' : 'entries'} without a bank account`,
        detail: 'Assign entries to a business account for an accurate cash position.',
        href: '/accounting/bank-statements',
        actionLabel: 'Check accounts',
        tone: 'neutral',
        icon: 'bank-and-credit-card-accounts',
      });
    }

    return list;
  }, [vitals]);

  const modulePillars = useMemo(
    () => ACCOUNTING_WORKSPACE_SECTIONS.filter((section) => section.id !== 'overview'),
    [],
  );

  return (
    <div className="p-4 sm:p-6 space-y-6">
      {/* 1. Live Financial Vitals Strip */}
      <section aria-label="Live financial vitals">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
          {/* Cash & Bank */}
          <Link
            href="/accounting/bank-statements"
            className="group flex flex-col justify-between rounded-xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 transition-all duration-150 hover:border-[#0c6b53]/45 hover:shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Cash &amp; Bank
              </span>
              <ArrowUpRight className="h-3.5 w-3.5 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[#0c6b53] dark:group-hover:text-emerald-400" />
            </div>
            {isLoadingVitals ? (
              <div className="mt-2.5 space-y-2">
                <div className="h-7 w-28 animate-pulse rounded bg-slate-200/70 dark:bg-slate-800" />
                <div className="h-3.5 w-24 animate-pulse rounded bg-slate-100 dark:bg-slate-800/70" />
              </div>
            ) : (
              <div className="mt-2">
                <p className="font-mono tabular-nums text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
                  {formatCurrency(vitals.cashBalance)}
                </p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 truncate">
                  {vitals.bankAccountCount > 0
                    ? `${vitals.bankAccountCount} business ${vitals.bankAccountCount === 1 ? 'account' : 'accounts'}`
                    : 'No bank accounts yet'}
                  {vitals.creditCardOwing > 0
                    ? ` · ${formatCompactCurrency(vitals.creditCardOwing)} on cards`
                    : ''}
                </p>
              </div>
            )}
          </Link>

          {/* Accounts Receivable */}
          <Link
            href="/accounting/accounts-receivable"
            className="group flex flex-col justify-between rounded-xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 transition-all duration-150 hover:border-[#0c6b53]/45 hover:shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Receivables (AR)
              </span>
              <ArrowUpRight className="h-3.5 w-3.5 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[#0c6b53] dark:group-hover:text-emerald-400" />
            </div>
            {isLoadingVitals ? (
              <div className="mt-2.5 space-y-2">
                <div className="h-7 w-28 animate-pulse rounded bg-slate-200/70 dark:bg-slate-800" />
                <div className="h-3.5 w-24 animate-pulse rounded bg-slate-100 dark:bg-slate-800/70" />
              </div>
            ) : (
              <div className="mt-2">
                <p className="font-mono tabular-nums text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
                  {formatCurrency(vitals.arTotal)}
                </p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 truncate">
                  <span>{vitals.openInvoiceCount} open</span>
                  {vitals.overdueInvoiceCount > 0 && (
                    <>
                      <span aria-hidden="true"> · </span>
                      <span className="font-medium text-rose-600 dark:text-rose-400">
                        {vitals.overdueInvoiceCount} overdue
                      </span>
                    </>
                  )}
                </p>
              </div>
            )}
          </Link>

          {/* Accounts Payable */}
          <Link
            href="/accounting/accounts-payable"
            className="group flex flex-col justify-between rounded-xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 transition-all duration-150 hover:border-[#0c6b53]/45 hover:shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Payables (AP)
              </span>
              <ArrowUpRight className="h-3.5 w-3.5 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[#0c6b53] dark:group-hover:text-emerald-400" />
            </div>
            {isLoadingVitals ? (
              <div className="mt-2.5 space-y-2">
                <div className="h-7 w-28 animate-pulse rounded bg-slate-200/70 dark:bg-slate-800" />
                <div className="h-3.5 w-24 animate-pulse rounded bg-slate-100 dark:bg-slate-800/70" />
              </div>
            ) : (
              <div className="mt-2">
                <p className="font-mono tabular-nums text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
                  {formatCurrency(vitals.apTotal)}
                </p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 truncate">
                  <span>{vitals.openBillCount} {vitals.openBillCount === 1 ? 'bill' : 'bills'} due</span>
                  {vitals.pastDueBillCount > 0 && (
                    <>
                      <span aria-hidden="true"> · </span>
                      <span className="font-medium text-amber-600 dark:text-amber-400">
                        {vitals.pastDueBillCount} past due
                      </span>
                    </>
                  )}
                </p>
              </div>
            )}
          </Link>

          {/* Receipt Queue */}
          <Link
            href="/accounting/receipt-processor"
            className="group flex flex-col justify-between rounded-xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 transition-all duration-150 hover:border-[#0c6b53]/45 hover:shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Receipt Queue
              </span>
              <ArrowUpRight className="h-3.5 w-3.5 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[#0c6b53] dark:group-hover:text-emerald-400" />
            </div>
            {isLoadingVitals ? (
              <div className="mt-2.5 space-y-2">
                <div className="h-7 w-16 animate-pulse rounded bg-slate-200/70 dark:bg-slate-800" />
                <div className="h-3.5 w-24 animate-pulse rounded bg-slate-100 dark:bg-slate-800/70" />
              </div>
            ) : (
              <div className="mt-2">
                <p className="font-mono tabular-nums text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
                  {vitals.pendingReceipts}
                </p>
                <p className="mt-1 text-xs truncate">
                  {vitals.pendingReceipts > 0 ? (
                    <span className="font-medium text-amber-600 dark:text-amber-400">
                      Awaiting review
                    </span>
                  ) : (
                    <span className="text-emerald-700 dark:text-emerald-400">
                      Queue caught up
                    </span>
                  )}
                </p>
              </div>
            )}
          </Link>

          {/* YTD Net Income */}
          <Link
            href="/accounting/financial-snapshot"
            className="group flex flex-col justify-between rounded-xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 transition-all duration-150 hover:border-[#0c6b53]/45 hover:shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 sm:col-span-2 lg:col-span-1"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                YTD Net Income
              </span>
              <ArrowUpRight className="h-3.5 w-3.5 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[#0c6b53] dark:group-hover:text-emerald-400" />
            </div>
            {isLoadingVitals ? (
              <div className="mt-2.5 space-y-2">
                <div className="h-7 w-28 animate-pulse rounded bg-slate-200/70 dark:bg-slate-800" />
                <div className="h-3.5 w-28 animate-pulse rounded bg-slate-100 dark:bg-slate-800/70" />
              </div>
            ) : (
              <div className="mt-2">
                <p
                  className={cn(
                    'font-mono tabular-nums text-xl font-bold tracking-tight',
                    vitals.ytdNetIncome >= 0
                      ? 'text-[#0c6b53] dark:text-emerald-400'
                      : 'text-rose-600 dark:text-rose-400',
                  )}
                >
                  {formatCurrency(vitals.ytdNetIncome)}
                </p>
                <p className="mt-1 font-mono tabular-nums text-xs text-slate-500 dark:text-slate-400 truncate">
                  In {formatCompactCurrency(vitals.ytdIncome)} · Out {formatCompactCurrency(vitals.ytdExpenses)}
                </p>
              </div>
            )}
          </Link>
        </div>
      </section>

      {/* 2. Primary Daily Workflows (Activity Manager-style 2x2 Grid) */}
      <section aria-label="Primary accounting actions" className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Daily accounting actions
          </h2>
          <Link
            href="/accounting/quotes"
            className="text-xs font-medium text-[#0c6b53] dark:text-emerald-400 hover:underline whitespace-nowrap"
          >
            Quotes &amp; Work Orders →
          </Link>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {PRIMARY_DAILY_ACTIONS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => router.push(item.href)}
              className="group flex w-full items-center gap-4 sm:gap-5 rounded-xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 px-5 py-5 text-left transition-all duration-150 hover:-translate-y-0.5 hover:border-[#0c6b53]/40 hover:shadow-[0_8px_20px_-12px_rgba(15,23,42,0.16)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
            >
              <div className="flex h-14 w-14 shrink-0 items-center justify-center transition-transform duration-150 group-hover:scale-[1.03]">
                <OgeemoIcon name={item.icon} className="h-full w-full" framed={false} />
              </div>

              <div
                className="h-12 w-px shrink-0 bg-slate-200/85 dark:bg-slate-800"
                aria-hidden="true"
              />

              <div className="min-w-0 flex-1">
                <h3 className="text-base font-bold tracking-tight text-slate-900 dark:text-slate-100 group-hover:text-[#0c6b53] dark:group-hover:text-emerald-300 transition-colors">
                  {item.title}
                </h3>
                <p className="mt-1 text-xs sm:text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                  {item.description}
                </p>
              </div>

              <ChevronRight className="h-5 w-5 shrink-0 text-[#0c6b53]/70 dark:text-emerald-400/70 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-[#0c6b53] dark:group-hover:text-emerald-300" />
            </button>
          ))}
        </div>
      </section>

      {/* 3. Needs Attention & Accounting Modules Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left: Needs Attention + Analytical Audit Review */}
        <section
          aria-label="Review and attention"
          className="lg:col-span-7 rounded-xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden"
        >
          <div className="flex items-center justify-between gap-3 border-b border-slate-200/75 dark:border-slate-800 px-5 py-3.5">
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                Needs attention &amp; review
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Live exceptions from your books and analytical review tools
              </p>
            </div>
            <Link
              href="/accounting/financial-snapshot"
              className="text-xs font-medium text-[#0c6b53] dark:text-emerald-400 hover:underline whitespace-nowrap"
            >
              Financial Snapshot
            </Link>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
            {isLoadingVitals ? (
              <div className="p-5 space-y-3">
                <div className="h-12 animate-pulse rounded-lg bg-slate-100 dark:bg-slate-800/70" />
                <div className="h-12 animate-pulse rounded-lg bg-slate-100 dark:bg-slate-800/70" />
              </div>
            ) : attentionItems.length > 0 ? (
              attentionItems.map((item) => (
                <Link
                  key={item.id}
                  href={item.href}
                  className="group flex items-center justify-between gap-4 px-5 py-3.5 transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/40"
                >
                  <div className="flex min-w-0 items-center gap-3.5">
                    <OgeemoIcon name={item.icon} framed={false} className="h-8 w-8 shrink-0" />
                    <div className="min-w-0">
                      <p className="flex items-center gap-1.5 text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {item.tone !== 'neutral' && (
                          <AlertTriangle
                            className={cn(
                              'h-3.5 w-3.5 shrink-0',
                              item.tone === 'alert'
                                ? 'text-rose-600 dark:text-rose-400'
                                : 'text-amber-600 dark:text-amber-400',
                            )}
                          />
                        )}
                        <span className="truncate">{item.title}</span>
                      </p>
                      <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 truncate">
                        {item.detail}
                      </p>
                    </div>
                  </div>
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#0c6b53] dark:text-emerald-400 whitespace-nowrap shrink-0">
                    {item.actionLabel}
                    <ChevronRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                  </span>
                </Link>
              ))
            ) : (
              <div className="flex items-center gap-3 px-5 py-4">
                <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    No overdue invoices, past-due bills, or unreviewed receipts
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Your open receivables, payables, and receipt intake queue are up to date.
                  </p>
                </div>
              </div>
            )}

            {/* Calm Accounting Audit & Readiness Row */}
            <div className="flex flex-wrap items-center justify-between gap-4 bg-[#f6faf8]/80 dark:bg-emerald-950/20 px-5 py-4">
              <div className="flex min-w-0 items-center gap-3.5 flex-1">
                <OgeemoIcon name="accounting-audit" framed={false} className="h-9 w-9 shrink-0" />
                <div className="min-w-0">
                  <p className="text-sm font-bold text-slate-900 dark:text-slate-100">
                    Accounting Audit &amp; Readiness
                  </p>
                  <p className="mt-0.5 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                    Run an analytical review of transaction patterns, duplicates, and supporting evidence.
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <Button
                  asChild
                  size="sm"
                  className="h-8 rounded-lg bg-[#0c6b53] hover:bg-[#095542] text-white text-xs font-semibold whitespace-nowrap"
                >
                  <Link href="/accounting/ai-audit">Run Audit</Link>
                </Button>
                <Button
                  asChild
                  variant="outline"
                  size="sm"
                  className="h-8 rounded-lg border-slate-200 dark:border-slate-700 text-xs font-medium whitespace-nowrap"
                >
                  <Link href="/accounting/audit-readiness">Readiness</Link>
                </Button>
              </div>
            </div>
          </div>
        </section>

        {/* Right: Structured Module Directory by Pillar */}
        <section
          aria-label="Accounting modules"
          className="lg:col-span-5 rounded-xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden"
        >
          <div className="border-b border-slate-200/75 dark:border-slate-800 px-5 py-3.5">
            <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              All accounting modules
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Jump directly to any workspace section or specialized tool
            </p>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
            {modulePillars.map((pillar) => (
              <div key={pillar.id} className="px-5 py-3.5 space-y-2">
                <Link
                  href={pillar.href}
                  className="group flex items-center justify-between gap-2"
                >
                  <span className="flex items-center gap-2.5 text-sm font-semibold text-slate-900 dark:text-slate-100 group-hover:text-[#0c6b53] dark:group-hover:text-emerald-300 transition-colors">
                    <OgeemoIcon name={pillar.icon} framed={false} className="h-5 w-5 shrink-0" />
                    <span>{pillar.label}</span>
                  </span>
                  <ChevronRight className="h-4 w-4 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:text-[#0c6b53] dark:group-hover:text-emerald-300" />
                </Link>
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 pl-7 text-xs text-slate-500 dark:text-slate-400">
                  {pillar.subViews.map((sub, idx) => (
                    <React.Fragment key={sub.id}>
                      {idx > 0 && (
                        <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">
                          ·
                        </span>
                      )}
                      <Link
                        href={sub.href}
                        className="hover:text-[#0c6b53] dark:hover:text-emerald-300 hover:underline transition-colors whitespace-nowrap"
                      >
                        {sub.label}
                      </Link>
                    </React.Fragment>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* 4. Customizable Quick Access Shortcuts Footer (Activity Manager pattern) */}
      <section
        ref={quickNavRef}
        aria-label="Quick navigation shortcuts"
        className="border-t border-slate-200/85 dark:border-slate-800 pt-5 space-y-3.5"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              Quick access shortcuts
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Your personalized accounting shortcuts across ledgers, tax, loans, and reports
            </p>
          </div>
          <Button
            asChild
            variant="outline"
            size="sm"
            className="h-8 rounded-lg border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs font-medium text-[#0c6b53] dark:text-emerald-300 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            <Link href="/accounting/manage-navigation">
              <Settings className="mr-1.5 h-3.5 w-3.5 text-slate-500" />
              Customize shortcuts
            </Link>
          </Button>
        </div>

        {isLoadingChips ? (
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-5 gap-3">
            {[0, 1, 2, 3, 4].map((i) => (
              <div
                key={i}
                className="h-16 animate-pulse rounded-xl border border-slate-200/70 dark:border-slate-800 bg-white dark:bg-slate-900"
              />
            ))}
          </div>
        ) : navItems.length > 0 ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
            {navItems.map((chip, index) => (
              <ActionChip key={chip.id} chip={chip} index={index} />
            ))}
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed border-slate-300/80 dark:border-slate-700 bg-white/70 dark:bg-slate-900/50 px-5 py-4">
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400">
              No custom shortcuts pinned yet. Pin your most-used accounting tools like Petty Cash, Sales Tax, or Income Statement here.
            </p>
            <Button asChild size="sm" variant="outline" className="h-8 text-xs whitespace-nowrap">
              <Link href="/accounting/manage-navigation">Choose shortcuts</Link>
            </Button>
          </div>
        )}
      </section>
    </div>
  );
}
