import React from 'react';
import { cn } from '@/lib/utils';

/**
 * Central Ogeemo custom icon registry.
 * Maps canonical Ogeemo icon keys to their 512x512 brushed-silver & emerald PNG assets
 * located in /public/assets/aistudio/.
 */
export const OGEEMO_ICON_PATHS = {
  'accounting-audit': '/assets/aistudio/accounting-audit_10fc5e03.png',
  'accounting-hub': '/assets/aistudio/accounting-hub_247c82a5.png',
  'accounts-payable': '/assets/aistudio/accounts-payable_ac8b1112.png',
  'accounts-receivable': '/assets/aistudio/accounts-receivable_ee3828e3.png',
  'accrual-accounting': '/assets/aistudio/accrual-accounting_ccf7f358.png',
  'accrual-adjustments': '/assets/aistudio/accrual-adjustments_c69c5765.png',
  'activity-manager': '/assets/aistudio/activity-manager_5521153e.png',
  'activity-manager-mono': '/assets/aistudio/activity-manager-mono_v5.png',
  'advanced-search': '/assets/aistudio/advanced-search_012c9157.png',
  'audit-readiness': '/assets/aistudio/audit-readiness_9ae176b1.png',
  'backups': '/assets/aistudio/backups_e3e23c3e.png',
  'bank-and-credit-card-accounts': '/assets/aistudio/bank-and-credit-card-accounts_6e176758.png',
  'calendar': '/assets/aistudio/calendar_8fbd8eb0.png',
  'calendar-guide': '/assets/aistudio/calendar-guide_63d7b091.png',
  'calendar-settings': '/assets/aistudio/calendar-settings_ccf00209.png',
  'capital-assets': '/assets/aistudio/capital-assets_271f9535.png',
  'client-statement': '/assets/aistudio/client-statement_5e9bda2c.png',
  'client-time-log-report': '/assets/aistudio/client-time-log-report_30d285a7.png',
  'co-pilot': '/assets/aistudio/co-pilot-refined_v5.png',
  'contacts-clients': '/assets/aistudio/contacts-clients_v5.png',
  'contacts-hub': '/assets/aistudio/contacts-hub_d4188f02.png',
  'contacts-miscellaneous': '/assets/aistudio/contacts-miscellaneous_v5.png',
  'contacts-prospects': '/assets/aistudio/contacts-prospects_v5.png',
  'contacts-suppliers': '/assets/aistudio/contacts-suppliers_v5.png',
  'create-invoice': '/assets/aistudio/create-invoice_14181f94.png',
  'create-quote': '/assets/aistudio/create-quote_ac24806b.png',
  'create-reminder': '/assets/aistudio/create-reminder_3f3da0ab.png',
  'crm-hub': '/assets/aistudio/crm-hub_a4bd7e16.png',
  'document-manager': '/assets/aistudio/document-manager_67d59f0a.png',
  'employee-time-log-report': '/assets/aistudio/employee-time-log-report_929e083c.png',
  'employees': '/assets/aistudio/employees_a7965616.png',
  'field-app': '/assets/aistudio/field-app_d5f5353e.png',
  'financial-snapshot': '/assets/aistudio/financial-snapshot_191bfa47.png',
  'google-apps': '/assets/aistudio/google-apps_ad923150.png',
  'hr-hub': '/assets/aistudio/hr-hub_a53d47d4.png',
  'hytexercise': '/assets/aistudio/hytexercise_1b8e33c7.png',
  'idea-board': '/assets/aistudio/idea-board_5986bc58.png',
  'image-generator': '/assets/aistudio/image-generator_87e37678.png',
  'image-manager': '/assets/aistudio/image-manager_3c65d4f3.png',
  'income-statement': '/assets/aistudio/income-statement_f07974a3.png',
  'info': '/assets/aistudio/info_v5_refined.png',
  'inquiries': '/assets/aistudio/inquiries_825222a3.png',
  'inventory': '/assets/aistudio/inventory_79a37c4e.png',
  'knowledge-base': '/assets/aistudio/knowledge-base_237cd696.png',
  'learn-ogeemo': '/assets/aistudio/learn-ogeemo_0dde2ae9.png',
  'loan-manager': '/assets/aistudio/loan-manager_ce06f275.png',
  'manage-expenses': '/assets/aistudio/manage-expenses_dd998371.png',
  'manage-income': '/assets/aistudio/manage-income_f28931b3.png',
  'manage-my-menu': '/assets/aistudio/manage-my-menu_fe9c158c.png',
  'marketing': '/assets/aistudio/marketing_74611895.png',
  'meetings': '/assets/aistudio/meetings_8ce072d4.png',
  'my-ledger': '/assets/aistudio/my-ledger_1af358b3.png',
  'my-menu': '/assets/aistudio/my-menu_20b873d5.png',
  'ogeemo-community': '/assets/aistudio/ogeemo-community_c69ec41e.png',
  'ogeemo-favicon': '/assets/aistudio/ogeemo-favicon_v5.png',
  'ogeemo-method': '/assets/aistudio/ogeemo-method_78fa5e69.png',
  'ogeemo-web': '/assets/aistudio/ogeemo-web_8461930d.png',
  'payroll-history': '/assets/aistudio/payroll-history_cb836c98.png',
  'payroll-settings': '/assets/aistudio/payroll-settings_c3bae229.png',
  'petty-cash': '/assets/aistudio/petty-cash_d41984c5.png',
  'planning-rituals': '/assets/aistudio/planning-rituals_e995794a.png',
  'products-and-services': '/assets/aistudio/products-and-services_1ffc04f5.png',
  'project-status': '/assets/aistudio/project-status_af47c9c7.png',
  'projects': '/assets/aistudio/projects_c571f580.png',
  'quote-manager': '/assets/aistudio/quote-manager_bd9d6d42.png',
  'receipt-archive': '/assets/aistudio/receipt-archive_d41f92d7.png',
  'receipt-intake': '/assets/aistudio/receipt-intake_1d9c1dc9.png',
  'reports-hub': '/assets/aistudio/reports-hub_9ced1cd1.png',
  'run-payroll': '/assets/aistudio/run-payroll_cff34679.png',
  'sales-tax-calculator': '/assets/aistudio/sales-tax-calculator_2fc5e693.png',
  'settings': '/assets/aistudio/settings_74449c6d.png',
  'tax-categories': '/assets/aistudio/tax-categories_66c15053.png',
  'tax-center': '/assets/aistudio/tax-center_da4b3d99.png',
  'time-off-leave': '/assets/aistudio/time-off-leave_d808f370.png',
  'to-do-list': '/assets/aistudio/to-do-list_63e26f75.png',
  'user-manager': '/assets/aistudio/user-manager_1db752b6.png',
  'user-notes': '/assets/aistudio/user-notes_b6581416.png',
  'utility-all': '/assets/aistudio/utility-all_v5.png',
  'utility-groups': '/assets/aistudio/utility-groups_v5.png',
  'utility-my-menu': '/assets/aistudio/utility-my-menu_v5.png',
  'utility-pin': '/assets/aistudio/utility-pin_v5.png',
  'utility-save': '/assets/aistudio/utility-save_v5.png',
  'utility-search': '/assets/aistudio/utility-search_v5.png',
  'work-activity-summary': '/assets/aistudio/work-activity-summary_afde5e18.png',
  'work-orders': '/assets/aistudio/work-orders_a011ad63.png',
  'workflows': '/assets/aistudio/workflows_2472a3a2.png',
  'your-day': '/assets/aistudio/your-day_59edb71e.png',
} as const;

