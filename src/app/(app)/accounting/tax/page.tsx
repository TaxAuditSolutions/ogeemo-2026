
'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { OGEEMO_ICONS } from '@/components/icons/ogeemo-icons';
import { AccountingPageHeader } from '@/components/accounting/page-header';
import { useAuth } from '@/context/auth-context';
import { useToast } from '@/hooks/use-toast';
import { getTaxTypes, type TaxType } from '@/core/accounting-service';
import { ManageTaxTypesDialog } from '@/components/accounting/manage-tax-types-dialog';

interface FeatureCardProps {
  icon: React.ElementType;
  title: string;
  description: string;
  href: string;
  cta: string;
  disabled?: boolean;
  onClick?: () => void;
}

const FeatureCard: React.FC<FeatureCardProps> = ({ icon: Icon, title, description, href, cta, disabled, onClick }) => {
  const cardClasses =
    'group flex flex-col justify-between rounded-xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 text-left transition-all duration-150 hover:-translate-y-0.5 hover:border-[#0c6b53]/40 hover:shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40';

  const body = (
    <>
      <div className="flex items-start gap-3.5">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-1.5">
          <Icon className="h-8 w-8" />
        </div>
        <div className="min-w-0">
          <h2 className="text-base font-bold tracking-tight text-slate-900 dark:text-slate-100 group-hover:text-[#0c6b53] dark:group-hover:text-emerald-300 transition-colors">
            {title}
          </h2>
          <p className="mt-1 text-xs sm:text-sm leading-relaxed text-slate-600 dark:text-slate-400">
            {description}
          </p>
        </div>
      </div>
      <div className="mt-4 flex items-center justify-between border-t border-slate-100 dark:border-slate-800/80 pt-3 text-xs font-semibold text-[#0c6b53] dark:text-emerald-400">
        <span>{cta}</span>
        <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
      </div>
    </>
  );

  if (onClick) {
    return (
      <button type="button" disabled={disabled} onClick={onClick} className={cardClasses}>
        {body}
      </button>
    );
  }

  return (
    <Link href={href} className={cardClasses}>
      {body}
    </Link>
  );
};

export default function TaxCenterPage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [taxTypes, setTaxTypes] = useState<TaxType[]>([]);
  const [isTaxRatesOpen, setIsTaxRatesOpen] = useState(false);

  const handleOpenTaxRates = async () => {
    setIsTaxRatesOpen(true);
    if (!user) return;
    try {
      setTaxTypes(await getTaxTypes(user.uid));
    } catch (error: any) {
      toast({ variant: 'destructive', title: 'Failed to load tax rates', description: error.message });
    }
  };

  const features = [
    { 
      icon: OGEEMO_ICONS['income-statement'], 
      title: "Income Statement", 
      description: "Generate a statement of your business income and expenses for tax purposes.", 
      href: "/accounting/reports/income-statement", 
      cta: "Generate Statement",
      disabled: false,
    },
    {
      icon: OGEEMO_ICONS['tax-categories'],
      title: "Manage Tax Categories",
      description: "Customize the income and expense categories used to classify line items and align with tax forms.",
      href: "/accounting/tax/categories",
      cta: "Manage Categories",
      disabled: false,
    },
    {
      icon: OGEEMO_ICONS['tax-center'],
      title: "Manage Tax Rates",
      description: "Create and maintain the tax rates offered on invoice and quote line items.",
      href: "#",
      cta: "Manage Tax Rates",
      onClick: handleOpenTaxRates,
    },
    { 
      icon: OGEEMO_ICONS['capital-assets'], 
      title: "Capital Assets (CCA)", 
      description: "Manage capital assets and depreciation to calculate your Capital Cost Allowance.", 
      href: "/accounting/asset-management", 
      cta: "Manage Assets",
      disabled: false,
    },
    { 
      icon: OGEEMO_ICONS['sales-tax-calculator'], 
      title: "Sales Tax Calculator", 
      description: "Review sales tax collected and paid, and prepare your remittance information.", 
      href: "/accounting/tax/sales-tax", 
      cta: "Manage Sales Tax",
      disabled: false,
    },
    { 
      icon: OGEEMO_ICONS['payroll-history'], 
      title: "Payroll Remittances", 
      description: "View and manage your payroll tax and source deduction remittances.", 
      href: "/accounting/tax/payroll-remittances", 
      cta: "Manage Payroll Tax",
      disabled: false,
    },
  ];

  return (
    <div className="p-4 sm:p-6 space-y-6">
      <AccountingPageHeader pageTitle="Tax Center" />
      <header className="space-y-1">
        <h1 className="text-2xl font-bold font-headline tracking-tight text-slate-900 dark:text-slate-100">
          Tax Center
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Generate tax forms, configure tax rates and categories, and review sales tax and payroll remittances.
        </p>
      </header>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {features.map((feature) => (
          <FeatureCard key={feature.title} {...feature} />
        ))}
      </div>
      <ManageTaxTypesDialog
        isOpen={isTaxRatesOpen}
        onOpenChange={setIsTaxRatesOpen}
        taxTypes={taxTypes}
        onTaxTypesChange={setTaxTypes}
      />
    </div>
  );
}
