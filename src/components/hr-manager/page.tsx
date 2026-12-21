'use client';

import React from 'react';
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
import { OgeemoIcon, type OgeemoIconName } from '@/components/icons/ogeemo-icons';

interface FeatureCardProps {
  icon: OgeemoIconName;
  title: string;
  description: string;
  href: string;
  cta: string;
}

const FeatureCard: React.FC<FeatureCardProps> = ({ icon, title, description, href, cta }) => (
  <Card className="flex flex-col">
    <CardHeader>
      <div className="flex items-start gap-4">
        <div className="p-1.5 bg-white border rounded-xl shadow-xs">
          <OgeemoIcon name={icon} className="h-10 w-10" framed={false} />
        </div>
        <div>
          <CardTitle>{title}</CardTitle>
          <CardDescription className="mt-1">{description}</CardDescription>
        </div>
      </div>
    </CardHeader>
    <CardContent className="flex-1" />
    <CardFooter>
      <Button asChild className="w-full">
        <Link href={href}>
          {cta}
          <ArrowRight className="ml-2 h-4 w-4" />
        </Link>
      </Button>
    </CardFooter>
  </Card>
);

export default function HrHubPage() {
  const features: FeatureCardProps[] = [
    {
      icon: 'employees',
      title: "Employee Directory & Records",
      description: "Manage employee profiles, contact info, and employment details.",
      href: "/workers",
      cta: "Manage Employees",
    },
    {
      icon: 'run-payroll',
      title: "Payroll Processing",
      description: "Process payroll, view history, and manage payroll settings.",
      href: "/accounting",
      cta: "Go to Payroll Hub",
    },
    {
      icon: 'employee-time-log-report',
      title: "Log Employee Time",
      description: "Enter hours worked by employees for payroll processing.",
      href: "/hr-manager/log-time",
      cta: "Log Time",
    },
    {
      icon: 'time-off-leave',
      title: "Time Off & Leave Management",
      description: "Manage employee vacation, sick leave, and other time off requests.",
      href: "/hr-manager/time-off",
      cta: "Manage Leave",
    },
    {
      icon: 'document-manager',
      title: "HR Documents",
      description: "Store and manage important HR documents like contracts and policies.",
      href: "/document-manager",
      cta: "Open Documents",
    },
  ];

  return (
    <div className="p-4 sm:p-6 space-y-6">
      <header className="text-center mb-6">
        <div className="flex justify-center items-center gap-4 mb-2">
            <OgeemoIcon name="hr-hub" className="h-12 w-12" />
            <h1 className="text-4xl font-bold font-headline text-primary">
            Human Resources Hub
            </h1>
        </div>
        <p className="text-muted-foreground max-w-2xl mx-auto">
          Your central command for managing your most valuable asset: your people.
        </p>
      </header>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 max-w-6xl mx-auto">
        {features.map((feature) => (
          <FeatureCard key={feature.title} {...feature} />
        ))}
      </div>
    </div>
  );
}