export type OgeemoIconName = keyof typeof OGEEMO_ICON_PATHS;

export interface OgeemoIconComponentProps {
  className?: string;
  alt?: string;
  /** Accepted for compatibility with LucideIcon callers; ignored on raster PNGs. */
  strokeWidth?: number | string;
  'aria-hidden'?: boolean | 'true' | 'false';
}

export type OgeemoMenuIcon = React.ComponentType<OgeemoIconComponentProps>;

export interface OgeemoIconProps extends OgeemoIconComponentProps {
  name: OgeemoIconName;
  /** Render inside a crisp rounded white surface so white-backed PNGs look clean on dark/colored backgrounds. */
  framed?: boolean;
}

const UNFRAMED_OGEEMO_ICONS = new Set<OgeemoIconName>([
  'co-pilot',
  'contacts-clients',
  'contacts-miscellaneous',
  'contacts-prospects',
  'contacts-suppliers',
  'info',
  'utility-all',
  'utility-groups',
  'utility-my-menu',
  'utility-pin',
  'utility-save',
  'utility-search',
  'planning-rituals',
  'create-reminder',
  'calendar-guide',
  'ogeemo-method',
  'calendar-settings',
]);

export function OgeemoIcon({
  name,
  className,
  alt = '',
  framed,
  'aria-hidden': ariaHidden,
}: OgeemoIconProps) {
  const src = OGEEMO_ICON_PATHS[name];
  const isDecorative = alt === '' && ariaHidden === undefined;
  const shouldFrame = framed ?? !UNFRAMED_OGEEMO_ICONS.has(name);

  return (
    <img
      src={src}
      alt={alt}
      aria-hidden={ariaHidden ?? (isDecorative ? true : undefined)}
      decoding="async"
      draggable={false}
      className={cn(
        'inline-block shrink-0 select-none object-contain',
        shouldFrame && 'rounded-[5px] bg-white p-[1px]',
        className,
      )}
    />
  );
}

