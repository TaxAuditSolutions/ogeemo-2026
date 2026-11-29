'use client';

import React, { useState } from 'react';
import { Check, ChevronDown, Folder, Plus, Search, User, Users, X } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { Label } from '@/components/ui/label';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import ContactFormDialog from '@/components/contacts/contact-form-dialog';
import { useAuth } from '@/context/auth-context';
import { type ActivityReferenceData } from '@/hooks/use-activity-reference-data';
import { cn } from '@/lib/utils';
import { type Contact } from '@/services/contact-service';

export function ClientPickerField({
  data,
  selectedContactId,
  onSelectContact,
  required = false,
  optionalLabel = false,
}: {
  data: ActivityReferenceData;
  selectedContactId: string | null;
  onSelectContact: (contactId: string | null, contact?: Contact) => void;
  required?: boolean;
  optionalLabel?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [isContactFormOpen, setIsContactFormOpen] = useState(false);
  const selectedContact = data.contacts.find((c) => c.id === selectedContactId);

  const handleContactSave = (savedContact: Contact, isEditing: boolean) => {
    if (isEditing) {
      data.setContacts((prev) => prev.map((c) => (c.id === savedContact.id ? savedContact : c)));
    } else {
      data.setContacts((prev) => [...prev, savedContact]);
    }
    onSelectContact(savedContact.id, savedContact);
    setIsContactFormOpen(false);
  };

  return (
    <div className="space-y-2">
      <Label className="text-sm font-semibold">
        Client {required && <span className="text-destructive">*</span>}
        {optionalLabel && !required && <span className="font-normal text-muted-foreground"> (optional)</span>}
      </Label>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            type="button"
            variant="outline"
            role="combobox"
            aria-expanded={open}
            className="h-10 w-full justify-start gap-2 font-normal"
          >
            <Search className="h-4 w-4 shrink-0 text-muted-foreground" />
            <span className={cn('truncate', selectedContact ? 'text-foreground' : 'text-muted-foreground')}>
              {selectedContact?.name || 'Search client...'}
            </span>
            <ChevronDown className="ml-auto h-4 w-4 shrink-0 text-muted-foreground" />
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-72 p-0" align="start">
          <Command>
            <CommandInput placeholder="Search clients..." />
            <CommandList>
              <CommandEmpty>No client found.</CommandEmpty>
              <CommandGroup>
                {data.contacts.map((c) => (
                  <CommandItem
                    key={c.id}
                    value={`${c.name} ${c.id}`}
                    onSelect={() => {
                      onSelectContact(c.id, c);
                      setOpen(false);
                    }}
                  >
                    <Check className={cn('mr-2 h-4 w-4', selectedContactId === c.id ? 'opacity-100' : 'opacity-0')} />
                    <User className="mr-2 h-3.5 w-3.5 text-muted-foreground" />
                    <span className="truncate">{c.name}</span>
                  </CommandItem>
                ))}
                {selectedContactId && (
                  <CommandItem
                    onSelect={() => {
                      onSelectContact(null);
                      setOpen(false);
                    }}
                  >
                    <X className="mr-2 h-4 w-4" /> Clear client
                  </CommandItem>
                )}
                <CommandItem
                  onSelect={() => {
                    setOpen(false);
                    setIsContactFormOpen(true);
                  }}
                >
                  <Plus className="mr-2 h-4 w-4" /> Add new contact…
                </CommandItem>
              </CommandGroup>
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>

      <ContactFormDialog
        isOpen={isContactFormOpen}
        onOpenChange={setIsContactFormOpen}
        contactToEdit={null}
        folders={data.contactFolders}
        onFoldersChange={data.setContactFolders}
        onSave={handleContactSave}
        companies={data.companies}
        onCompaniesChange={data.setCompanies}
        customIndustries={data.customIndustries}
        onCustomIndustriesChange={data.setCustomIndustries}
      />
    </div>
  );
}


export function ProjectPickerField({
  data,
  selectedProjectId,
  onSelectProject,
  optionalLabel = false,
}: {
  data: ActivityReferenceData;
  selectedProjectId: string | null;
  onSelectProject: (projectId: string | null) => void;
  optionalLabel?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const selectedProject = data.projects.find((p) => p.id === selectedProjectId);

  return (
    <div className="space-y-2">
      <Label className="text-sm font-semibold">
        Project {optionalLabel && <span className="font-normal text-muted-foreground">(optional)</span>}
      </Label>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            type="button"
            variant="outline"
            role="combobox"
            aria-expanded={open}
            className="h-10 w-full justify-start gap-2 font-normal"
          >
            <Folder className="h-4 w-4 shrink-0 text-muted-foreground" />
            <span className={cn('truncate', selectedProject ? 'text-foreground' : 'text-muted-foreground')}>
              {selectedProject?.name || 'Search project...'}
            </span>
            <ChevronDown className="ml-auto h-4 w-4 shrink-0 text-muted-foreground" />
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-72 p-0" align="start">
          <Command>
            <CommandInput placeholder="Search projects..." />
            <CommandList>
              <CommandEmpty>No project found.</CommandEmpty>
              <CommandGroup>
                {data.projects.map((p) => (
                  <CommandItem
                    key={p.id}
                    value={`${p.name} ${p.id}`}
                    onSelect={() => {
                      onSelectProject(p.id);
                      setOpen(false);
                    }}
                  >
                    <Check className={cn('mr-2 h-4 w-4', selectedProjectId === p.id ? 'opacity-100' : 'opacity-0')} />
                    <span className="truncate">{p.name}</span>
                  </CommandItem>
                ))}
                {selectedProjectId && (
                  <CommandItem
                    onSelect={() => {
                      onSelectProject(null);
                      setOpen(false);
                    }}
                  >
                    <X className="mr-2 h-4 w-4" /> Clear project
                  </CommandItem>
                )}
              </CommandGroup>
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>
    </div>
  );
}

export function WorkerPickerField({
  data,
  selectedWorkerId,
  onSelectWorker,
}: {
  data: ActivityReferenceData;
  selectedWorkerId: string | null;
  onSelectWorker: (workerId: string | null) => void;
}) {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const selectedWorker =
    data.workers.find((w) => w.id === selectedWorkerId) ||
    data.workers.find((w) => w.id === user?.uid);

  return (
    <div className="space-y-2">
      <Label className="text-sm font-semibold">Assigned To</Label>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            type="button"
            variant="outline"
            role="combobox"
            aria-expanded={open}
            className="h-10 w-full justify-start gap-2 font-normal"
          >
            <Users className="h-4 w-4 shrink-0 text-muted-foreground" />
            <span className="truncate">{selectedWorker?.name || 'Me (Admin)'}</span>
            <ChevronDown className="ml-auto h-4 w-4 shrink-0 text-muted-foreground" />
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-72 p-0" align="start">
          <Command>
            <CommandInput placeholder="Search employees..." />
            <CommandList>
              <CommandEmpty>No employee found.</CommandEmpty>
              <CommandGroup>
                <CommandItem
                  onSelect={() => {
                    onSelectWorker(user?.uid || null);
                    setOpen(false);
                  }}
                >
                  <Check className={cn('mr-2 h-4 w-4', selectedWorkerId === user?.uid ? 'opacity-100' : 'opacity-0')} />
                  Me (Admin)
                </CommandItem>
                {data.workers.map((w) => (
                  <CommandItem
                    key={w.id}
                    value={`${w.name} ${w.id}`}
                    onSelect={() => {
                      onSelectWorker(w.id);
                      setOpen(false);
                    }}
                  >
                    <Check className={cn('mr-2 h-4 w-4', selectedWorkerId === w.id ? 'opacity-100' : 'opacity-0')} />
                    <span className="truncate">{w.name}</span>
                  </CommandItem>
                ))}
              </CommandGroup>
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>
    </div>
  );
}
