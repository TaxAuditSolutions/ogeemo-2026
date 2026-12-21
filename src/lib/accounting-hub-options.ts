/**
 * Pure configuration and routing helpers for the Accounting Hub (/accounting).
 */

import type { OgeemoIconName } from '@/components/icons/ogeemo-icons';

export type AccountingHubMode = 'cards' | 'quick-nav';

export interface AccountingHubCardDefinition {
  id: string;
  title: string;
  description: string;
  href?: string;
  mode?: AccountingHubMode;
  ogeemoIcon: OgeemoIconName;
  iconName:
    | 'FileDigit'
    | 'FileSignature'
    | 'FileOutput'
    | 'TrendingUp'
    | 'FileText'
    | 'TrendingDown'
    | 'FileInput'
    | 'WalletCards'
    | 'PlayCircle'
    | 'Users'
    | 'Landmark'
    | 'BookOpen'
    | 'Activity'
    | 'ShieldCheck'
    | 'LayoutGrid'
    | 'Settings';
}

export interface AccountingHubGroup {
  heading: string;
  items: readonly AccountingHubCardDefinition[];
}

export const ACCOUNTING_HUB_GROUPS: readonly AccountingHubGroup[] = [
  {
    heading: 'Bill clients & get paid',
    items: [
      {
        id: 'create-invoice',
        title: 'Create an Invoice',
        description: 'Bill a client for completed work, logged time, or products and services.',
        href: '/accounting/invoices/create',
        ogeemoIcon: 'create-invoice',
        iconName: 'FileDigit',
      },
      {
        id: 'manage-quotes',
        title: 'Manage Quotes & Work Orders',
        description: 'Create quotes, track client approvals, convert to work orders or invoices, and follow jobs to completion.',
        href: '/accounting/quotes',
        ogeemoIcon: 'quote-manager',
        iconName: 'FileSignature',
      },
      {
        id: 'accounts-receivable',
        title: 'Accounts Receivable',
        description: 'Track sent invoices, record client payments, and follow up on overdue balances.',
        href: '/accounting/accounts-receivable',
        ogeemoIcon: 'accounts-receivable',
        iconName: 'FileOutput',
      },
      {
        id: 'record-income',
        title: 'Record Income',
        description: 'Log direct sales, deposits, or other business revenue in the BKS Ledger.',
        href: '/accounting/ledgers?tab=income',
        ogeemoIcon: 'manage-income',
        iconName: 'TrendingUp',
      },
    ],
  },
  {
    heading: 'Capture receipts & pay expenses',
    items: [
      {
        id: 'scan-receipt',
        title: 'Scan or Upload a Receipt',
        description: 'Extract vendor, date, tax, and total from receipts into your staging queue.',
        href: '/accounting/receipt-processor',
        ogeemoIcon: 'receipt-intake',
        iconName: 'FileText',
      },
      {
        id: 'record-expense',
        title: 'Record an Expense',
        description: 'Enter a business expense in the BKS Ledger or manage expense categories.',
        href: '/accounting/ledgers?tab=expenses',
        ogeemoIcon: 'manage-expenses',
        iconName: 'TrendingDown',
      },
      {
        id: 'accounts-payable',
        title: 'Accounts Payable (Bills to Pay)',
        description: 'Track supplier bills, due dates, and outgoing payments.',
        href: '/accounting/accounts-payable',
        ogeemoIcon: 'accounts-payable',
        iconName: 'FileInput',
      },
      {
        id: 'bank-statements',
        title: 'Bank & Credit Card Accounts',
        description: 'Manage business bank accounts, credit cards, book balances, and reconcile CSV statements against your books.',
        href: '/accounting/bank-statements',
        ogeemoIcon: 'bank-and-credit-card-accounts',
        iconName: 'WalletCards',
      },
    ],
  },
  {
    heading: 'Pay your team',
    items: [
      {
        id: 'run-payroll',
        title: 'Run Payroll',
        description: 'Calculate gross pay, deductions, and net pay from employee hours and salaries.',
        href: '/accounting/payroll/run',
        ogeemoIcon: 'run-payroll',
        iconName: 'PlayCircle',
      },
      {
        id: 'payroll-history',
        title: 'Payroll History & Settings',
        description: 'Review past payroll runs, pay stubs, CRA remittances, and payroll settings.',
        href: '/accounting/payroll/history',
        ogeemoIcon: 'payroll-history',
        iconName: 'Users',
      },
    ],
  },
  {
    heading: 'Manage loans, financing & capital assets',
    items: [
      {
        id: 'loan-manager',
        title: 'Loan Manager (Payable & Receivable)',
        description: 'Track money borrowed by the business (loans payable) and money lent out (loans receivable), interest, and repayments.',
        href: '/accounting/loan-manager',
        ogeemoIcon: 'loan-manager',
        iconName: 'Landmark',
      },
      {
        id: 'capital-assets',
        title: 'Capital Assets & Equipment',
        description: 'Track business vehicles, equipment, property purchases, and capital cost allowance (CCA).',
        href: '/accounting/asset-management',
        ogeemoIcon: 'capital-assets',
        iconName: 'WalletCards',
      },
    ],
  },
  {
    heading: 'Review books, taxes & reports',
    items: [
      {
        id: 'ai-audit',
        title: 'Accounting Audit',
        description: 'Review your ledgers, transaction patterns, exceptions, and supporting evidence.',
        href: '/accounting/ai-audit',
        ogeemoIcon: 'accounting-audit',
        iconName: 'ShieldCheck',
      },
      {
        id: 'bks-ledger',
        title: 'BKS General Ledger',
        description: 'View, filter, and manage all income and expense entries in your complete general ledger.',
        href: '/accounting/ledgers',
        ogeemoIcon: 'my-ledger',
        iconName: 'BookOpen',
      },
      {
        id: 'financial-snapshot',
        title: 'Financial Snapshot & Income Statement',
        description: 'See your financial health at a glance and open your detailed income statement.',
        href: '/accounting/financial-snapshot',
        ogeemoIcon: 'financial-snapshot',
        iconName: 'Activity',
      },
      {
        id: 'tax-center',
        title: 'Tax Center (Sales Tax, Remittances & Categories)',
        description: 'Calculate GST/HST sales tax, review payroll remittances, and manage tax categories and rates.',
        href: '/accounting/tax',
        ogeemoIcon: 'tax-center',
        iconName: 'ShieldCheck',
      },
      {
        id: 'audit-readiness',
        title: 'Audit Readiness & Record Keeping',
        description: 'Verify receipt documentation, review auditor checklists, and keep your books defensible.',
        href: '/accounting/audit-readiness',
        ogeemoIcon: 'audit-readiness',
        iconName: 'FileText',
      },
      {
        id: 'accrual-adjustments',
        title: 'Accrual Adjustments',
        description: 'Record and review deferred revenue and prepaid expense adjustments.',
        href: '/accounting/reports/accrual-adjustments',
        ogeemoIcon: 'accrual-adjustments',
        iconName: 'BookOpen',
      },
    ],
  },
  {
    heading: 'Quick Navigation & Setup',
    items: [
      {
        id: 'quick-nav',
        title: 'Quick Navigation Shortcuts',
        description: 'Open your customizable grid of favorite accounting shortcuts (Petty Cash, Loans, Assets, Products & Services, and more).',
        mode: 'quick-nav',
        ogeemoIcon: 'my-menu',
        iconName: 'LayoutGrid',
      },
      {
        id: 'manage-quick-nav',
        title: 'Manage Quick Navigation',
        description: 'Choose and reorder which accounting shortcuts appear on your Quick Navigation view.',
        href: '/accounting/manage-navigation',
        ogeemoIcon: 'manage-my-menu',
        iconName: 'Settings',
      },
    ],
  },
];

export interface SearchParamsLike {
  get(name: string): string | null;
}

export function resolveAccountingHubMode(searchParams: SearchParamsLike | null | undefined): AccountingHubMode {
  if (!searchParams) return 'cards';
  const view = searchParams.get('view') || searchParams.get('mode');
  if (view === 'quick-nav' || view === 'shortcuts') {
    return 'quick-nav';
  }
  return 'cards';
}

export function getAccountingBackLabel(hubLabel: string): string {
  return `Back to ${hubLabel.trim()}`;
}
