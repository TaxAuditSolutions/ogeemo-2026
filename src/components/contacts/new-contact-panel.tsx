'use client';

import { Save, X } from 'lucide-react';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { ScrollArea } from '@/components/ui/scroll-area';
import { useContactIntake } from '@/hooks/use-contact-intake';
import { type ContactIntakeForm, type IntakeDraftPatch } from '@/lib/contact-intake';
import { type Contact } from '@/services/contact-service';
import { type FolderData } from '@/services/contact-folder-service';
import { ContactKindCards } from '@/components/contacts/contact-kind-cards';
import { BusinessPanel, IndividualPanel } from '@/components/contacts/contact-intake-panels';

interface NewContactPanelProps {
  onOpenChange: (isOpen: boolean) => void;
  folders: FolderData[];
  onSave: (contact: Contact, isEditing: boolean) => void;
  /** The folder selected in the Contacts tree, used to pre-select the matching category. */
  selectedFolderId?: string;
  /** A Co-Pilot or link draft; blank values never overwrite what the user typed. */
  initialData?: IntakeDraftPatch;
  existingContacts?: { id: string; name?: string; email?: string }[];
  /** Starting choices, e.g. an Individual Employee when opened from an Add Worker button. */
  preset?: Partial<ContactIntakeForm>;
}

export default function NewContactPanel({ onOpenChange, folders, onSave, selectedFolderId, initialData, existingContacts, preset }: NewContactPanelProps) {
  const intake = useContactIntake({
    folders,
    onSave,
    onDone: () => onOpenChange(false),
    selectedFolderId,
    initialData,
    existingContacts,
    preset,
  });
  const { state } = intake;

  return (
    <div className="absolute inset-0 z-40 flex flex-col bg-background text-black">
      <div className="relative shrink-0 border-b bg-muted/10 p-6 pb-4">
        <h2 className="text-2xl font-bold font-headline text-primary">Add New Contact</h2>
        <p className="text-sm text-muted-foreground">Create a business or individual contact and assign their contact type.</p>
        <Button variant="ghost" size="icon" className="absolute right-4 top-4" aria-label="Close" onClick={() => onOpenChange(false)}>
          <X className="h-4 w-4" />
        </Button>
      </div>
      <ScrollArea className="flex-1">
        <div className="mx-auto w-full max-w-4xl space-y-5 p-6">
          <ContactKindCards value={state.form.kind} onChange={intake.changeKind} />
          {state.form.kind === 'business' ? (
            <BusinessPanel
              form={state.form}
              onChange={intake.patchForm}
              people={state.people}
              onPersonChange={intake.patchPerson}
              onAddPerson={intake.addPerson}
              onRemovePerson={intake.removePerson}
            />
          ) : (
            <IndividualPanel form={state.form} onChange={intake.patchForm} isAdmin={intake.isAdmin} />
          )}
        </div>
      </ScrollArea>
      <div className="flex shrink-0 items-center justify-between border-t bg-muted/10 p-4">
        <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
        <Button type="button" onClick={() => void intake.save()} disabled={intake.isSaving}>
          <Save className="mr-2 h-4 w-4" /> {intake.isSaving ? 'Saving...' : 'Save Contact'}
        </Button>
      </div>
      <Dialog open={intake.duplicatePrompt !== null} onOpenChange={(open) => { if (!open) intake.clearDuplicatePrompt(); }}>
        <DialogContent className="sm:max-w-md text-black">
          <DialogHeader>
            <DialogTitle>Possible duplicate</DialogTitle>
            <DialogDescription>{intake.duplicatePrompt} Saving it anyway creates two records for what may be the same person, and work can end up split between them.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="ghost" onClick={intake.clearDuplicatePrompt}>Go back</Button>
            <Button onClick={() => { intake.clearDuplicatePrompt(); void intake.save(true); }}>Save anyway</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
