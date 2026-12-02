'use client';

import Link from 'next/link';
import {
  ArrowLeft,
  Calendar,
  BarChart3,
  ClipboardList,
  ChevronRight,
  MapPin,
  Smartphone,
  Users,
  type LucideIcon,
} from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  FIELD_OPERATIONS_CARDS,
  type FieldOperationsCardDefinition,
} from '@/lib/field-operations-options';

const ICON_MAP: Record<FieldOperationsCardDefinition['iconName'], LucideIcon> = {
  ClipboardList,
  Smartphone,
  MapPin,
  Calendar,
  BarChart3,
  Users,
};

export function FieldOperationsHub() {
  return (
    <div className="mx-auto w-full max-w-6xl space-y-6 p-4 sm:p-8 text-black">
      <Button asChild variant="ghost" size="sm" className="-ml-2 text-muted-foreground">
        <Link href="/event-manager">
          <ArrowLeft className="mr-2 h-4 w-4" />
          Activity Manager
        </Link>
      </Button>

      <Card className="shadow-md border-black/10">
        <CardHeader className="border-b bg-muted/20">
          <div className="flex items-center gap-4">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-primary/10 text-primary">
              <MapPin className="h-7 w-7" />
            </div>
            <div>
              <CardTitle className="text-3xl font-headline text-primary">Field Operations Hub</CardTitle>
              <CardDescription className="mt-1 text-base">
                Coordinate jobs, locations, employees, schedules, field time, and work activity.
              </CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-6">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {FIELD_OPERATIONS_CARDS.map((item) => {
              const Icon = ICON_MAP[item.iconName];
              return (
                <Link
                  key={item.id}
                  href={item.href}
                  className="group flex items-center gap-4 rounded-2xl border bg-card p-5 shadow-sm transition-all hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-md"
                >
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary transition-colors group-hover:bg-primary group-hover:text-primary-foreground">
                    <Icon className="h-6 w-6" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <h3 className="text-base font-bold text-foreground group-hover:text-primary">{item.title}</h3>
                    <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{item.description}</p>
                  </div>
                  <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-primary" />
                </Link>
              );
            })}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
