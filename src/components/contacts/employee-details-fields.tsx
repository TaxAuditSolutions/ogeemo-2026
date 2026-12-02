'use client';

import { useState } from 'react';
import { Eye, EyeOff, ShieldCheck } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { type ContactIntakeForm } from '@/lib/contact-intake';
import { Field, SectionBar } from '@/components/contacts/contact-intake-parts';

interface EmployeeDetailsFieldsProps {
  form: ContactIntakeForm;
  onChange: (patch: Partial<ContactIntakeForm>) => void;
  /** The SIN is only shown to (and saved for) administrators. */
  isAdmin: boolean;
}

/** The Payroll & HR section of the Individual form. Shown only when the category is Employee. */
export function EmployeeDetailsFields({ form, onChange, isAdmin }: EmployeeDetailsFieldsProps) {
  const [showSin, setShowSin] = useState(false);
  const [showDob, setShowDob] = useState(false);

  return (
    <div className="space-y-3">
      <SectionBar icon={<ShieldCheck className="h-3.5 w-3.5" />}>Payroll &amp; HR Details (Confidential)</SectionBar>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {isAdmin && (
          <Field id="emp-dob" label="Date of Birth (DOB)">
            <div className="relative">
              <Input
                id="emp-dob"
                type={showDob ? 'date' : 'password'}
                autoComplete="new-password"
                data-lpignore="true"
                data-1p-ignore
                placeholder="YYYY-MM-DD"
                className="pr-9"
                value={form.birthDate}
                onFocus={() => setShowDob(true)}
                onChange={(e) => onChange({ birthDate: e.target.value })}
              />
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="absolute right-0 top-0 h-full px-2.5 text-muted-foreground hover:text-foreground"
                aria-label={showDob ? 'Hide Date of Birth' : 'Show Date of Birth'}
                onClick={() => setShowDob((prev) => !prev)}
              >
                {showDob ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </Button>
            </div>
          </Field>
        )}
        <Field id="emp-home-phone" label="Home Phone">
          <Input id="emp-home-phone" value={form.homePhone} onChange={(e) => onChange({ homePhone: e.target.value })} />
        </Field>
        <Field id="emp-number" label="Employee ID Number" optional>
          <Input id="emp-number" placeholder="e.g. W-1234" value={form.employeeNumber} onChange={(e) => onChange({ employeeNumber: e.target.value })} />
        </Field>
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Field id="emp-pay-type" label="Pay Type">
          <Select value={form.payType} onValueChange={(payType) => onChange({ payType: payType as ContactIntakeForm['payType'] })}>
            <SelectTrigger id="emp-pay-type">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="hourly">Hourly</SelectItem>
              <SelectItem value="salary">Salary</SelectItem>
            </SelectContent>
          </Select>
        </Field>
        <Field id="emp-pay-rate" label="Pay Rate ($)">
          <Input id="emp-pay-rate" type="number" min={0} step="0.01" value={form.payRate} onChange={(e) => onChange({ payRate: e.target.value })} />
        </Field>
        {isAdmin && (
          <Field id="emp-sin" label="Social Insurance Number (SIN)">
            <div className="relative">
              <Input
                id="emp-sin"
                type={showSin ? 'text' : 'password'}
                autoComplete="new-password"
                data-lpignore="true"
                data-1p-ignore
                placeholder="••• ••• •••"
                className="pr-9"
                value={form.sin}
                onChange={(e) => onChange({ sin: e.target.value })}
              />
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="absolute right-0 top-0 h-full px-2.5 text-muted-foreground hover:text-foreground"
                aria-label={showSin ? 'Hide SIN' : 'Show SIN'}
                onClick={() => setShowSin((prev) => !prev)}
              >
                {showSin ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </Button>
            </div>
          </Field>
        )}
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Field id="emp-hired" label="Date Hired">
          <Input id="emp-hired" type="date" value={form.hireDate} onChange={(e) => onChange({ hireDate: e.target.value })} />
        </Field>
        <Field id="emp-started" label="Work Started">
          <Input id="emp-started" type="date" value={form.startDate} onChange={(e) => onChange({ startDate: e.target.value })} />
        </Field>
        <Field id="emp-emergency-name" label="Emergency Contact Name">
          <Input id="emp-emergency-name" value={form.emergencyContactName} onChange={(e) => onChange({ emergencyContactName: e.target.value })} />
        </Field>
        <Field id="emp-emergency-phone" label="Emergency Contact Phone">
          <Input id="emp-emergency-phone" value={form.emergencyContactPhone} onChange={(e) => onChange({ emergencyContactPhone: e.target.value })} />
        </Field>
      </div>
      <div className="flex items-center gap-2">
        <Checkbox id="emp-contract" checked={form.hasContract} onCheckedChange={(checked) => onChange({ hasContract: checked === true })} />
        <Label htmlFor="emp-contract" className="cursor-pointer text-sm font-normal">Employment contract on file</Label>
      </div>
      <Field id="emp-special-needs" label="Special Needs or Accommodations" optional>
        <Textarea id="emp-special-needs" rows={2} className="resize-none" value={form.specialNeeds} onChange={(e) => onChange({ specialNeeds: e.target.value })} />
      </Field>
    </div>
  );
}
