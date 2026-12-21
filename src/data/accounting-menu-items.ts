import { OGEEMO_ICONS } from '@/components/icons/ogeemo-icons';
import type { MenuItem } from '@/lib/menu-items';

export const accountingMenuItems: MenuItem[] = [
    { href: "/accounting", icon: OGEEMO_ICONS['accounting-hub'], label: "Accounting Hub" },
    { href: "/accounting/invoices/create", icon: OGEEMO_ICONS['create-invoice'], label: "Create Invoice" },
    { href: "/accounting/quotes/create", icon: OGEEMO_ICONS['create-quote'], label: "Create Quote" },
    { href: "/accounting/quotes", icon: OGEEMO_ICONS['quote-manager'], label: "Quote Manager" },
    { href: "/accounting/work-orders", icon: OGEEMO_ICONS['work-orders'], label: "Work Orders" },
    { href: "/accounting/accounts-receivable", icon: OGEEMO_ICONS['accounts-receivable'], label: "Accounts Receivable" },
    { href: "/accounting/service-items", icon: OGEEMO_ICONS['products-and-services'], label: "Products & Services" },
    { href: "/accounting/ledgers?tab=income", icon: OGEEMO_ICONS['manage-income'], label: "Manage Income" },
    { href: "/accounting/ledgers?tab=expenses", icon: OGEEMO_ICONS['manage-expenses'], label: "Manage Expenses" },
    { href: "/accounting/receipt-processor", icon: OGEEMO_ICONS['receipt-intake'], label: "Receipt Intake" },
    { href: "/accounting/receipt-archive", icon: OGEEMO_ICONS['receipt-archive'], label: "Receipt Archive" },
    { href: "/accounting/ledgers", icon: OGEEMO_ICONS['my-ledger'], label: "BKS Ledger" },
    { href: "/accounting/petty-cash", icon: OGEEMO_ICONS['petty-cash'], label: "Petty Cash" },
    { href: "/accounting/accrual-accounting", icon: OGEEMO_ICONS['accrual-accounting'], label: "Accrual Accounting" },
    { href: "/accounting/tax/sales-tax", icon: OGEEMO_ICONS['sales-tax-calculator'], label: "Sales Tax Calculator" },
    { href: "/accounting/accounts-payable", icon: OGEEMO_ICONS['accounts-payable'], label: "Accounts Payable" },
    { href: "/accounting/loan-manager", icon: OGEEMO_ICONS['loan-manager'], label: "Loan Manager" },
    { href: "/accounting/bank-statements", icon: OGEEMO_ICONS['bank-and-credit-card-accounts'], label: "Bank & Credit Card Accounts" },
    { href: "/accounting/asset-management", icon: OGEEMO_ICONS['capital-assets'], label: "Capital Assets" },
    { href: "/accounting/payroll/run", icon: OGEEMO_ICONS['run-payroll'], label: "Run Payroll" },
    { href: "/accounting/payroll/settings", icon: OGEEMO_ICONS['payroll-settings'], label: "Payroll Settings" },
    { href: "/accounting/payroll/history", icon: OGEEMO_ICONS['payroll-history'], label: "Payroll History" },
    { href: "/accounting/tax", icon: OGEEMO_ICONS['tax-center'], label: "Tax Center" },
    { href: "/accounting/ai-audit", icon: OGEEMO_ICONS['accounting-audit'], label: "Accounting Audit" },
    { href: "/accounting/audit-readiness", icon: OGEEMO_ICONS['audit-readiness'], label: "Audit Readiness" },
    { href: "/accounting/tax/categories", icon: OGEEMO_ICONS['tax-categories'], label: "Tax Categories" },
    { href: "/accounting/financial-snapshot", icon: OGEEMO_ICONS['financial-snapshot'], label: "Financial Snapshot" },
    { href: "/accounting/reports/income-statement", icon: OGEEMO_ICONS['income-statement'], label: "Income Statement" },
    { href: "/accounting/reports/accrual-adjustments", icon: OGEEMO_ICONS['accrual-adjustments'], label: "Accrual Adjustments" },
];

export default accountingMenuItems;