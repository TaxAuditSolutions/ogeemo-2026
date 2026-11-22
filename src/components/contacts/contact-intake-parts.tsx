'use client';

import * as React from 'react';

import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { cn } from '@/lib/utils';
import {
  CANADIAN_PROVINCES,
  CATEGORY_LABELS,
  type ContactCategory,
  type ContactIntakeForm,
} from '@/lib/contact-intake';

export function SectionBar({ icon, children }: { icon?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="flex items-center gap-2 rounded-md bg-muted/50 px-3 py-1.5 text-xs font-bold uppercase tracking-wide text-foreground">
      {icon}
      {children}
    </div>
  );
}

export function Field({
  id,
  label,
  required,
  optional,
  className,
  children,
}: {
  id: string;
  label: string;
  required?: boolean;
  optional?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={cn('space-y-1', className)}>
      <Label htmlFor={id} className="text-xs">
        {label}
        {required && <span className="text-destructive"> *</span>}
        {optional && <span className="font-normal text-muted-foreground"> (optional)</span>}
      </Label>
      {children}
    </div>
  );
}

export function CategoryChoice({
  idPrefix,
  categories,
  value,
  onChange,
}: {
  idPrefix: string;
  categories: readonly ContactCategory[];
  value: ContactCategory;
  onChange: (category: ContactCategory) => void;
}) {
  return (
    <div className="space-y-2">
      <Label className="text-xs">
        Contact Category <span className="text-destructive">*</span>
      </Label>
      <RadioGroup
        value={value}
        onValueChange={(next) => onChange(next as ContactCategory)}
        className="flex flex-wrap gap-x-5 gap-y-2"
      >
        {categories.map((category) => (
          <div key={category} className="flex items-center gap-2">
            <RadioGroupItem value={category} id={`${idPrefix}-${category}`} />
            <Label htmlFor={`${idPrefix}-${category}`} className="cursor-pointer text-sm font-normal">
              {CATEGORY_LABELS[category]}
            </Label>
          </div>
        ))}
      </RadioGroup>
    </div>
  );
}

type AddressForm = Pick<ContactIntakeForm, 'street' | 'city' | 'province' | 'postalCode'>;

export function AddressFields({
  idPrefix,
  values,
  onChange,
}: {
  idPrefix: string;
  values: AddressForm;
  onChange: (patch: Partial<AddressForm>) => void;
}) {
  return (
    <>
      <Field id={`${idPrefix}-street`} label="Address">
        <Input id={`${idPrefix}-street`} value={values.street} onChange={(e) => onChange({ street: e.target.value })} />
      </Field>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Field id={`${idPrefix}-city`} label="City">
          <Input id={`${idPrefix}-city`} value={values.city} onChange={(e) => onChange({ city: e.target.value })} />
        </Field>
        <Field id={`${idPrefix}-province`} label="Province">
          <Select value={values.province || undefined} onValueChange={(province) => onChange({ province })}>
            <SelectTrigger id={`${idPrefix}-province`}>
              <SelectValue placeholder="Select..." />
            </SelectTrigger>
            <SelectContent>
              {CANADIAN_PROVINCES.map((province) => (
                <SelectItem key={province} value={province}>
                  {province}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <Field id={`${idPrefix}-postal`} label="Postal Code">
          <Input id={`${idPrefix}-postal`} value={values.postalCode} onChange={(e) => onChange({ postalCode: e.target.value })} />
        </Field>
      </div>
    </>
  );
}
