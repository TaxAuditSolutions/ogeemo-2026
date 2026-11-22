'use client';

import { Plus, Trash2 } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { type ContactPersonInput } from '@/lib/contact-intake';
import { Field } from '@/components/contacts/contact-intake-parts';

interface ContactPeopleFieldsProps {
  people: ContactPersonInput[];
  onChange: (id: string, patch: Partial<ContactPersonInput>) => void;
  onAdd: () => void;
  onRemove: (id: string) => void;
}

export function ContactPeopleFields({ people, onChange, onAdd, onRemove }: ContactPeopleFieldsProps) {
  return (
    <div className="space-y-3">
      {people.map((person, index) => (
        <div key={person.id} className="space-y-3 rounded-md border p-3">
          {people.length > 1 && (
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-muted-foreground">Contact person {index + 1}</span>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-7 w-7"
                aria-label={`Remove contact person ${index + 1}`}
                onClick={() => onRemove(person.id)}
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
          )}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field id={`person-${person.id}-name`} label="Full Name" required>
              <Input id={`person-${person.id}-name`} value={person.name} onChange={(e) => onChange(person.id, { name: e.target.value })} />
            </Field>
            <Field id={`person-${person.id}-position`} label="Position / Title">
              <Input id={`person-${person.id}-position`} value={person.position} onChange={(e) => onChange(person.id, { position: e.target.value })} />
            </Field>
            <Field id={`person-${person.id}-phone`} label="Direct Phone">
              <Input id={`person-${person.id}-phone`} value={person.phone} onChange={(e) => onChange(person.id, { phone: e.target.value })} />
            </Field>
            <Field id={`person-${person.id}-email`} label="Email">
              <Input id={`person-${person.id}-email`} type="email" value={person.email} onChange={(e) => onChange(person.id, { email: e.target.value })} />
            </Field>
          </div>
        </div>
      ))}
      <Button type="button" variant="outline" size="sm" onClick={onAdd}>
        <Plus className="mr-2 h-4 w-4" /> Add Another Contact Person
      </Button>
    </div>
  );
}
