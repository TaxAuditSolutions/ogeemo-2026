'use client';

import { Building2, User } from 'lucide-react';

import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { cn } from '@/lib/utils';
import { type ContactKind } from '@/lib/contact-intake';

const KIND_OPTIONS: { kind: ContactKind; title: string; description: string; Icon: typeof Building2 }[] = [
  { kind: 'business', title: 'Business', description: 'A company or organization with one or more contacts.', Icon: Building2 },
  { kind: 'individual', title: 'Individual', description: 'A person (e.g., a residential client, employee, or other contact).', Icon: User },
];

export function ContactKindCards({ value, onChange }: { value: ContactKind; onChange: (kind: ContactKind) => void }) {
  return (
    <div className="space-y-2 rounded-lg border p-4">
      <Label className="text-sm font-semibold">Contact Type</Label>
      <RadioGroup value={value} onValueChange={(next) => onChange(next as ContactKind)} className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {KIND_OPTIONS.map(({ kind, title, description, Icon }) => (
          <Label
            key={kind}
            htmlFor={`contact-kind-${kind}`}
            className={cn(
              'flex cursor-pointer items-start gap-3 rounded-lg border p-3 font-normal transition-colors',
              value === kind ? 'border-primary bg-primary/10' : 'hover:bg-muted/40',
            )}
          >
            <Icon className="mt-0.5 h-6 w-6 shrink-0 text-primary" />
            <span className="flex-1">
              <span className="block text-sm font-bold">{title}</span>
              <span className="block text-xs text-muted-foreground">{description}</span>
            </span>
            <RadioGroupItem value={kind} id={`contact-kind-${kind}`} />
          </Label>
        ))}
      </RadioGroup>
    </div>
  );
}
