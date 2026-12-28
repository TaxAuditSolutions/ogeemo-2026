import type { OgeemoIconName } from '@/components/icons/ogeemo-icons';

export type AccountingSectionId =
  | 'overview'
  | 'billing'
  | 'receipts-payables'
  | 'banking-ledger'
  | 'payroll'
  | 'loans-assets'
  | 'reports-tax-audit';

export interface AccountingSubView {
  id: string;
  label: string;
  href: string;
  icon: OgeemoIconName;
  /** Additional route prefixes that should mark this sub-view active. */
  matchPrefixes?: readonly string[];
}

export interface AccountingWorkspaceSection {
  id: AccountingSectionId;
  label: string;
  subtitle: string;
  href: string;
  icon: OgeemoIconName;
  /** Route prefixes belonging to this section (checked longest-match first). */
  matchPrefixes: readonly string[];
  subViews: readonly AccountingSubView[];
}

export const ACCOUNTING_PRINT_ROUTE_PREFIXES: readonly string[] = [
  '/accounting/invoices/preview',
  '/accounting/invoices/receipt',
  '/accounting/invoices/view',
  '/accounting/payroll/history/stub',
];

export function isAccountingPrintRoute(pathname: string | null | undefined): boolean {
  if (!pathname) return false;
  return ACCOUNTING_PRINT_ROUTE_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

export const ACCOUNTING_WORKSPACE_SECTIONS: readonly AccountingWorkspaceSection[] = [
  {
    id: 'overview',
    label: 'Overview',
    subtitle: 'Manage billing, expenses, banking, payroll, and books from one coordinated workspace.',
    href: '/accounting',
    icon: 'accounting-hub',
    matchPrefixes: [
      '/accounting/manage-navigation',
      '/accounting/onboarding',
      '/accounting/bks',
      '/accounting/bks-info',
    ],
    subViews: [],
  },
  {
    id: 'billing',
    label: 'Billing & AR',
    subtitle: 'Quotes, work orders, invoices, and incoming client payments.',
    href: '/accounting/accounts-receivable',
    icon: 'accounts-receivable',
    matchPrefixes: [
      '/accounting/accounts-receivable',
      '/accounting/quotes',
      '/accounting/invoices',
      '/accounting/work-orders',
      '/accounting/invoicing-report',
      '/accounting/service-items',
      '/accounting/integrations',
    ],
    subViews: [
      {
        id: 'ar',
        label: 'Accounts Receivable',
        href: '/accounting/accounts-receivable',
        icon: 'accounts-receivable',
      },
      {
        id: 'quotes',
        label: 'Quotes',
        href: '/accounting/quotes',
        icon: 'quote-manager',
        matchPrefixes: ['/accounting/quotes'],
      },
      {
        id: 'create-invoice',
        label: 'Create Invoice',
        href: '/accounting/invoices/create',
        icon: 'create-invoice',
        matchPrefixes: ['/accounting/invoices'],
      },
      {
        id: 'work-orders',
        label: 'Work Orders',
        href: '/accounting/work-orders',
        icon: 'work-orders',
        matchPrefixes: ['/accounting/work-orders'],
      },
      {
        id: 'invoicing-report',
        label: 'Invoicing Report',
        href: '/accounting/invoicing-report',
        icon: 'reports-hub',
      },
      {
        id: 'service-items',
        label: 'Products & Services',
        href: '/accounting/service-items',
        icon: 'products-and-services',
      },
      {
        id: 'helcim',
        label: 'Payments',
        href: '/accounting/integrations/helcim-setup',
        icon: 'settings',
        matchPrefixes: ['/accounting/integrations'],
      },
    ],
  },
  {
    id: 'receipts-payables',
    label: 'Receipts & AP',
    subtitle: 'Receipt scanning, supplier bills, and outgoing cash.',
    href: '/accounting/receipt-processor',
    icon: 'receipt-intake',
    matchPrefixes: [
      '/accounting/receipt-processor',
      '/accounting/receipt-archive',
      '/accounting/accounts-payable',
      '/accounting/petty-cash',
    ],
    subViews: [
      {
        id: 'receipt-queue',
        label: 'Receipt Queue',
        href: '/accounting/receipt-processor',
        icon: 'receipt-intake',
      },
      {
        id: 'receipt-archive',
        label: 'Receipt Archive',
        href: '/accounting/receipt-archive',
        icon: 'receipt-archive',
      },
      {
        id: 'ap',
        label: 'Accounts Payable',
        href: '/accounting/accounts-payable',
        icon: 'accounts-payable',
      },
      {
        id: 'petty-cash',
        label: 'Petty Cash',
        href: '/accounting/petty-cash',
        icon: 'petty-cash',
      },
    ],
  },
  {
    id: 'banking-ledger',
    label: 'Banking & Ledger',
    subtitle: 'General ledger entries, bank accounts, and statement reconciliation.',
    href: '/accounting/ledgers',
    icon: 'my-ledger',
    matchPrefixes: [
      '/accounting/ledgers',
      '/accounting/bank-statements',
      '/accounting/reports/bank-reconciliation',
      '/accounting/cash-accounting',
      '/accounting/accrual-accounting',
    ],
    subViews: [
      {
        id: 'ledgers',
        label: 'General Ledger',
        href: '/accounting/ledgers',
        icon: 'my-ledger',
      },
      {
        id: 'bank-statements',
        label: 'Bank & Cards',
        href: '/accounting/bank-statements',
        icon: 'bank-and-credit-card-accounts',
      },
      {
        id: 'bank-reconciliation',
        label: 'Reconciliation',
        href: '/accounting/reports/bank-reconciliation',
        icon: 'audit-readiness',
      },
      {
        id: 'cash-accounting',
        label: 'Cash Accounting',
        href: '/accounting/cash-accounting',
        icon: 'manage-income',
      },
      {
        id: 'accrual-accounting',
        label: 'Accrual Accounting',
        href: '/accounting/accrual-accounting',
        icon: 'accrual-accounting',
      },
    ],
  },
  {
    id: 'payroll',
    label: 'Payroll',
    subtitle: 'Team pay runs, pay stubs, workers, and source deductions.',
    href: '/accounting/payroll/run',
    icon: 'run-payroll',
    matchPrefixes: [
      '/accounting/payroll',
      '/accounting/tax/payroll-remittances',
    ],
    subViews: [
      {
        id: 'run-payroll',
        label: 'Run Payroll',
        href: '/accounting/payroll/run',
        icon: 'run-payroll',
      },
      {
        id: 'payroll-history',
        label: 'Payroll History',
        href: '/accounting/payroll/history',
        icon: 'payroll-history',
        matchPrefixes: ['/accounting/payroll/history'],
      },
      {
        id: 'manage-workers',
        label: 'Workers',
        href: '/accounting/payroll/manage-workers',
        icon: 'employees',
      },
      {
        id: 'payroll-remittances',
        label: 'Remittances',
        href: '/accounting/tax/payroll-remittances',
        icon: 'tax-center',
      },
      {
        id: 'payroll-settings',
        label: 'Settings',
        href: '/accounting/payroll/settings',
        icon: 'payroll-settings',
      },
    ],
  },
  {
    id: 'loans-assets',
    label: 'Loans & Assets',
    subtitle: 'Business financing, capital equipment, CCA, and owner equity.',
    href: '/accounting/loan-manager',
    icon: 'loan-manager',
    matchPrefixes: [
      '/accounting/loan-manager',
      '/accounting/loan-application',
      '/accounting/asset-management',
      '/accounting/equity',
    ],
    subViews: [
      {
        id: 'loan-manager',
        label: 'Loan Manager',
        href: '/accounting/loan-manager',
        icon: 'loan-manager',
      },
      {
        id: 'loan-application',
        label: 'Loan Application',
        href: '/accounting/loan-application',
        icon: 'document-manager',
      },
      {
        id: 'asset-management',
        label: 'Capital Assets',
        href: '/accounting/asset-management',
        icon: 'capital-assets',
      },
      {
        id: 'equity',
        label: "Owner's Equity",
        href: '/accounting/equity',
        icon: 'financial-snapshot',
      },
    ],
  },
  {
    id: 'reports-tax-audit',
    label: 'Reports, Tax & Audit',
    subtitle: 'Financial statements, analytical audit review, and tax filings.',
    href: '/accounting/financial-snapshot',
    icon: 'financial-snapshot',
    matchPrefixes: [
      '/accounting/financial-snapshot',
      '/accounting/reports/income-statement',
      '/accounting/reports/accrual-adjustments',
      '/accounting/ai-audit',
      '/accounting/audit-readiness',
      '/accounting/tax',
    ],
    subViews: [
      {
        id: 'financial-snapshot',
        label: 'Financial Snapshot',
        href: '/accounting/financial-snapshot',
        icon: 'financial-snapshot',
      },
      {
        id: 'income-statement',
        label: 'Income Statement',
        href: '/accounting/reports/income-statement',
        icon: 'income-statement',
      },
      {
        id: 'ai-audit',
        label: 'Accounting Audit',
        href: '/accounting/ai-audit',
        icon: 'accounting-audit',
      },
      {
        id: 'audit-readiness',
        label: 'Audit Readiness',
        href: '/accounting/audit-readiness',
        icon: 'audit-readiness',
      },
      {
        id: 'tax-center',
        label: 'Tax Center',
        href: '/accounting/tax',
        icon: 'tax-center',
      },
      {
        id: 'sales-tax',
        label: 'Sales Tax',
        href: '/accounting/tax/sales-tax',
        icon: 'sales-tax-calculator',
      },
      {
        id: 'tax-categories',
        label: 'Tax Categories',
        href: '/accounting/tax/categories',
        icon: 'tax-categories',
      },
      {
        id: 'accrual-adjustments',
        label: 'Accrual Adjustments',
        href: '/accounting/reports/accrual-adjustments',
        icon: 'accrual-adjustments',
      },
    ],
  },
];

function matchesPrefix(pathname: string, prefix: string): boolean {
  return pathname === prefix || pathname.startsWith(`${prefix}/`);
}

/**
 * Resolves any /accounting/* pathname to its active Accounting Workspace section
 * using longest-prefix matching so overlapping paths (e.g. /accounting/tax/payroll-remittances
 * vs /accounting/tax) always resolve deterministically.
 */
export function resolveAccountingSection(
  pathname: string | null | undefined,
): AccountingWorkspaceSection {
  if (!pathname || pathname === '/accounting') {
    return ACCOUNTING_WORKSPACE_SECTIONS[0];
  }

  let bestSection: AccountingWorkspaceSection = ACCOUNTING_WORKSPACE_SECTIONS[0];
  let bestLength = 0;

  for (const section of ACCOUNTING_WORKSPACE_SECTIONS) {
    for (const prefix of section.matchPrefixes) {
      if (matchesPrefix(pathname, prefix) && prefix.length > bestLength) {
        bestLength = prefix.length;
        bestSection = section;
      }
    }
  }

  return bestSection;
}

/**
 * Resolves the active sub-view tab inside a given section using longest-prefix match.
 */
export function resolveActiveSubViewId(
  section: AccountingWorkspaceSection,
  pathname: string | null | undefined,
): string | null {
  if (!pathname || section.subViews.length === 0) return null;

  // Exact match first (prevents /accounting/tax from matching when on /accounting/tax/sales-tax)
  const exact = section.subViews.find((sv) => sv.href === pathname);
  if (exact) return exact.id;

  let bestId: string | null = null;
  let bestLength = 0;

  for (const sv of section.subViews) {
    const prefixes = sv.matchPrefixes ?? [sv.href];
    for (const prefix of prefixes) {
      if (matchesPrefix(pathname, prefix) && prefix.length > bestLength) {
        bestLength = prefix.length;
        bestId = sv.id;
      }
    }
  }

  return bestId;
}

export interface AccountingQuickCreateItem {
  id: string;
  label: string;
  href: string;
  icon: OgeemoIconName;
  group: 'money-in' | 'money-out' | 'operations';
}

export const ACCOUNTING_QUICK_CREATE_ITEMS: readonly AccountingQuickCreateItem[] = [
  {
    id: 'create-invoice',
    label: 'Create Invoice',
    href: '/accounting/invoices/create',
    icon: 'create-invoice',
    group: 'money-in',
  },
  {
    id: 'create-quote',
    label: 'Create Quote',
    href: '/accounting/quotes/create',
    icon: 'create-quote',
    group: 'money-in',
  },
  {
    id: 'record-income',
    label: 'Record Income',
    href: '/accounting/ledgers?tab=income',
    icon: 'manage-income',
    group: 'money-in',
  },
  {
    id: 'scan-receipt',
    label: 'Scan or Upload Receipt',
    href: '/accounting/receipt-processor',
    icon: 'receipt-intake',
    group: 'money-out',
  },
  {
    id: 'record-expense',
    label: 'Record Expense',
    href: '/accounting/ledgers?tab=expenses',
    icon: 'manage-expenses',
    group: 'money-out',
  },
  {
    id: 'run-payroll',
    label: 'Run Payroll',
    href: '/accounting/payroll/run',
    icon: 'run-payroll',
    group: 'operations',
  },
  {
    id: 'run-audit',
    label: 'Run Accounting Audit',
    href: '/accounting/ai-audit',
    icon: 'accounting-audit',
    group: 'operations',
  },
];