export function createOgeemoIcon(name: OgeemoIconName): OgeemoMenuIcon {
  const IconComponent: OgeemoMenuIcon = ({ className, alt = '', 'aria-hidden': ariaHidden }) => (
    <OgeemoIcon name={name} className={className} alt={alt} aria-hidden={ariaHidden} />
  );
  IconComponent.displayName = `ogeemo:${name}`;
  return IconComponent;
}

export const OGEEMO_ICONS: Record<OgeemoIconName, OgeemoMenuIcon> = (
  Object.keys(OGEEMO_ICON_PATHS) as OgeemoIconName[]
).reduce(
  (acc, key) => {
    acc[key] = createOgeemoIcon(key);
    return acc;
  },
  {} as Record<OgeemoIconName, OgeemoMenuIcon>,
);

/** Drop-in replacement for Lucide's Info icon using the custom Ogeemo info PNG. */
export const OgeemoInfoIcon: OgeemoMenuIcon = OGEEMO_ICONS['info'];

export const OGEEMO_ICON_BY_HREF: Record<string, OgeemoIconName> = {
  '/': 'ogeemo-web',
  '/welcome': 'your-day',
  '/action-manager': 'my-menu',
  '/action-manager/manage': 'manage-my-menu',
  '/action-chips-info': 'my-menu',
  '/knowledge-base': 'knowledge-base',
  '/learn': 'learn-ogeemo',
  '/learn/guides/activity-manager': 'activity-manager',
  '/learn/guides/gtd': 'ogeemo-method',
  '/learn/guides/calendar': 'calendar-guide',
  '/learn/guides/meetings': 'meetings',
  '/learn/guides/projects': 'projects',
  '/learn/guides/document-manager': 'document-manager',
  '/learn/guides/customize-shortcuts': 'manage-my-menu',
  '/learn/guides/rituals': 'planning-rituals',
  '/learn/guides/bookkeeping': 'accounting-hub',
  '/learn/guides/invoices': 'create-invoice',
  '/learn/guides/quotes': 'quote-manager',
  '/learn/guides/receipt-intake': 'receipt-intake',
  '/learn/guides/accounting-navigation': 'accounting-hub',
  '/learn/guides/inventory': 'inventory',
  '/learn/guides/user-manager': 'user-manager',
  '/learn/guides/user-list': 'user-manager',
  '/learn/guides/tenant-manager': 'settings',
  '/philosophy/record-keeping': 'audit-readiness',
  '/help': 'learn-ogeemo',
  '/make-it-your-own': 'settings',
  '/event-manager': 'activity-manager',
  '/co-pilot': 'co-pilot',
  '/workflows': 'workflows',
  '/hr-manager': 'hr-hub',
  '/hr-manager/manage-navigation': 'manage-my-menu',
  '/hr-manager/time-off': 'time-off-leave',
  '/workers': 'employees',
  '/field-app': 'field-app',
  '/field-operations': 'field-app',
  '/field-operations/dispatch': 'work-orders',
  '/crm': 'crm-hub',
  '/crm/plan': 'crm-hub',
  '/crm/action-plan': 'crm-hub',
  '/crm/leads/create': 'crm-hub',
  '/inventory-manager': 'inventory',
  '/inventory-manager/track': 'inventory',
  '/inventory-manager/pos': 'inventory',
  '/marketing-manager': 'marketing',
  '/google': 'google-apps',
  '/hytexercise': 'hytexercise',
  '/tools/image-generator': 'image-generator',
  '/settings': 'settings',
  '/settings/site-images': 'image-manager',
  '/settings/rituals': 'planning-rituals',
  '/image-manager': 'image-manager',
  '/backup': 'backups',
  '/user-manager': 'user-manager',
  '/user-list': 'user-manager',
  '/inquiries': 'inquiries',
  '/contacts': 'contacts-hub',
  '/projects': 'projects',
  '/projects/all': 'projects',
  '/project-status': 'project-status',
  '/to-do': 'to-do-list',
  '/calendar': 'calendar',
  '/calendar/reminders': 'create-reminder',
  '/document-manager': 'document-manager',
  '/user-notes': 'user-notes',
  '/meetings': 'meetings',
  '/idea-board': 'idea-board',
  '/reports': 'reports-hub',
  '/reports/work-activity': 'work-activity-summary',
  '/reports/client-statement': 'client-statement',
  '/reports/time-log': 'employee-time-log-report',
  '/reports/client-time-log': 'client-time-log-report',
  '/reports/search': 'advanced-search',
  '/reports/bank-reconciliation': 'bank-and-credit-card-accounts',
  '/feedback': 'ogeemo-community',
  '/community': 'ogeemo-community',
  '/accounting': 'accounting-hub',
  '/accounting/manage-navigation': 'manage-my-menu',
  '/accounting/bks': 'accounting-hub',
  '/accounting/cash-accounting': 'petty-cash',
  '/accounting/invoices/create': 'create-invoice',
  '/accounting/invoicing-report': 'accounts-receivable',
  '/accounting/quotes/create': 'create-quote',
  '/accounting/quotes': 'quote-manager',
  '/accounting/work-orders': 'work-orders',
  '/accounting/accounts-receivable': 'accounts-receivable',
  '/accounting/service-items': 'products-and-services',
  '/accounting/ledgers?tab=income': 'manage-income',
  '/accounting/ledgers?tab=expenses': 'manage-expenses',
  '/accounting/receipt-processor': 'receipt-intake',
  '/accounting/receipt-archive': 'receipt-archive',
  '/accounting/ledgers': 'my-ledger',
  '/accounting/petty-cash': 'petty-cash',
  '/accounting/accrual-accounting': 'accrual-accounting',
  '/accounting/tax/sales-tax': 'sales-tax-calculator',
  '/accounting/tax/payroll-remittances': 'tax-center',
  '/accounting/accounts-payable': 'accounts-payable',
  '/accounting/loan-manager': 'loan-manager',
  '/accounting/bank-statements': 'bank-and-credit-card-accounts',
  '/accounting/asset-management': 'capital-assets',
  '/accounting/payroll/run': 'run-payroll',
  '/accounting/payroll/manage-workers': 'employees',
  '/accounting/payroll/settings': 'payroll-settings',
  '/accounting/payroll/history': 'payroll-history',
  '/accounting/tax': 'tax-center',
  '/accounting/ai-audit': 'accounting-audit',
  '/accounting/audit-readiness': 'audit-readiness',
  '/accounting/tax/categories': 'tax-categories',
  '/accounting/financial-snapshot': 'financial-snapshot',
  '/accounting/reports/income-statement': 'income-statement',
  '/accounting/reports/accrual-adjustments': 'accrual-adjustments',
  '/accounting/reports/bank-reconciliation': 'bank-and-credit-card-accounts',
};

