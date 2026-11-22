'use client';

import { useEffect, useState } from 'react';
import { LoaderCircle } from 'lucide-react';

import { useAuth } from '@/context/auth-context';
import { useToast } from '@/hooks/use-toast';
import { getContacts, type Contact } from '@/services/contact-service';
import { ensureSystemFolders, type FolderData } from '@/services/contact-folder-service';
import NewContactPanel from '@/components/contacts/new-contact-panel';

interface NewWorkerDialogProps {
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  /** Called after the employee is saved, so the page can reload its worker list. */
  onSaved: () => void;
}

/**
 * The Add Worker buttons open the Contacts "Add New Contact" form, already set to Individual -> Employee.
 * Folders and existing contacts are loaded here because the pages that use it do not hold them.
 */
export default function NewWorkerDialog({ isOpen, onOpenChange, onSaved }: NewWorkerDialogProps) {
  const { user } = useAuth();
  const { toast } = useToast();
  const [folders, setFolders] = useState<FolderData[] | null>(null);
  const [contacts, setContacts] = useState<Contact[]>([]);

  useEffect(() => {
    if (!isOpen || !user) return;
    let cancelled = false;
    setFolders(null);
    (async () => {
      try {
        const [loadedFolders, loadedContacts] = await Promise.all([ensureSystemFolders(user.uid), getContacts(user.uid)]);
        if (cancelled) return;
        setFolders(loadedFolders);
        setContacts(loadedContacts);
      } catch (error: any) {
        if (cancelled) return;
        toast({ variant: 'destructive', title: 'Could not open the form', description: error.message });
        onOpenChange(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isOpen, user, toast, onOpenChange]);

  if (!isOpen) return null;

  return (
    <div role="dialog" aria-modal="true" aria-label="Add New Contact" className="fixed inset-0 z-50 bg-background">
      {folders ? (
        <NewContactPanel
          onOpenChange={onOpenChange}
          folders={folders}
          onSave={() => onSaved()}
          existingContacts={contacts}
          preset={{ kind: 'individual', category: 'employee' }}
        />
      ) : (
        <div className="flex h-full items-center justify-center">
          <LoaderCircle className="h-10 w-10 animate-spin text-primary" />
        </div>
      )}
    </div>
  );
}
