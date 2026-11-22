'use client';

import { useCallback, useEffect, useId, useRef, useState } from 'react';

import { useAuth } from '@/context/auth-context';
import { useToast } from '@/hooks/use-toast';
import { subscribeToCopilotWorkflowEvent } from '@/lib/copilot-workflow-events';
import { duplicateMessage, findPossibleDuplicates } from '@/lib/contact-clean';
import { findMatchingContactFolder, resolveDefaultContactFolderId } from '@/lib/contact-folders';
import {
  CATEGORY_FOLDER_NAMES,
  EMPTY_INTAKE_FORM,
  applyDraftPatch,
  applyRoleLimits,
  buildContactRecords,
  categoryAfterKindChange,
  categoryForFolderName,
  emptyPerson,
  validateIntake,
  type ContactIntakeForm,
  type ContactPersonInput,
  type IntakeDraftPatch,
  type IntakeState,
} from '@/lib/contact-intake';
import { addContact, type Contact } from '@/services/contact-service';
import { type FolderData } from '@/services/contact-folder-service';

export interface UseContactIntakeOptions {
  folders: FolderData[];
  onSave: (contact: Contact, isEditing: boolean) => void;
  onDone: () => void;
  selectedFolderId?: string;
  initialData?: IntakeDraftPatch;
  existingContacts?: { id: string; name?: string; email?: string }[];
  /** Starting choices, e.g. an Individual Employee when opened from an Add Worker button. */
  preset?: Partial<ContactIntakeForm>;
}

/** State and saving for the Contacts page "Add New Contact" form (see src/lib/contact-intake.ts). */
export function useContactIntake({ folders, onSave, onDone, selectedFolderId, initialData, existingContacts = [], preset }: UseContactIntakeOptions) {
  const { user, isOrgAdmin } = useAuth();
  const { toast } = useToast();
  const idPrefix = useId();
  const personCounter = useRef(0);
  const newPersonId = useCallback(() => `${idPrefix}-person-${(personCounter.current += 1)}`, [idPrefix]);

  const [state, setState] = useState<IntakeState>(() => {
    const selectedName = folders.find((folder) => folder.id === selectedFolderId)?.name;
    const category = categoryForFolderName(selectedName) ?? EMPTY_INTAKE_FORM.category;
    return { form: { ...EMPTY_INTAKE_FORM, category, ...preset }, people: [emptyPerson(`${idPrefix}-person-0`)] };
  });
  const [isSaving, setIsSaving] = useState(false);
  const [duplicatePrompt, setDuplicatePrompt] = useState<string | null>(null);
  const stateRef = useRef(state);
  stateRef.current = state;

  // Only keys that are new or changed since the last pass are applied, so a later draft update
  // (or a folders reload) never overwrites something the user has since typed.
  const appliedDraftRef = useRef<Record<string, unknown>>({});
  useEffect(() => {
    if (!initialData) return;
    const changed = Object.fromEntries(
      Object.entries(initialData).filter(([key, value]) => appliedDraftRef.current[key] !== value),
    ) as IntakeDraftPatch;
    appliedDraftRef.current = { ...initialData };
    if (Object.keys(changed).length === 0) return;
    setState((current) => applyDraftPatch(current, changed, folders, newPersonId));
  }, [initialData, folders, newPersonId]);

  const patchForm = useCallback((patch: Partial<ContactIntakeForm>) => {
    setState((current) => ({ ...current, form: { ...current.form, ...patch } }));
  }, []);
  const patchPerson = useCallback((id: string, patch: Partial<ContactPersonInput>) => {
    setState((current) => ({ ...current, people: current.people.map((person) => (person.id === id ? { ...person, ...patch } : person)) }));
  }, []);
  const addPerson = useCallback(() => {
    setState((current) => ({ ...current, people: [...current.people, emptyPerson(newPersonId())] }));
  }, [newPersonId]);
  const removePerson = useCallback((id: string) => {
    setState((current) => ({ ...current, people: current.people.filter((person) => person.id !== id) }));
  }, []);
  const changeKind = useCallback((kind: ContactIntakeForm['kind']) => {
    setState((current) => ({ ...current, form: { ...current.form, kind, category: categoryAfterKindChange(kind, current.form.category) } }));
  }, []);

  const save = useCallback(async (confirmedDuplicate = false) => {
    const { people } = stateRef.current;
    // The SIN is admin-only: anyone else saves without one, whatever the form held.
    const form = applyRoleLimits(stateRef.current.form, isOrgAdmin);
    if (!user || isSaving) return;
    const problem = validateIntake(form, people);
    if (problem) {
      toast({ variant: 'destructive', title: 'Check the form', description: problem });
      return;
    }
    const folder =
      findMatchingContactFolder(CATEGORY_FOLDER_NAMES[form.category], folders) ??
      folders.find((f) => f.id === resolveDefaultContactFolderId(folders));
    if (!folder) {
      toast({ variant: 'destructive', title: 'No contact folder', description: 'Open Contacts once so the default folders are set up, then try again.' });
      return;
    }
    const records = buildContactRecords(form, people, folder.id);
    if (!confirmedDuplicate) {
      const matches = records.flatMap((record) =>
        findPossibleDuplicates(existingContacts, { name: String(record.name ?? ''), email: String(record.email ?? '') }),
      );
      if (matches.length > 0) {
        setDuplicatePrompt(duplicateMessage(matches));
        return;
      }
    }
    setIsSaving(true);
    try {
      const created: Contact[] = [];
      for (const record of records) {
        created.push(await addContact({ ...record, userId: user.uid } as Omit<Contact, 'id'>));
      }
      // Reported after every record is saved: the page closes the form on the first call.
      created.forEach((contact) => onSave(contact, false));
      toast({ title: records.length > 1 ? 'Contacts Created' : 'Contact Created' });
      onDone();
    } catch (error: any) {
      toast({ variant: 'destructive', title: 'Save Failed', description: error.message });
    } finally {
      setIsSaving(false);
    }
  }, [user, isOrgAdmin, isSaving, folders, existingContacts, onSave, onDone, toast]);

  const saveRef = useRef(save);
  saveRef.current = save;

  useEffect(() => subscribeToCopilotWorkflowEvent('copilot:submit_contact_form', (detail) => {
    const patch = detail?.patch as IntakeDraftPatch | undefined;
    if (patch) {
      stateRef.current = applyDraftPatch(stateRef.current, patch, folders, newPersonId);
      setState(stateRef.current);
    }
    void saveRef.current();
  }), [folders, newPersonId]);

  // copilot:update_contact_draft needs no listener here: the Contacts page merges it into initialData.

  return {
    state,
    isAdmin: isOrgAdmin,
    isSaving,
    duplicatePrompt,
    clearDuplicatePrompt: () => setDuplicatePrompt(null),
    patchForm,
    patchPerson,
    addPerson,
    removePerson,
    changeKind,
    save,
  };
}