export function isOgeemoIconName(value: string): value is OgeemoIconName {
  return Object.prototype.hasOwnProperty.call(OGEEMO_ICON_PATHS, value);
}

export function getOgeemoIconNameForHref(href: string | { pathname?: string; query?: Record<string, string> } | undefined): OgeemoIconName | null {
  if (!href) return null;
  const raw = typeof href === 'string'
    ? href
    : href.pathname
      ? href.query && Object.keys(href.query).length > 0
        ? `${href.pathname}?${new URLSearchParams(href.query).toString()}`
        : href.pathname
      : '';
  if (!raw) return null;
  if (OGEEMO_ICON_BY_HREF[raw]) return OGEEMO_ICON_BY_HREF[raw];
  const basePath = raw.split('?')[0].split('#')[0];
  return OGEEMO_ICON_BY_HREF[basePath] ?? null;
}

export function resolveOgeemoIcon(nameOrKey?: string | null): OgeemoMenuIcon | null {
  if (!nameOrKey) return null;
  const normalized = nameOrKey.startsWith('ogeemo:') ? nameOrKey.slice('ogeemo:'.length) : nameOrKey;
  if (isOgeemoIconName(normalized)) {
    return OGEEMO_ICONS[normalized];
  }
  return null;
}

export type OgeemoIconFamily =
  | 'Workspace & Navigation'
  | 'Work & Project Management'
  | 'Relationships & People'
  | 'Sales & Accounting'
  | 'Payroll & Tax'
  | 'Reports & Analysis'
  | 'Resources & Administration'
  | 'Precision Utility'
  | 'Brand & Utility';

