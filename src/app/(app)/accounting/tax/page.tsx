
'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { ArrowRight } from 'lucide-react';
import { OGEEMO_ICONS, OgeemoIcon } from '@/components/icons/ogeemo-icons';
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

const FeatureCard: React.FC<FeatureCardProps> = ({ icon: Icon, title, description, href, cta, disabled, onClick }) => (
  <Card className="flex flex-col">
    <CardHeader>
      <div className="flex items-start gap-4">
        <div className="p-2 bg-white border border-primary/15 rounded-xl shadow-sm shrink-0">
          <Icon className="h-9 w-9" />
        </div>
        <div>
          <CardTitle>{title}</CardTitle>
          <CardDescription className="mt-1">{description}</CardDescription>
        </div>
      </div>
    </CardHeader>
    <CardContent className="flex-1" />
    <CardFooter>
      <Button asChild={!onClick} className="w-full" disabled={disabled} onClick={onClick}>
        {onClick ? (
          <>
            {cta}
            <ArrowRight className="ml-2 h-4 w-4" />
          </>
        ) : (
          <Link href={href}>
            {cta}
            <ArrowRight className="ml-2 h-4 w-4" />
          </Link>
        )}
      </Button>
    </CardFooter>
  </Card>
);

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
      <header className="text-center mb-6">
        <div className="flex justify-center items-center gap-4 mb-2">
            <OgeemoIcon name="tax-center" className="h-12 w-12" />
            <h1 className="text-4xl font-bold font-headline text-primary">
            Tax Center
            </h1>
        </div>
        <p className="text-muted-foreground max-w-2xl mx-auto">
          Your hub for generating tax forms and reviewing remittance information.
        </p>
      </header>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 max-w-6xl mx-auto">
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
