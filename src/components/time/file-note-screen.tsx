'use client';

import React, { useEffect, useState } from 'react';
import { ArrowLeft, Trash2 } from 'lucide-react';
import { OgeemoIcon } from '@/components/icons/ogeemo-icons';

import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { ClientPickerField, ProjectPickerField } from '@/components/time/activity-entity-pickers';
import { useAuth } from '@/context/auth-context';
import { useToast } from '@/hooks/use-toast';
import { type ActivityReferenceData } from '@/hooks/use-activity-reference-data';
import { buildFileNotePayload } from '@/lib/activity-manager-options';
import { addTask, deleteTask, updateTask } from '@/services/project-service';
import { type Event as TaskEvent } from '@/types/calendar-types';

interface FileNoteScreenProps {
  data: ActivityReferenceData;
  eventToEdit?: TaskEvent | null;
  initialContactId?: string | null;
  onBack: () => void;
  onSaved: () => void;
}

export function FileNoteScreen({ data, eventToEdit = null, initialContactId = null, onBack, onSaved }: FileNoteScreenProps) {
  const { user } = useAuth();
  const { toast } = useToast();

  const [subject, setSubject] = useState(eventToEdit?.title || '');
  const [selectedContactId, setSelectedContactId] = useState<string | null>(eventToEdit?.contactId || initialContactId);
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(eventToEdit?.projectId || null);
  const [note, setNote] = useState(eventToEdit?.description || '');
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (eventToEdit) {
      setSubject(eventToEdit.title || '');
      setSelectedContactId(eventToEdit.contactId || null);
      setSelectedProjectId(eventToEdit.projectId || null);
      setNote(eventToEdit.description || '');
    }
  }, [eventToEdit]);

  const selectedContact = data.contacts.find((c) => c.id === selectedContactId);

  const handleDelete = async () => {
    if (!eventToEdit || isSaving) return;
    setIsSaving(true);
    try {
      await deleteTask(eventToEdit.id);
      await data.reloadEvents();
      toast({ title: 'File Note Deleted' });
      onSaved();
    } catch (error: any) {
      toast({ variant: 'destructive', title: 'Failed to delete file note', description: error.message });
    } finally {
      setIsSaving(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || isSaving) return;

    const built = buildFileNotePayload({
      subject,
      contactId: selectedContactId,
      projectId: selectedProjectId,
      note,
      userId: user.uid,
      workerId: user.uid,
    });

    if (!built.ok) {
      toast({ variant: 'destructive', title: 'Check the file note', description: built.error });
      return;
    }

    setIsSaving(true);
    try {
      if (eventToEdit) {
        await updateTask(eventToEdit.id, built.payload);
        toast({ title: 'File Note Updated' });
      } else {
        await addTask(built.payload);
        toast({
          title: 'File Note Saved',
          description: `Saved to ${selectedContact?.name ?? 'client'}'s record.`,
        });
      }
      await data.reloadEvents();
      onSaved();
    } catch (error: any) {
      toast({ variant: 'destructive', title: 'Failed to save file note', description: error.message });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="mx-auto w-full max-w-4xl space-y-4 p-4 sm:p-6 text-black">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-primary transition-colors"
      >
        <ArrowLeft className="h-4 w-4" /> Activity Manager
      </button>

      <Card className="shadow-md border-black/10">
        <CardContent className="p-6 sm:p-8">
          <form onSubmit={handleSave} className="space-y-6">
            <div className="flex items-start gap-4 border-b pb-5">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border bg-white p-1.5 shadow-xs">
                <OgeemoIcon name="user-notes" className="h-9 w-9" framed={false} />
              </div>
              <div>
                <h1 className="text-2xl font-bold font-headline text-primary">Add a File Note</h1>
                <p className="text-sm text-muted-foreground mt-0.5">
                  Keep information on file about a client for future reference: preferences, instructions, conversations and important details.
                </p>
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="file-note-subject" className="text-sm font-semibold">
                Subject <span className="text-destructive">*</span>
              </Label>
              <Input
                id="file-note-subject"
                placeholder="Enter a subject..."
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                autoFocus
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <ClientPickerField
                data={data}
                selectedContactId={selectedContactId}
                onSelectContact={(id) => setSelectedContactId(id)}
                required
              />
              <ProjectPickerField
                data={data}
                selectedProjectId={selectedProjectId}
                onSelectProject={setSelectedProjectId}
                optionalLabel
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="file-note-body" className="text-sm font-semibold">
                Note <span className="text-destructive">*</span>
              </Label>
              <Textarea
                id="file-note-body"
                rows={6}
                placeholder="Enter the client details, instructions, preferences, or conversation notes to keep on file..."
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
            </div>

            <div className="flex items-center justify-between gap-3 border-t pt-5">
              <div>
                {eventToEdit && (
                  <Button type="button" variant="outline" className="text-destructive" onClick={() => void handleDelete()} disabled={isSaving}>
                    <Trash2 className="mr-2 h-4 w-4" /> Delete Note
                  </Button>
                )}
              </div>
              <div className="flex items-center gap-3">
                <Button type="button" variant="outline" onClick={onBack} disabled={isSaving}>
                  Cancel
                </Button>
                <Button type="submit" disabled={isSaving}>
                  {isSaving ? 'Saving...' : eventToEdit ? 'Save Changes' : 'Save File Note'}
                </Button>
              </div>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