export interface OgeemoIconCatalogEntry {
  key: OgeemoIconName;
  label: string;
  family: OgeemoIconFamily;
  revisedInV5?: boolean;
  note?: string;
}

/**
 * Master catalog of the OGEEMO Precision Icon Collection (Version 5)
 * organized into the 7 official design families plus signature/utility marks.
 */
export const OGEEMO_PRECISION_ICON_CATALOG: readonly OgeemoIconCatalogEntry[] = [
  // 1. Workspace & Navigation (7)
  { key: 'my-menu', label: 'My Menu', family: 'Workspace & Navigation' },
  { key: 'your-day', label: 'Your Day', family: 'Workspace & Navigation' },
  { key: 'manage-my-menu', label: 'Manage My Menu', family: 'Workspace & Navigation' },
  { key: 'activity-manager', label: 'Activity Manager', family: 'Workspace & Navigation', note: 'Vector Orbit (colour)' },
  { key: 'workflows', label: 'Workflows', family: 'Workspace & Navigation' },
  { key: 'advanced-search', label: 'Advanced Search', family: 'Workspace & Navigation' },
  { key: 'calendar', label: 'Calendar', family: 'Workspace & Navigation' },

  // 2. Work & Project Management (9)
  { key: 'projects', label: 'Projects', family: 'Work & Project Management' },
  { key: 'project-status', label: 'Project Status', family: 'Work & Project Management' },
  { key: 'to-do-list', label: 'To-Do List', family: 'Work & Project Management' },
  { key: 'work-orders', label: 'Work Orders', family: 'Work & Project Management' },
  { key: 'user-notes', label: 'User Notes', family: 'Work & Project Management' },
  { key: 'meetings', label: 'Meetings', family: 'Work & Project Management' },
  { key: 'idea-board', label: 'Idea Board', family: 'Work & Project Management' },
  { key: 'field-app', label: 'Field App', family: 'Work & Project Management' },
  { key: 'inventory', label: 'Inventory', family: 'Work & Project Management', revisedInV5: true },

  // 3. Relationships & People (10)
  { key: 'contacts-hub', label: 'Contacts Hub', family: 'Relationships & People' },
  { key: 'contacts-clients', label: 'Clients', family: 'Relationships & People', revisedInV5: true, note: 'Contacts V2 addition' },
  { key: 'contacts-suppliers', label: 'Suppliers', family: 'Relationships & People', revisedInV5: true, note: 'Contacts V2 refined' },
  { key: 'contacts-prospects', label: 'Prospects', family: 'Relationships & People', revisedInV5: true, note: 'Contacts V2 addition' },
  { key: 'contacts-miscellaneous', label: 'Miscellaneous', family: 'Relationships & People', revisedInV5: true, note: 'Contacts V2 addition' },
  { key: 'crm-hub', label: 'CRM Hub', family: 'Relationships & People' },
  { key: 'hr-hub', label: 'HR Hub', family: 'Relationships & People' },
  { key: 'inquiries', label: 'Inquiries', family: 'Relationships & People' },
  { key: 'employees', label: 'Employees', family: 'Relationships & People', revisedInV5: true },
  { key: 'time-off-leave', label: 'Time Off / Leave', family: 'Relationships & People', revisedInV5: true },

  // 4. Sales & Accounting (18)
  { key: 'accounting-hub', label: 'Accounting Hub', family: 'Sales & Accounting', revisedInV5: true },
  { key: 'create-invoice', label: 'Create Invoice', family: 'Sales & Accounting' },
  { key: 'create-quote', label: 'Create Quote', family: 'Sales & Accounting' },
  { key: 'quote-manager', label: 'Quote Manager', family: 'Sales & Accounting' },
  { key: 'accounts-receivable', label: 'Accounts Receivable', family: 'Sales & Accounting' },
  { key: 'products-and-services', label: 'Products & Services', family: 'Sales & Accounting' },
  { key: 'manage-income', label: 'Manage Income', family: 'Sales & Accounting' },
  { key: 'manage-expenses', label: 'Manage Expenses', family: 'Sales & Accounting' },
  { key: 'receipt-intake', label: 'Receipt Intake', family: 'Sales & Accounting' },
  { key: 'receipt-archive', label: 'Receipt Archive', family: 'Sales & Accounting' },
  { key: 'my-ledger', label: 'My Ledger', family: 'Sales & Accounting' },
  { key: 'petty-cash', label: 'Petty Cash', family: 'Sales & Accounting' },
  { key: 'accrual-accounting', label: 'Accrual Accounting', family: 'Sales & Accounting' },
  { key: 'accounts-payable', label: 'Accounts Payable', family: 'Sales & Accounting' },
  { key: 'loan-manager', label: 'Loan Manager', family: 'Sales & Accounting' },
  { key: 'bank-and-credit-card-accounts', label: 'Bank & Credit Card Accounts', family: 'Sales & Accounting' },
  { key: 'capital-assets', label: 'Capital Assets', family: 'Sales & Accounting' },
  { key: 'accrual-adjustments', label: 'Accrual Adjustments', family: 'Sales & Accounting' },

  // 5. Payroll & Tax (8)
  { key: 'run-payroll', label: 'Run Payroll', family: 'Payroll & Tax' },
  { key: 'payroll-settings', label: 'Payroll Settings', family: 'Payroll & Tax' },
  { key: 'payroll-history', label: 'Payroll History', family: 'Payroll & Tax' },
  { key: 'tax-center', label: 'Tax Center', family: 'Payroll & Tax' },
  { key: 'tax-categories', label: 'Tax Categories', family: 'Payroll & Tax' },
  { key: 'sales-tax-calculator', label: 'Sales Tax Calculator', family: 'Payroll & Tax' },
  { key: 'accounting-audit', label: 'Accounting Audit', family: 'Payroll & Tax', revisedInV5: true },
  { key: 'audit-readiness', label: 'Audit Readiness', family: 'Payroll & Tax' },

  // 6. Reports & Analysis (7)
  { key: 'reports-hub', label: 'Reports Hub', family: 'Reports & Analysis' },
  { key: 'work-activity-summary', label: 'Work Activity Summary', family: 'Reports & Analysis' },
  { key: 'client-statement', label: 'Client Statement', family: 'Reports & Analysis' },
  { key: 'employee-time-log-report', label: 'Employee Time Log Report', family: 'Reports & Analysis' },
  { key: 'client-time-log-report', label: 'Client Time Log Report', family: 'Reports & Analysis' },
  { key: 'financial-snapshot', label: 'Financial Snapshot', family: 'Reports & Analysis' },
  { key: 'income-statement', label: 'Income Statement', family: 'Reports & Analysis' },

  // 7. Resources & Administration (13)
  { key: 'knowledge-base', label: 'Knowledge Base', family: 'Resources & Administration' },
  { key: 'learn-ogeemo', label: 'Learn OGEEMO', family: 'Resources & Administration' },
  { key: 'ogeemo-web', label: 'OGEEMO Web', family: 'Resources & Administration' },
  { key: 'marketing', label: 'Marketing', family: 'Resources & Administration' },
  { key: 'google-apps', label: 'Google Apps', family: 'Resources & Administration' },
  { key: 'hytexercise', label: 'Hytexercise', family: 'Resources & Administration' },
  { key: 'image-generator', label: 'Image Generator', family: 'Resources & Administration' },
  { key: 'settings', label: 'Settings', family: 'Resources & Administration' },
  { key: 'image-manager', label: 'Image Manager', family: 'Resources & Administration' },
  { key: 'backups', label: 'Backups', family: 'Resources & Administration' },
  { key: 'user-manager', label: 'User Manager', family: 'Resources & Administration' },
  { key: 'document-manager', label: 'Document Manager', family: 'Resources & Administration' },
  { key: 'ogeemo-community', label: 'OGEEMO Community', family: 'Resources & Administration' },

  // Precision Utility Family — Refined (8)
  { key: 'info', label: 'Information', family: 'Precision Utility', revisedInV5: true, note: 'Approved reference' },
  { key: 'co-pilot', label: 'Co-pilot', family: 'Precision Utility', revisedInV5: true, note: 'Refined aircraft' },
  { key: 'utility-all', label: 'All', family: 'Precision Utility', revisedInV5: true, note: 'Full application list' },
  { key: 'utility-groups', label: 'Groups', family: 'Precision Utility', revisedInV5: true, note: 'Grouped applications' },
  { key: 'utility-my-menu', label: 'My Menu (Utility)', family: 'Precision Utility', revisedInV5: true, note: 'Personal shortcuts' },
  { key: 'utility-save', label: 'Save', family: 'Precision Utility', revisedInV5: true, note: 'Save menu settings' },
  { key: 'utility-pin', label: 'Pin', family: 'Precision Utility', revisedInV5: true, note: 'Pin menu' },
  { key: 'utility-search', label: 'Search', family: 'Precision Utility', revisedInV5: true, note: 'Find records or apps' },

  // Signature & Brand Marks (7)
  { key: 'ogeemo-favicon', label: 'Ogeemo Standard Icon', family: 'Brand & Utility', revisedInV5: true, note: 'Site favicon & app icon' },
  { key: 'activity-manager-mono', label: 'Activity Manager (Monochrome)', family: 'Brand & Utility', revisedInV5: true, note: 'Vector Orbit (monochrome)' },
  { key: 'calendar-guide', label: 'Calendar Guide', family: 'Brand & Utility' },
  { key: 'calendar-settings', label: 'Calendar Settings', family: 'Brand & Utility' },
  { key: 'create-reminder', label: 'Create Reminder', family: 'Brand & Utility' },
  { key: 'ogeemo-method', label: 'The Ogeemo Method', family: 'Brand & Utility' },
  { key: 'planning-rituals', label: 'Planning Rituals', family: 'Brand & Utility' },
] as const;

