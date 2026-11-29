'use client';

import { Building2, User } from 'lucide-react';

import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import {
  BUSINESS_CATEGORIES,
  INDIVIDUAL_CATEGORIES,
  isEmployeeForm,
  type ContactIntakeForm,
  type ContactPersonInput,
} from '@/lib/contact-intake';
import { AddressFields, CategoryChoice, Field, SectionBar } from '@/components/contacts/contact-intake-parts';
import { ContactPeopleFields } from '@/components/contacts/contact-people-fields';
import { EmployeeDetailsFields } from '@/components/contacts/employee-details-fields';

interface PanelProps {
  form: ContactIntakeForm;
  onChange: (patch: Partial<ContactIntakeForm>) => void;
}

function AdministrativeNotes({ form, onChange }: PanelProps) {
  return (
    <Field id="intake-notes" label="Administrative Notes" optional>
      <Textarea
        id="intake-notes"
        rows={4}
        className="resize-none"
        placeholder="Background info or specific permission rationale..."
        value={form.notes}
        onChange={(e) => onChange({ notes: e.target.value })}
      />
    </Field>
  );
}

interface BusinessPanelProps extends PanelProps {
  people: ContactPersonInput[];
  onPersonChange: (id: string, patch: Partial<ContactPersonInput>) => void;
  onAddPerson: () => void;
  onRemovePerson: (id: string) => void;
}

export function BusinessPanel({ form, onChange, people, onPersonChange, onAddPerson, onRemovePerson }: BusinessPanelProps) {
  return (
    <section className="space-y-4 rounded-lg border bg-primary/5 p-5">
      <div className="flex items-start gap-3">
        <Building2 className="mt-0.5 h-8 w-8 text-primary" />
        <div>
          <h2 className="text-lg font-bold text-primary">Business Contact</h2>
          <p className="text-sm text-muted-foreground">Add the business details and at least one contact person.</p>
        </div>
      </div>
      <CategoryChoice idPrefix="business-category" categories={BUSINESS_CATEGORIES} value={form.category} onChange={(category) => onChange({ category })} />
      <SectionBar>Business Information</SectionBar>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Field id="intake-legal-name" label="Legal Business Name" required>
          <Input id="intake-legal-name" value={form.legalName} onChange={(e) => onChange({ legalName: e.target.value })} />
        </Field>
        <Field id="intake-bn" label="Business Number (BN / Tax ID)">
          <Input id="intake-bn" placeholder="e.g., 123456789" value={form.businessNumber} onChange={(e) => onChange({ businessNumber: e.target.value })} />
        </Field>
      </div>
      <AddressFields idPrefix="business" values={form} onChange={onChange} />
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Field id="intake-phone" label="Phone">
          <Input id="intake-phone" value={form.phone} onChange={(e) => onChange({ phone: e.target.value })} />
        </Field>
        <Field id="intake-email" label="Email">
          <Input id="intake-email" type="email" value={form.email} onChange={(e) => onChange({ email: e.target.value })} />
        </Field>
        <Field id="intake-website" label="Website" optional>
          <Input id="intake-website" value={form.website} onChange={(e) => onChange({ website: e.target.value })} />
        </Field>
      </div>
      {form.category === 'client' && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Field id="intake-business-billing-rate" label="Billing Rate ($/hr)" optional>
            <Input
              id="intake-business-billing-rate"
              type="number"
              min={0}
              step="0.01"
              placeholder="e.g. 100.00"
              value={form.billingRate}
              onChange={(e) => onChange({ billingRate: e.target.value })}
            />
          </Field>
        </div>
      )}
      <SectionBar icon={<User className="h-3.5 w-3.5" />}>Primary Contact Person</SectionBar>
      <ContactPeopleFields people={people} onChange={onPersonChange} onAdd={onAddPerson} onRemove={onRemovePerson} />
      <AdministrativeNotes form={form} onChange={onChange} />
    </section>
  );
}

export function IndividualPanel({ form, onChange, isAdmin }: PanelProps & { isAdmin: boolean }) {
  const isEmployee = isEmployeeForm(form);
  return (
    <section className="space-y-4 rounded-lg border bg-primary/5 p-5">
      <div className="flex items-start gap-3">
        <User className="mt-0.5 h-8 w-8 text-primary" />
        <div>
          <h2 className="text-lg font-bold text-primary">Individual Contact</h2>
          <p className="text-sm text-muted-foreground">Add the person&apos;s details and contact information.</p>
        </div>
      </div>
      <CategoryChoice idPrefix="individual-category" categories={INDIVIDUAL_CATEGORIES} value={form.category} onChange={(category) => onChange({ category })} />
      <SectionBar>Personal Information</SectionBar>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Field id="intake-full-name" label="Full Name" required>
          <Input id="intake-full-name" value={form.individualName} onChange={(e) => onChange({ individualName: e.target.value })} />
        </Field>
        <Field id="intake-position" label="Position / Title" optional>
          <Input id="intake-position" value={form.position} onChange={(e) => onChange({ position: e.target.value })} />
        </Field>
      </div>
      <AddressFields idPrefix="individual" values={form} onChange={onChange} />
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Field id="intake-individual-phone" label={isEmployee ? 'Cell Phone' : 'Phone'}>
          <Input id="intake-individual-phone" value={form.phone} onChange={(e) => onChange({ phone: e.target.value })} />
        </Field>
        <Field id="intake-individual-email" label="Email">
          <Input id="intake-individual-email" type="email" value={form.email} onChange={(e) => onChange({ email: e.target.value })} />
        </Field>
      </div>
      {form.category === 'client' && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Field id="intake-individual-billing-rate" label="Billing Rate ($/hr)" optional>
            <Input
              id="intake-individual-billing-rate"
              type="number"
              min={0}
              step="0.01"
              placeholder="e.g. 100.00"
              value={form.billingRate}
              onChange={(e) => onChange({ billingRate: e.target.value })}
            />
          </Field>
        </div>
      )}
      {isEmployee && <EmployeeDetailsFields form={form} onChange={onChange} isAdmin={isAdmin} />}
      <AdministrativeNotes form={form} onChange={onChange} />
    </section>
  );
}
